import {
  Controller,
  Post,
  Body,
  Logger,
  UseInterceptors,
  UploadedFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AliyunOcrService, CutQuestionsResult } from './aliyun-ocr.service';
import { CutQuestionsDto, CutQuestionsFileDto } from './dto/cut-questions.dto';
import { RecognizePaperCutRequest } from './aliyun-ocr.provider';

/**
 * 阿里云 OCR Controller
 */
@Controller('aliyun-ocr')
export class AliyunOcrController {
  private readonly logger = new Logger(AliyunOcrController.name);

  constructor(private readonly aliyunOcrService: AliyunOcrService) {}

  /**
   * 试卷切题识别
   * POST /api/aliyun-ocr/cut-questions
   *
   * @param dto 请求参数
   * @returns 识别结果
   *
   * 请求示例：
   * {
   *   "imageUrl": "https://example.com/exam.jpg",
   *   "subject": "数学",
   *   "grade": "高二",
   *   "imageType": "scan",
   *   "cutType": "question"
   * }
   *
   * 响应示例：
   * {
   *   "success": true,
   *   "originalImageUrl": "https://example.com/exam.jpg",
   *   "questions": [
   *     {
   *       "number": 1,
   *       "type": "choice",
   *       "content": "题目内容...",
   *       "options": ["A. xxx", "B. xxx", "C. xxx", "D. xxx"],
   *       "maxScore": 5,
   *       "imageUrl": "https://example.com/exam.jpg",
   *       "bboxPoints": [{x:100,y:100}, {x:500,y:100}, {x:500,y:300}, {x:100,y:300}],
   *       "bbox": [100, 100, 500, 300]
   *     }
   *   ]
   * }
   */
  @Post('cut-questions')
  async cutQuestions(
    @Body() dto: CutQuestionsDto,
  ): Promise<CutQuestionsResult> {
    this.logger.log(
      `POST /aliyun-ocr/cut-questions - ` +
        `imageUrl: ${dto.imageUrl}, subject: ${dto.subject}, grade: ${dto.grade}`,
    );

    try {
      const result = await this.aliyunOcrService.cutQuestions(dto);
      this.logger.log(
        `Cut questions succeeded: ${result.questions.length} questions recognized`,
      );
      return result;
    } catch (error: any) {
      this.logger.error(`Cut questions failed: ${error.message}`, error.stack);
      throw error;
    }
  }

  /**
   * 试卷切题识别 (文件上传方式)
   * POST /api/aliyun-ocr/cut-questions-file
   *
   * @param file 上传的图片文件
   * @param body 请求参数
   * @returns 识别结果
   *
   * 请求示例 (multipart/form-data):
   * file: <binary>
   * subject: 数学
   * grade: 高二
   * imageType: scan
   * cutType: question
   *
   * 响应示例：
   * {
   *   "success": true,
   *   "originalImageUrl": "temp_file",
   *   "questions": [...]
   * }
   */
  @Post('cut-questions-file')
  @UseInterceptors(FileInterceptor('file'))
  async cutQuestionsFile(
    @UploadedFile() file: Express.Multer.File,
    @Body() body: CutQuestionsFileDto,
  ): Promise<CutQuestionsResult> {
    this.logger.log(
      `POST /aliyun-ocr/cut-questions-file - ` +
        `filename: ${file.originalname}, size: ${(file.size / 1024).toFixed(2)} KB, ` +
        `subject: ${body.subject}, grade: ${body.grade}`,
    );

    try {
      // 将文件 buffer 转换为请求
      const request: RecognizePaperCutRequest = {
        body: file.buffer,
        cutType: body.cutType || 'question',
        imageType: body.imageType || 'scan',
        subject: body.subject,
        outputOricoord: false,
      };

      const result = await this.aliyunOcrService.cutQuestionsFile(request);
      this.logger.log(
        `Cut questions (file) succeeded: ${result.questions.length} questions recognized`,
      );
      return result;
    } catch (error: any) {
      this.logger.error(
        `Cut questions (file) failed: ${error.message}`,
        error.stack,
      );
      throw error;
    }
  }
}
