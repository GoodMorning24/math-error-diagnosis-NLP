import { Injectable, Logger } from '@nestjs/common';
import {
  AliyunOcrProvider,
  RecognizePaperCutRequest,
  AliyunOcrData,
} from './aliyun-ocr.provider';
import { CutQuestionsDto } from './dto/cut-questions.dto';
import { bboxPointsToRect } from '../../shared/utils/coordinate-utils';
import { BBoxPoints } from '../../shared/types';

/**
 * 识别结果中的题目（响应格式）
 */
export interface RecognizedQuestion {
  number: number;
  type: string;
  content: string;
  options?: string[];
  maxScore: number;
  imageUrl: string;
  bbox?: [number, number, number, number]; // 兼容旧格式
  bboxPoints?: BBoxPoints[]; // 四点坐标格式
  confirmed?: boolean;
}

/**
 * 切题识别结果
 */
export interface CutQuestionsResult {
  success: boolean;
  originalImageUrl: string;
  questions: RecognizedQuestion[];
  raw?: AliyunOcrData; // 原始数据（用于调试）
}

/**
 * 阿里云 OCR Service
 * 负责调用 Provider 并转换数据格式
 */
@Injectable()
export class AliyunOcrService {
  private readonly logger = new Logger(AliyunOcrService.name);

  constructor(private readonly aliyunOcrProvider: AliyunOcrProvider) {}

  /**
   * 试卷切题识别 (URL 方式)
   */
  async cutQuestions(dto: CutQuestionsDto): Promise<CutQuestionsResult> {
    this.logger.log(
      `Starting Aliyun OCR cut_questions: imageUrl=${dto.imageUrl}, ` +
        `subject=${dto.subject}, grade=${dto.grade}`,
    );

    // 映射科目和年级到 Aliyun 格式
    const aliyunSubject = this.mapSubjectToAliyun(dto.subject);
    const imageType = dto.imageType || 'scan';
    const cutType = dto.cutType || 'question';

    // 调用 Aliyun OCR API
    const request: RecognizePaperCutRequest = {
      url: dto.imageUrl,
      cutType,
      imageType,
      subject: aliyunSubject,
      outputOricoord: false,
    };

    const response = await this.aliyunOcrProvider.recognizeByUrl(request);

    // 检查响应状态
    if (response.Code && response.Code !== '200') {
      throw new Error(
        `Aliyun OCR API error: ${response.Code} - ${response.Message}`,
      );
    }

    // 解析 Data 字段（JSON 字符串）
    let ocrData: AliyunOcrData;
    try {
      ocrData = JSON.parse(response.Data);
    } catch (e) {
      this.logger.error(`Failed to parse OCR Data: ${response.Data}`);
      throw new Error('Invalid OCR response format');
    }

    // 转换为统一的 RecognizedQuestion 格式
    const questions = this.transformToRecognizedQuestions(
      ocrData,
      dto.imageUrl,
    );

    this.logger.log(`Successfully recognized ${questions.length} questions`);

    return {
      success: true,
      originalImageUrl: dto.imageUrl,
      questions,
      raw: ocrData,
    };
  }

  /**
   * 试卷切题识别 (文件上传方式)
   */
  async cutQuestionsFile(
    request: RecognizePaperCutRequest,
  ): Promise<CutQuestionsResult> {
    this.logger.log(
      `Starting Aliyun OCR cut_questions (file): ` +
        `size: ${(request.body.length / 1024).toFixed(2)} KB`,
    );

    const aliyunSubject = this.mapSubjectToAliyun(request.subject);
    const imageType = request.imageType || 'scan';
    const cutType = request.cutType || 'question';

    const response = await this.aliyunOcrProvider.recognizeByFile({
      ...request,
      cutType,
      imageType,
      subject: aliyunSubject,
      outputOricoord: false,
    });

    if (response.Code && response.Code !== '200') {
      throw new Error(
        `Aliyun OCR API error: ${response.Code} - ${response.Message}`,
      );
    }

    let ocrData: AliyunOcrData;
    try {
      ocrData = JSON.parse(response.Data);
    } catch (e) {
      this.logger.error(`Failed to parse OCR Data: ${response.Data}`);
      throw new Error('Invalid OCR response format');
    }

    // 转换时提供临时 URL
    const questions = this.transformToRecognizedQuestions(ocrData, 'temp_file');

    this.logger.log(`Successfully recognized ${questions.length} questions`);

    return {
      success: true,
      originalImageUrl: 'temp_file',
      questions,
      raw: ocrData,
    };
  }

