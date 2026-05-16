import {
  Injectable,
  NotFoundException,
  Logger,
  BadRequestException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ExamReview, ExamReviewDocument } from './schemas/exam-review.schema';
import { CreateReviewDto } from './dto/create-review.dto';
import { UpdateReviewDto } from './dto/update-review.dto';
import { UploadImageDto } from './dto/upload-image.dto';
import { SaveSlicesDto } from './dto/save-slices.dto';
import { UpdateMarkdownDto } from './dto/update-markdown.dto';
import { UpdateSliceDto } from './dto/update-slice.dto';
import { ExamReviewImage } from './schemas/exam-review-image.schema';
import { AnalysisMergeService } from './analysis-merge.service';
import { LLMService } from '../llm/llm.service';
import { LLMConfigService } from '../llm/llm-config.service';
import { OssService } from '../../shared/services/oss.service';
import { v4 as uuidv4 } from 'uuid';
import * as path from 'path';

@Injectable()
export class ExamReviewService {
  private readonly logger = new Logger(ExamReviewService.name);

  constructor(
    @InjectModel(ExamReview.name)
    private examReviewModel: Model<ExamReviewDocument>,
    private analysisMergeService: AnalysisMergeService,
    private llmService: LLMService,
    private llmConfigService: LLMConfigService,
    private ossService: OssService,
  ) {}

  private validateObjectId(id: string): void {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid ID format');
    }
  }

  private async findDocument(id: string): Promise<ExamReviewDocument> {
    this.validateObjectId(id);
    const review = await this.examReviewModel.findById(id).exec();
    if (!review) {
      throw new NotFoundException(`ExamReview with id ${id} not found`);
    }
    return review;
  }

  async create(createReviewDto: CreateReviewDto): Promise<ExamReview> {
    const newReview = new this.examReviewModel({
      ...createReviewDto,
      images: [],
      slices: [],
      recognizedContent: {
        fullMarkdown: '',
        questionMarkdowns: [],
      },
      analysisResults: {
        providerAnalyses: [],
        mergedAnalysis: [],
        confidenceScore: 0,
      },
    });
    return newReview.save();
  }

  async findAll(page: number = 1, limit: number = 20): Promise<{ data: ExamReview[]; total: number; page: number; limit: number }> {
    const skip = (page - 1) * limit;

    // 并行查询数据和总数以提升性能
    const [data, total] = await Promise.all([
      this.examReviewModel
        .find()
        .select('-slices -recognizedContent -analysisResults')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .exec(),
      this.examReviewModel.countDocuments().exec(),
    ]);

    return {
      data,
      total,
      page,
      limit,
    };
  }

  async findOne(id: string): Promise<ExamReview> {
    this.validateObjectId(id);
    const review = await this.examReviewModel.findById(id).exec();
    if (!review) {
      throw new NotFoundException(`ExamReview with id ${id} not found`);
    }
    return review;
  }

  /**
   * 轻量级查询 - 排除大字段，提升速度
   * 用于列表页和初始加载
   */
  async findOneLean(id: string): Promise<Partial<ExamReview>> {
    this.validateObjectId(id);
    const review = await this.examReviewModel
      .findById(id)
      .select({
        name: 1,
        subject: 1,
        grade: 1,
        examDate: 1,
        images: 1,
        createdAt: 1,
        updatedAt: 1,
        // 切片排除 imageUrl 和 markdown 大字段
        'slices.id': 1,
        'slices.sourceImageIds': 1,
        'slices.bbox': 1,
        'slices.isCrossPage': 1,
        'slices.crossPageInfo': 1,
        'slices.status': 1,
        'slices.recognizedAt': 1,
        'slices.order': 1,
        // 分析结果
        'analysisResults.confidenceScore': 1,
        'analysisResults.providerAnalyses.provider': 1,
        'analysisResults.providerAnalyses.model': 1,
        'analysisResults.providerAnalyses.analyzedAt': 1,
        'analysisResults.providerAnalyses.duration': 1,
        'analysisResults.providerAnalyses.analyses': 1,
        'analysisResults.mergedAnalysis': 1,
      })
      .lean()
      .exec();

    if (!review) {
      throw new NotFoundException(`ExamReview with id ${id} not found`);
    }
    return review as Partial<ExamReview>;
  }

  /**
   * 获取单个切片的完整内容（包括 imageUrl 和 markdown）
   */
  async findSlice(id: string, sliceId: string): Promise<{ slice: any; review: { id: string; name: string; subject: string } }> {
    this.validateObjectId(id);
    const review = await this.examReviewModel
      .findById(id)
      .select({
        name: 1,
        subject: 1,
        slices: {
          $elemMatch: { id: sliceId },
        },
      })
      .lean()
      .exec();

    if (!review) {
      throw new NotFoundException(`ExamReview with id ${id} not found`);
    }

    const slice = review.slices?.[0];
    if (!slice) {
      throw new NotFoundException(`Slice with id ${sliceId} not found`);
    }

    return {
      slice,
      review: {
        id: (review as any)._id?.toString() || id,
        name: review.name,
        subject: review.subject,
      },
    };
  }

  async update(
    id: string,
    updateReviewDto: UpdateReviewDto,
  ): Promise<ExamReview> {
    this.validateObjectId(id);
    const updated = await this.examReviewModel
      .findByIdAndUpdate(id, updateReviewDto, { new: true })
      .exec();
    if (!updated) {
      throw new NotFoundException(`ExamReview with id ${id} not found`);
    }
    return updated;
  }

  async remove(id: string): Promise<void> {
    this.validateObjectId(id);
    const result = await this.examReviewModel.deleteOne({ _id: id }).exec();
    if (result.deletedCount === 0) {
      throw new NotFoundException(`ExamReview with id ${id} not found`);
    }
  }

  /**
   * Upload a single image file to OSS and optionally add to a review
   */
  async uploadImage(
    file: Express.Multer.File,
    reviewId?: string,
  ): Promise<{ url: string; width: number; height: number; reviewId?: string; imageId?: string }> {
    const ext = path.extname(file.originalname) || '.png';
    const filename = `${uuidv4()}${ext}`;
    const folderId = reviewId || 'temp';
    const objectPath = `zhaokao-exam/exampic/${folderId}/review-paper/${filename}`;

    // Upload to OSS
    const url = await this.ossService.upload(file.buffer, objectPath);

    // Get image dimensions
    const dimensions = await this.getImageDimensions(file.buffer);

    let imageId: string | undefined;

    // If reviewId is provided, add image to the review
    if (reviewId) {
      const review = await this.addImages(reviewId, {
        urls: [url],
        widths: [dimensions.width],
        heights: [dimensions.height],
      });
      // Get the newly added image ID (last image in the array)
      const lastImage = review.images[review.images.length - 1];
      imageId = lastImage?.id;
    }

    return {
      url,
      width: dimensions.width,
      height: dimensions.height,
      reviewId: folderId,
      imageId,
    };
  }

  /**
   * Get image dimensions from buffer
   */
  private async getImageDimensions(
    buffer: Buffer,
  ): Promise<{ width: number; height: number }> {
    // Use sharp or jimp to get dimensions - for now, use default values
    // In production, you'd want to use an image processing library
    return { width: 1000, height: 1400 };
  }

  async addImages(
    id: string,
    uploadImageDto: UploadImageDto,
  ): Promise<ExamReview> {
    if (
      uploadImageDto.urls.length !== uploadImageDto.widths.length ||
      uploadImageDto.urls.length !== uploadImageDto.heights.length
    ) {
      throw new BadRequestException(
        'urls, widths, and heights must have the same length',
      );
    }
    const review = await this.findDocument(id);
    const newImages: ExamReviewImage[] = uploadImageDto.urls.map(
      (url, index) => ({
        id: new Types.ObjectId().toString(),
        url,
        pageIndex: review.images.length + index,
        width: uploadImageDto.widths[index],
        height: uploadImageDto.heights[index],
      }),
    );
    review.images.push(...newImages);
    return review.save();
  }

  async removeImage(id: string, imageId: string): Promise<ExamReview> {
    const review = await this.findDocument(id);
    review.images = review.images.filter((img) => img.id !== imageId);
    // 重新编号
    review.images.forEach((img, index) => (img.pageIndex = index));
    return review.save();
  }

  async reorderImages(id: string, imageIds: string[]): Promise<ExamReview> {
    const review = await this.findDocument(id);
    const imageMap = new Map(review.images.map((img) => [img.id, img]));
    review.images = imageIds.map((id, index) => {
      const img = imageMap.get(id);
      if (!img) throw new NotFoundException(`Image ${id} not found`);
      img.pageIndex = index;
      return img;
    });
    return review.save();
  }

  async saveSlices(
    id: string,
    saveSlicesDto: SaveSlicesDto,
  ): Promise<ExamReview> {
    const review = await this.findDocument(id);

    // Validation
    if (!saveSlicesDto.slices || saveSlicesDto.slices.length === 0) {
      throw new BadRequestException('At least one slice is required');
    }

    for (const slice of saveSlicesDto.slices) {
      if (slice.isCrossPage && (!slice.crossPageInfo || slice.crossPageInfo.pageIndices.length < 2)) {
        throw new BadRequestException(`Invalid crossPageInfo for slice ${slice.id}`);
      }
    }

    // 合并新切片，保留现有切片
    const existingSliceIds = new Set(review.slices.map(s => s.id));
    const newSlices = saveSlicesDto.slices.filter(s => !existingSliceIds.has(s.id));

    // 添加新切片到现有切片数组
    const startIndex = review.slices.length;
    newSlices.forEach((slice, index) => {
      review.slices.push({
        ...slice,
        status: 'pending' as const,
        order: startIndex + index,
      });
    });

    this.logger.log(`Added ${newSlices.length} new slices to review ${id}, total: ${review.slices.length}`);
    return review.save();
  }

  async updateMarkdown(
    id: string,
    updateMarkdownDto: UpdateMarkdownDto,
  ): Promise<ExamReview> {
    const review = await this.findDocument(id);
    if (updateMarkdownDto.fullMarkdown !== undefined) {
      review.recognizedContent.fullMarkdown = updateMarkdownDto.fullMarkdown;
    }
    if (updateMarkdownDto.questionMarkdowns) {
      review.recognizedContent.questionMarkdowns =
        updateMarkdownDto.questionMarkdowns;
    }
    return review.save();
  }

  /**
   * 根据科目获取识别模板ID
   */
  private getRecognizeTemplateId(subject: string): string {
    const subjectTemplateMap: Record<string, string> = {
      '数学': 'recognize_slices_user_math',
      '语文': 'recognize_slices_user_chinese',
      '英语': 'recognize_slices_user_english',
      '物理': 'recognize_slices_user_physics',
      '化学': 'recognize_slices_user_chemistry',
      '生物': 'recognize_slices_user_biology',
      '历史': 'recognize_slices_user_history',
      '地理': 'recognize_slices_user_geography',
      '政治': 'recognize_slices_user_politics',
    };
    return subjectTemplateMap[subject] || 'recognize_slices_user';
  }

  async recognizeSlices(
    id: string,
    recognizeDto: { slices: Array<{ id: string; imageData: string }> },
  ): Promise<ExamReview> {
    const review = await this.findDocument(id);

    if (!recognizeDto.slices || recognizeDto.slices.length === 0) {
      throw new BadRequestException('No slices provided for recognition');
    }

    this.logger.log(
      `Starting recognition for ${recognizeDto.slices.length} slices, subject: ${review.subject}`,
    );

    // Prepare base64 images for LLM
    const base64Images = recognizeDto.slices.map((slice) => {
      // If imageData is already a data URL, use it directly
      if (slice.imageData.startsWith('data:')) {
        return slice.imageData;
      }
      // Otherwise, assume it's raw base64 and add prefix
      return `data:image/png;base64,${slice.imageData}`;
    });

    try {
      // 根据科目选择对应的模板
      const userTemplateId = this.getRecognizeTemplateId(review.subject);
      this.logger.log(`Using template: ${userTemplateId} for subject: ${review.subject}`);

      // Get prompts from database templates
      const userPrompt = await this.llmConfigService.getRenderedTemplate(
        userTemplateId,
        { imageCount: recognizeDto.slices.length },
      );
      const systemPrompt = await this.llmConfigService.getRenderedTemplate(
        'recognize_slices_system',
        {},
      );

      // Call LLM for recognition (using doubao-seed-1-8-251228 for vision tasks)
      const response = await this.llmService.generate('doubao-seed-1-8-251228', {
        prompt: userPrompt,
        systemPrompt,
        images: base64Images,
        jsonMode: true,
      });

      // Parse the response
      const content = JSON.parse(response.content);
      const questions = content.questions || [];

      this.logger.log(`LLM recognized ${questions.length} questions`);

      // Map recognized content to question markdowns
      review.recognizedContent.questionMarkdowns = recognizeDto.slices.map(
        (slice, index) => {
          const question = questions[index] || {};
          const questionContent = question.content || '（识别失败）';
          const options = question.options || [];

          // Build markdown content - 保持完整内容
          let markdown = `## 题目 ${index + 1}\n\n${questionContent}`;
          if (options.length > 0) {
            markdown += '\n\n' + options.map((opt: string) => `- ${opt}`).join('\n');
          }

          return {
            sliceId: slice.id,
            markdown,
            editedMarkdown: markdown,
          };
        },
      );

      // Combine all markdowns
      review.recognizedContent.fullMarkdown =
        review.recognizedContent.questionMarkdowns
          .map((m) => m.markdown)
          .join('\n\n---\n\n');

      return review.save();
    } catch (error) {
      this.logger.error('Recognition failed:', error);
      // Set error state in markdowns
      review.recognizedContent.questionMarkdowns = recognizeDto.slices.map(
        (slice) => ({
          sliceId: slice.id,
          markdown: '# 识别失败\n\n请重试或手动编辑',
          editedMarkdown: '# 识别失败\n\n请重试或手动编辑',
        }),
      );
      review.recognizedContent.fullMarkdown = '识别失败，请重试';
      return review.save();
    }
  }

  /**
   * 流式识别切片 - 支持流式输出
   */
  async recognizeSlicesStream(
    id: string,
    recognizeDto: { slices: Array<{ id: string; imageData: string }> },
    onChunk: (chunk: string) => void,
  ): Promise<ExamReview> {
    const review = await this.findDocument(id);

    if (!recognizeDto.slices || recognizeDto.slices.length === 0) {
      throw new BadRequestException('No slices provided for recognition');
    }

    this.logger.log(
      `Starting streaming recognition for ${recognizeDto.slices.length} slices, subject: ${review.subject}`,
    );

    // Prepare base64 images for LLM
    const base64Images = recognizeDto.slices.map((slice) => {
      if (slice.imageData.startsWith('data:')) {
        return slice.imageData;
      }
      return `data:image/png;base64,${slice.imageData}`;
    });

    try {
      // 根据科目选择对应的模板
      const userTemplateId = this.getRecognizeTemplateId(review.subject);
      this.logger.log(`Using streaming template: ${userTemplateId} for subject: ${review.subject}`);

      // Get prompts from database templates
      const userPrompt = await this.llmConfigService.getRenderedTemplate(
        userTemplateId,
        { imageCount: recognizeDto.slices.length },
      );
      const systemPrompt = await this.llmConfigService.getRenderedTemplate(
        'recognize_slices_system',
        {},
      );

      // 使用流式生成 - generateStream 返回的是 async iterable
      const stream = await this.llmService.generateStream(
        'doubao',
        {
          prompt: userPrompt,
          systemPrompt,
          images: base64Images,
          jsonMode: false, // 不使用 JSON 模式，直接返回 Markdown
          model: 'doubao-seed-1-8-251228',
        },
      );

      // 处理流式结果 - 迭代 async iterable
      let fullContent = '';
      try {
        for await (const chunk of stream) {
          const content = chunk.choices?.[0]?.delta?.content || '';
          if (content) {
            fullContent += content;
            onChunk(content);
          }
        }
      } catch (streamError) {
        this.logger.error('Stream iteration error:', streamError);
        throw streamError;
      }

      this.logger.log(`LLM recognized content (streaming): ${fullContent.substring(0, 100)}...`);

      // 直接使用返回的内容作为 markdown
      // 将完整内容按切片分割
      const contentParts = fullContent.split(/---+\n|##\s*题目\s*\d+/g).filter(Boolean);

      // Map recognized content to question markdowns
      review.recognizedContent.questionMarkdowns = recognizeDto.slices.map(
        (slice, index) => {
          const partContent = contentParts[index]?.trim() || fullContent;

          return {
            sliceId: slice.id,
            markdown: partContent,
            editedMarkdown: partContent,
          };
        },
      );

      // Combine all markdowns
      review.recognizedContent.fullMarkdown = fullContent;

      return review.save();
    } catch (error) {
      this.logger.error('Streaming recognition failed:', error);
      review.recognizedContent.questionMarkdowns = recognizeDto.slices.map(
        (slice) => ({
          sliceId: slice.id,
          markdown: '# 识别失败\n\n请重试或手动编辑',
          editedMarkdown: '# 识别失败\n\n请重试或手动编辑',
        }),
      );
      review.recognizedContent.fullMarkdown = '识别失败，请重试';
      return review.save();
    }
  }

  async analyze(id: string): Promise<ExamReview> {
    const review = await this.findDocument(id);

    // 优先从切片拼合 markdown 内容
    let markdown = '';

    // 从已确认的切片中收集内容
    const confirmedSlices = review.slices.filter(s => s.status === 'confirmed' && (s.editedMarkdown || s.markdown));
    if (confirmedSlices.length > 0) {
      // 按 order 排序
      const sortedSlices = [...confirmedSlices].sort((a, b) => a.order - b.order);
      markdown = sortedSlices
        .map(s => s.editedMarkdown || s.markdown || '')
        .filter(Boolean)
        .join('\n\n---\n\n');
      this.logger.log(`Combined markdown from ${confirmedSlices.length} confirmed slices`);
    }

    // 如果切片没有内容，尝试使用 recognizedContent
    if (!markdown && review.recognizedContent?.fullMarkdown) {
      markdown = review.recognizedContent.fullMarkdown;
      this.logger.log('Using recognizedContent.fullMarkdown for analysis');
    }

    if (!markdown) {
      throw new NotFoundException('No markdown content found for analysis. Please recognize some slices first.');
    }

    this.logger.log(`Analysis markdown length: ${markdown.length} characters`);

    const { model1Result, model2Result } =
      await this.analysisMergeService.parallelAnalyze(
        markdown,
        review.subject,
        review.name,
      );
    const { mergedItems, confidenceScore } =
      this.analysisMergeService.mergeAnalyses(model1Result, model2Result);
    review.analysisResults = {
      providerAnalyses: [model1Result, model2Result].filter(
        (result): result is NonNullable<typeof result> => result !== null,
      ),
      mergedAnalysis: mergedItems,
      confidenceScore,
    };
    return review.save();
  }

  async regenerateAnalysis(id: string): Promise<ExamReview> {
    const review = await this.findDocument(id);
    review.analysisResults = {
      providerAnalyses: [],
      mergedAnalysis: [],
      confidenceScore: 0,
    };
    return this.analyze(id);
  }

  async getImageBlob(id: string, imageId: string): Promise<{ buffer: Buffer; contentType: string }> {
    const review = await this.findDocument(id);
    const image = review.images.find((img) => img.id === imageId);
    if (!image) {
      throw new NotFoundException(`Image ${imageId} not found in review ${id}`);
    }

    // Extract object path from URL
    // URL format: http://bucket.oss-cn-beijing.aliyuncs.com/zhaokao-exam/exampic/...
    const url = new URL(image.url);
    const objectPath = url.pathname.substring(1); // Remove leading '/'

    // Determine content type from extension
    const ext = path.extname(objectPath).toLowerCase();
    const contentTypeMap: Record<string, string> = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.gif': 'image/gif',
      '.webp': 'image/webp',
    };
    const contentType = contentTypeMap[ext] || 'image/jpeg';

    const buffer = await this.ossService.getBuffer(objectPath);
    return { buffer, contentType };
  }

  /**
   * 下载图片并转换为 base64 - 支持 data URL 和 OSS URL
   */
  private async downloadImageAsBase64(imageUrl: string): Promise<string> {
    // 如果已经是 data URL，直接返回
    if (imageUrl.startsWith('data:')) {
      return imageUrl;
    }

    // OSS URL - 直接下载
    if (imageUrl.includes('aliyuncs.com')) {
      const url = new URL(imageUrl);
      const objectPath = url.pathname.substring(1);
      const buffer = await this.ossService.getBuffer(objectPath);
      return `data:image/png;base64,${buffer.toString('base64')}`;
    }

    throw new BadRequestException('Unsupported image URL format');
  }

  /**
   * 流式识别单个切片
   */
  async recognizeSingleSlice(
    id: string,
    sliceId: string,
    onChunk: (chunk: string) => void,
    signal?: AbortSignal,
  ): Promise<ExamReview> {
    const review = await this.findDocument(id);
    const slice = review.slices.find(s => s.id === sliceId);
    if (!slice) {
      throw new NotFoundException(`Slice ${sliceId} not found`);
    }

    // 检查当前状态，防止重复识别
    if (slice.status === 'recognizing') {
      throw new BadRequestException('Slice is already being recognized');
    }

    // 更新状态为识别中
    slice.status = 'recognizing';
    await review.save();

    const checkAborted = () => {
      if (signal?.aborted) {
        throw new Error('Aborted');
      }
    };

    try {
      checkAborted();

      // 使用新的下载方法获取图片数据
      const imageBase64 = await this.downloadImageAsBase64(slice.imageUrl);

      checkAborted();

      // 根据科目选择模板
      const userTemplateId = this.getRecognizeTemplateId(review.subject);
      const userPrompt = await this.llmConfigService.getRenderedTemplate(
        userTemplateId,
        { imageCount: 1 },
      );
      const systemPrompt = await this.llmConfigService.getRenderedTemplate(
        'recognize_slices_system',
        {},
      );

      // 调试日志： 打印提示词内容
      this.logger.log('=== 单切片识别开始 ===');
      this.logger.log(`试卷ID: ${id}, 切片ID: ${sliceId}`);
      this.logger.log(`科目: ${review.subject}, 模板ID: ${userTemplateId}`);
      this.logger.log(`User Prompt:\n${userPrompt}`);
      this.logger.log(`System Prompt:\n${systemPrompt}`);
      this.logger.log('===========================');

      checkAborted();

      // 流式生成
      const stream = await this.llmService.generateStream(
        'doubao',
        {
          prompt: userPrompt,
          systemPrompt,
          images: [imageBase64],
          jsonMode: false,
          model: 'doubao-seed-1-8-251228',
        },
      );

      let fullContent = '';
      for await (const chunk of stream) {
        checkAborted();
        const content = chunk.choices?.[0]?.delta?.content || '';
        if (content) {
          fullContent += content;
          onChunk(content);
        }
      }

      checkAborted();

      // 重新获取最新文档以避免版本冲突
      const freshReview = await this.findDocument(id);
      const freshSlice = freshReview.slices.find(s => s.id === sliceId);
      if (!freshSlice) {
        throw new NotFoundException(`Slice ${sliceId} not found after recognition`);
      }

      // 更新切片内容
      freshSlice.markdown = fullContent;
      freshSlice.status = 'recognized';
      freshSlice.recognizedAt = new Date();
      await freshReview.save();

      return freshReview;
    } catch (error) {
      this.logger.error('Single slice recognition failed:', error);
      this.logger.log(`Error type: ${error.constructor.name}, message: ${error.message}`);

      // 重新获取文档以避免版本冲突
      try {
        const errorReview = await this.findDocument(id);
        const errorSlice = errorReview.slices.find(s => s.id === sliceId);
        if (errorSlice) {
          this.logger.log(`Resetting slice ${sliceId} status from ${errorSlice.status} to pending`);
          errorSlice.status = 'pending';
          await errorReview.save();
          this.logger.log(`Slice ${sliceId} status reset successfully`);
        } else {
          this.logger.warn(`Slice ${sliceId} not found when trying to reset status`);
        }
      } catch (resetError) {
        this.logger.error(`Failed to reset slice status: ${resetError.message}`);
      }
      throw error;
    }
  }

  /**
   * 更新单个切片
   */
  async updateSlice(
    id: string,
    sliceId: string,
    updateSliceDto: UpdateSliceDto,
  ): Promise<ExamReview> {
    const review = await this.findDocument(id);
    const slice = review.slices.find(s => s.id === sliceId);
    if (!slice) {
      throw new NotFoundException(`Slice ${sliceId} not found`);
    }

    if (updateSliceDto.markdown !== undefined) {
      slice.markdown = updateSliceDto.markdown;
    }
    if (updateSliceDto.editedMarkdown !== undefined) {
      slice.editedMarkdown = updateSliceDto.editedMarkdown;
    }
    if (updateSliceDto.status !== undefined) {
      slice.status = updateSliceDto.status;
    }
    if (updateSliceDto.order !== undefined) {
      slice.order = updateSliceDto.order;
    }

    return review.save();
  }

  /**
   * 删除切片
   */
  async deleteSlice(id: string, sliceId: string): Promise<ExamReview> {
    const review = await this.findDocument(id);
    const index = review.slices.findIndex(s => s.id === sliceId);
    if (index === -1) {
      throw new NotFoundException(`Slice ${sliceId} not found`);
    }

    review.slices.splice(index, 1);

    // 重新排序
    review.slices.forEach((s, i) => {
      s.order = i;
    });

    return review.save();
  }

  /**
   * 重排序切片
   */
  async reorderSlices(id: string, sliceIds: string[]): Promise<ExamReview> {
    const review = await this.findDocument(id);

    const sliceMap = new Map(review.slices.map(s => [s.id, s]));

    review.slices = sliceIds.map((sliceId, index) => {
      const slice = sliceMap.get(sliceId);
      if (!slice) {
        throw new NotFoundException(`Slice ${sliceId} not found`);
      }
      slice.order = index;
      return slice;
    });

    return review.save();
  }

  /**
   * 确认保存切片
   */
  async confirmSlice(id: string, sliceId: string): Promise<ExamReview> {
    return this.updateSlice(id, sliceId, { status: 'confirmed' });
  }

  /**
   * 取消识别
   */
  async cancelRecognition(id: string, sliceId: string): Promise<ExamReview> {
    const review = await this.findDocument(id);
    const slice = review.slices.find(s => s.id === sliceId);
    if (!slice) {
      throw new NotFoundException(`Slice ${sliceId} not found`);
    }

    slice.status = 'pending';
    slice.markdown = undefined;

    return review.save();
  }

  /**
   * 上传切片图片到 OSS
   * @param id 试卷ID
   * @param file 切片图片文件
   * @param sliceId 切片ID（可选，用于更新现有切片）
   * @returns OSS URL
   */
  async uploadSliceImage(
    id: string,
    file: Express.Multer.File,
    sliceId?: string,
  ): Promise<{ url: string; sliceId?: string }> {
    // 验证试卷存在
    await this.findDocument(id);

    // 生成文件名
    const ext = path.extname(file.originalname) || '.jpg';
    const filename = `${uuidv4()}${ext}`;
    const objectPath = `zhaokao-exam/exampic/${id}/slices/${filename}`;

    // 上传到 OSS
    const url = await this.ossService.upload(file.buffer, objectPath);

    this.logger.log(`Uploaded slice image to OSS: ${url}`);

    return { url, sliceId };
  }
}