  /**
   * 将 Aliyun OCR 响应转换为 RecognizedQuestion 格式
   */
  private transformToRecognizedQuestions(
    ocrData: AliyunOcrData,
    originalImageUrl: string,
  ): RecognizedQuestion[] {
    const questions: RecognizedQuestion[] = [];

    for (const page of ocrData.page_list) {
      for (const subject of page.subject_list) {
        // 提取题号
        const number = this.extractQuestionNumber(subject.ids);

        // 推断题目类型
        const type = this.inferQuestionType(subject.text);

        // 提取选项
        const options = this.extractOptions(subject.text);

        // 计算边界框（从四点坐标）
        const bboxPoints = this.extractBoundingBox(subject);
        const bbox = bboxPoints ? bboxPointsToRect(bboxPoints) : undefined;

        questions.push({
          number,
          type,
          content: subject.text,
          options,
          maxScore: this.getDefaultScore(type),
          imageUrl: originalImageUrl, // 原图 URL
          bboxPoints, // 四点坐标
          bbox, // 边界框（兼容旧格式）
        });
      }
    }

    return questions;
  }

  /**
   * 提取题号
   */
  private extractQuestionNumber(ids: string[]): number {
    if (ids && ids.length > 0) {
      const num = parseInt(ids[0], 10);
      if (!isNaN(num)) return num;
    }
    return 0; // 无题号时返回 0
  }

  /**
   * 推断题目类型
   */
  private inferQuestionType(text: string): string {
    const lowerText = text.toLowerCase();

    // 单选题判断
    if (
      /^[A-D]\./.test(text) ||
      /\([A-D]\)/.test(text) ||
      /A\.\s*.*\s*B\.\s*.*\s*C\.\s*.*\s*D\.\s*/.test(text)
    ) {
      return 'choice';
    }

    // 多选题判断
    if (/多选/.test(text) || /多项选择/.test(text)) {
      return 'multiple_choice';
    }

    // 填空题判断
    if (/\_{2,}/.test(text) || /\(\s*\)/.test(text) || /填空/.test(text)) {
      return 'fill';
    }

    // 默认为解答题
    return 'essay';
  }

  /**
   * 提取选项（从题目内容中）
   */
  private extractOptions(text: string): string[] | undefined {
    const options: string[] = [];

    // 匹配 A. xxx B. xxx C. xxx D. xxx 格式
    const optionMatches = text.match(/[A-D]\.\s*([^A-D]*?)(?=\s*[A-D]\.|$)/g);
    if (optionMatches) {
      for (const match of optionMatches) {
        const option = match.replace(/^[A-D]\.\s*/, '').trim();
        if (option) {
          options.push(option);
        }
      }
    }

    return options.length > 0 ? options : undefined;
  }

  /**
   * 提取边界框（从 content_list_info 或 prism_wordsInfo）
   */
  private extractBoundingBox(
    subject: AliyunOcrData['page_list'][0]['subject_list'][0],
  ): BBoxPoints[] | undefined {
    // 优先使用 content_list_info（阿里云直接返回的 4 点坐标）
    if (subject.content_list_info && subject.content_list_info.length > 0) {
      // 直接使用第一块内容的 4 点坐标
      const firstContent = subject.content_list_info[0];
      if (firstContent.pos && firstContent.pos.length >= 4) {
        // 直接返回原始的 4 点坐标，不做额外计算
        return firstContent.pos.slice(0, 4).map((p) => ({ x: p.x, y: p.y }));
      }
    }

    // 降级：使用 prism_wordsInfo
    if (subject.prism_wordsInfo && subject.prism_wordsInfo.length > 0) {
      const allX = subject.prism_wordsInfo.flatMap((w) =>
        w.pos.map((p) => p.x),
      );
      const allY = subject.prism_wordsInfo.flatMap((w) =>
        w.pos.map((p) => p.y),
      );
      return [
        { x: Math.min(...allX), y: Math.min(...allY) },
        { x: Math.max(...allX), y: Math.min(...allY) },
        { x: Math.max(...allX), y: Math.max(...allY) },
        { x: Math.min(...allX), y: Math.max(...allY) },
      ];
    }

    return undefined;
  }

  /**
   * 根据题目类型获取默认分值
   */
  private getDefaultScore(type: string): number {
    const scoreMap: Record<string, number> = {
      choice: 5,
      multiple_choice: 5,
      fill: 5,
      essay: 12,
      calculation: 15,
    };
    return scoreMap[type] || 10;
  }

  /**
   * 映射科目到 Aliyun 格式
   */
  private mapSubjectToAliyun(subject?: string): string {
    if (!subject) return 'default';

    const map: Record<string, string> = {
      数学: 'Math',
      语文: 'Chinese',
      英语: 'English',
      物理: 'Physics',
      化学: 'Chemistry',
      生物: 'Biology',
      历史: 'History',
      地理: 'Geography',
      政治: 'Politics',
    };

    return map[subject] || 'default';
  }

  /**
   * 映射年级到 Aliyun 格式
   */
  private mapGradeToAliyun(grade?: string): string {
    if (!grade) return 'default';

    const map: Record<string, string> = {
      高一: 'JHighSchool',
      高二: 'JHighSchool',
      高三: 'JHighSchool',
      初一: 'JHighSchool_Math',
      初二: 'JHighSchool_Math',
      初三: 'JHighSchool_Math',
      小学: 'PrimarySchool_Math',
    };

    return map[grade] || 'default';
  }
}
