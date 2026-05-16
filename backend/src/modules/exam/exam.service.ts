import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Exam, ExamDocument } from './schemas/exam.schema';
import {
  QuestionSolution,
  QuestionSolutionDocument,
} from './schemas/question-solution.schema';
import {
  KnowledgePoint,
  KnowledgePointDocument,
} from './schemas/knowledge-point.schema';
import { LLMService } from '../llm/llm.service';
import { LLMConfigService } from '../llm/llm-config.service';
import { safeJsonParse } from '../../utils/safe-json-parser';
import { QuestionType, RecognitionStatus } from '../../shared/types';
import { OssService } from '../../shared/services/oss.service';
import { ExamAnalysisService } from './exam-analysis.service';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { Types } from 'mongoose';

const { PDFParse } = require('pdf-parse');
const mammoth = require('mammoth');

@Injectable()
export class ExamService {
  private readonly logger = new Logger(ExamService.name);

  constructor(
    @InjectModel(Exam.name) private examModel: Model<ExamDocument>,
    @InjectModel(QuestionSolution.name)
    private solutionModel: Model<QuestionSolutionDocument>,
    @InjectModel(KnowledgePoint.name)
    private knowledgePointModel: Model<KnowledgePointDocument>,
    private llmService: LLMService,
    private llmConfigService: LLMConfigService,
    private ossService: OssService,
    private examAnalysisService: ExamAnalysisService,
  ) {}

  async solveQuestionStream(
    examId: string,
    questionNumber: number,
    questionContent: string,
    provider: string,
    includeImage: boolean,
    res: any,
  ) {
    try {
      // Get image if needed
      const questionImages: string[] = [];
      if (includeImage) {
        const exam = await this.examModel.findById(examId);
        const question = exam?.questions.find(
          (q: any) => q.number === questionNumber,
        );
        if (question?.imageUrl) {
          questionImages.push(question.imageUrl);
        }
      }

      // Get template from database and render with variables
      const prompt = await this.llmConfigService.getRenderedTemplate(
        'solve_question',
        { CONTENT: questionContent },
      );
      const systemPrompt =
        '你是一个高中数学老师。请按照要求解答题目，直接输出文本，不要输出 JSON。';

      // Use default model for provider
      const model = undefined; // Provider will use its default model

      const stream = await this.llmService.generateStream(provider, {
        prompt,
        systemPrompt,
        model,
        jsonMode: false,
        images: questionImages,
      });

      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');

      for await (const chunk of stream) {
        const content = chunk.choices[0]?.delta?.content || '';
        if (content) {
          // We can send raw content, or wrap it.
          // The frontend sse.js receives "data: ...".
          // If we assume jsonMode is ON in LLM, the content *is* partial JSON string.
          // But streaming JSON is hard to parse in frontend.
          // However, the prompt asks for JSON.
          // Standard OpenAI streaming with JSON mode streams the *string representation* of the JSON.
          // So content will be characters like "{", "\"", "r", "e", ...
          // If we pipe this directly, the frontend accumulates a string which eventually becomes valid JSON.
          // So we just send the delta string.
          res.write(`data: ${JSON.stringify({ content })}\n\n`);
        }
      }

      res.write('data: [DONE]\n\n');
      res.end();
    } catch (error) {
      console.error('Solve question stream failed', error);
      res.write(
        `event: error\ndata: ${JSON.stringify({ message: error.message })}\n\n`,
      );
      res.end();
    }
  }

  async agentStream(prompt: string, imageUrl: string, res: any) {
    try {
      const stream = await this.llmService.getBigModelStream(prompt, imageUrl);

      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');

      stream.on('data', (chunk: Buffer) => {
        // The BigModel API returns "data: {...}" lines.
        // We can just proxy them to the client.
        // Or if we want to be safe, we parse and re-emit.
        // Proxying is fastest and simplest if the format is standard SSE.
        res.write(chunk);
      });

      stream.on('end', () => {
        res.write('data: [DONE]\n\n');
        res.end();
      });

      stream.on('error', (err) => {
        console.error('Stream error', err);
        res.write(
          `event: error\ndata: ${JSON.stringify({ message: 'Stream failed' })}\n\n`,
        );
        res.end();
      });
    } catch (error) {
      console.error('Agent stream failed', error);
      res.status(500).json({ message: 'Agent processing failed' });
    }
  }

  async processFile(file: Express.Multer.File, examId?: string): Promise<any> {
    if (file.mimetype === 'application/pdf') {
      return this.processPdf(file);
    } else if (
      file.mimetype ===
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ) {
      return this.processDocx(file);
    } else if (file.mimetype.startsWith('image/')) {
      return this.processImageUpload(file, examId);
    } else {
      throw new Error(`Unsupported file type: ${file.mimetype}`);
    }
  }

  private async processImageUpload(
    file: Express.Multer.File,
    examId?: string,
  ): Promise<any> {
    const ext = path.extname(file.originalname);
    const filename = `${uuidv4()}${ext}`;

    // zhaokao-exam/exampic/{examId}/paper/{filename}
    // If examId is not provided, use 'temp' (though frontend should provide it)
    const folderId = examId || 'temp';
    const objectPath = `zhaokao-exam/exampic/${folderId}/paper/${filename}`;

    const url = await this.ossService.upload(file.buffer, objectPath);

    return {
      type: 'image_scan',
      url: url,
      originalName: file.originalname,
      examId: folderId, // Return this so frontend knows if it was temp
    };
  }

  async recognizeSlices(
    files: Array<Express.Multer.File>,
    examId?: string,
    tool?: string,
    isCrossPage: boolean = false,
    pageIndices?: string,
  ): Promise<any> {
    const base64Images: string[] = [];
    const savedUrls: string[] = [];

    const folderId = examId || 'temp';

    // Save slices and prepare for LLM
    for (const file of files) {
      const ext = path.extname(file.originalname) || '.png';
      const filename = `${uuidv4()}${ext}`;
      // zhaokao-exam/exampic/{examId}/paper/slices/{filename}
      const objectPath = `zhaokao-exam/exampic/${folderId}/paper/slices/${filename}`;

      const url = await this.ossService.upload(file.buffer, objectPath);
      savedUrls.push(url);

      const base64Image = `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
      base64Images.push(base64Image);
    }

    let questions = [];

    if (tool === 'intelligent_agent') {
      // Use BigModel Agent (one request per image)
      this.logger.log('Using Intelligent Agent for recognition/solving');

      const results = await Promise.all(
        savedUrls.map(async (url, index) => {
          try {
            // We pass the URL. BigModelProvider handles it.
            // Prompt is implicit for the agent, or we can add a generic one if allowed.
            const response = await this.llmService.generate('bigmodel', {
              prompt: '请解析此题', // Prompt might be ignored if image is present, depending on provider logic
              images: [url], // Pass URL
              // images: [base64Images[index]], // Fallback to Base64 if needed? BigModelProvider prefers URL if available in list.
              // Actually BigModelProvider uses images[0].
              // We pass the URL because it's safer for size limits if public.
            });

            // The response is unstructured text (solution).
            // We create a question object wrapping it.
            return {
              number: index + 1,
              type: 'essay', // Default to essay/解答题
              content: response.content || '（智能体未返回内容）',
              standardAnswer: response.content, // The agent solves it
              imageUrl: url,
              maxScore: 10, // Default
              recognitionStatus: RecognitionStatus.NORMAL,
            };
          } catch (e) {
            this.logger.error(`Intelligent Agent failed for slice ${index}`, e);
            return {
              number: index + 1,
              type: 'essay',
              content: '解析失败',
              imageUrl: url,
              error: true,
            };
          }
        }),
      );
      questions = results;
    } else {
      // Existing Logic - use database templates
      const userPrompt = await this.llmConfigService.getRenderedTemplate(
        'recognize_slices_user',
        {},
      );
      const systemPrompt = await this.llmConfigService.getRenderedTemplate(
        'recognize_slices_system',
        {},
      );

      // Using configured provider for vision tasks (default: doubao for recognition)
      const response = await this.llmService.generate('doubao', {
        prompt: userPrompt,
        systemPrompt,
        images: base64Images,
        jsonMode: true,
      });

      try {
        const content = JSON.parse(response.content);
        questions = (content.questions || []).map((q, index) => ({
          ...q,
          type:
            q.type === 'choice' ||
            q.type === 'multiple_choice' ||
            q.type === 'fill' ||
            q.type === 'essay'
              ? q.type
              : 'essay',
          imageUrl: savedUrls[index], // Match by index
        }));
        console.log(
          `Successfully recognized ${questions.length} questions from slices`,
        );
      } catch (e) {
        console.error('Failed to parse LLM response as questions:', e);
        throw e;
      }
    }

    return {
      name: 'Scan Recognition',
      subject: '数学',
      grade: '高二',
      totalScore: questions.reduce((sum, q) => sum + (q.maxScore || 0), 0),
      questions: questions.map((q) => ({
        ...q,
        recognitionStatus: RecognitionStatus.NORMAL,
        // Add cross-page information if applicable
        ...(isCrossPage && pageIndices
          ? {
              isCrossPage: true,
              crossPageInfo: {
                pageIndices: pageIndices.split(',').map(Number),
                pageRegions: [], // To be populated by frontend
                mergedImageUrl: savedUrls[0], // The merged image URL
                originalImageUrls: [], // To be populated by frontend
                createdAt: new Date(),
              },
            }
          : {}),
      })),
      _id: examId ? new Types.ObjectId(examId) : undefined, // Optional: return the ID if we used it
    };
  }

  private async processDocx(file: Express.Multer.File): Promise<any> {
    try {
      const result = await mammoth.extractRawText({ buffer: file.buffer });
      const text = result.value;
      console.log('Docx text extracted, length:', text.length);
      return this.parseTextWithLLM(
        text,
        file.originalname.replace('.docx', ''),
      );
    } catch (error) {
      console.error('Error in processDocx:', error);
      throw error;
    }
  }

  private async processPdf(file: Express.Multer.File): Promise<any> {
    try {
      const parser = new PDFParse({ data: file.buffer });
      const data = await parser.getText();
      const text = data.text;
      console.log('PDF text extracted, length:', text.length);
      return this.parseTextWithLLM(text, file.originalname.replace('.pdf', ''));
    } catch (error) {
      console.error('Error in processPdf:', error);
      throw error;
    }
  }

  private async parseTextWithLLM(text: string, originalName: string) {
    // Use database template for text parsing
    const userPrompt = await this.llmConfigService.getRenderedTemplate(
      'parse_text_user',
      { TEXT: text },
    );
    const systemPrompt = await this.llmConfigService.getRenderedTemplate(
      'parse_text_system',
      {},
    );

    const response = await this.llmService.generate('doubao', {
      prompt: userPrompt,
      systemPrompt,
      jsonMode: true,
    });

    let questions = [];
    try {
      const content = JSON.parse(response.content);
      questions = (content.questions || []).map((q) => ({
        ...q,
        type:
          q.type === 'choice' ||
          q.type === 'multiple_choice' ||
          q.type === 'fill' ||
          q.type === 'essay'
            ? q.type
            : 'essay',
      }));
      console.log(`Successfully split into ${questions.length} questions`);
    } catch (e) {
      console.error('Failed to parse LLM response as questions:', e);
      console.log('Raw content:', response.content);
      throw e;
    }

    return {
      name: originalName,
      subject: '数学',
      grade: '高二',
      totalScore: questions.reduce((sum, q) => sum + (q.maxScore || 0), 0),
      questions: questions.map((q) => ({
        ...q,
        recognitionStatus: RecognitionStatus.NORMAL,
      })),
    };
  }

  async create(examData: any): Promise<ExamDocument> {
    const createdExam = new this.examModel(examData);
    return createdExam.save();
  }

  /**
   * 从试卷图片一步创建试卷：LLM 同时完成题目识别和解题
   */
  async createFromImage(dto: {
    image: string;
    name: string;
    subject: string;
    grade: string;
  }) {
    const fs = require('fs');
    fs.appendFileSync('C:/Users/12923/debug-create-image.log', `[${new Date().toISOString()}] SERVICE reached, name=${dto.name}\n`);
    try {
    // 1. 规范化 base64
    let imageBase64 = dto.image;
    if (!imageBase64.startsWith('data:')) {
      imageBase64 = `data:image/png;base64,${imageBase64}`;
    }

    // ──── 第一步：识别题目（仅豆包多模态，不解答）────
    const { systemPrompt, userPrompt } = buildExamRecognitionPrompt(
      dto.subject,
      dto.grade,
    );

    this.logger.log(
      'Phase 1: Calling Doubao for exam image recognition (no solving)...',
    );
    const result = await this.llmService.generate('doubao', {
      prompt: userPrompt,
      systemPrompt,
      images: [imageBase64],
      jsonMode: false,
      model: 'doubao-seed-2-0-pro-260215',
      maxTokens: 32768,
    });

    const parsed = safeJsonParse<any>(result.content);
    if (!parsed || !parsed.questions || !Array.isArray(parsed.questions)) {
      this.logger.error(
        `Failed to parse recognition response: ${result.content?.substring(0, 500)}`,
      );
      throw new Error('LLM 返回的 JSON 格式不正确，无法解析题目列表');
    }

    const recognizedCount = parsed.questions.length;
    this.logger.log(
      `Phase 1 done: recognized ${recognizedCount} questions from image`,
    );

    // 2. 计算总分 & 规范化题目（不带答案）
    const totalScore = parsed.questions.reduce(
      (sum: number, q: any) => sum + (q.maxScore || 5),
      0,
    );

    const questions = parsed.questions.map((q: any, i: number) => ({
      number: q.number || i + 1,
      type:
        q.type === 'choice' ||
        q.type === 'multiple_choice' ||
        q.type === 'fill' ||
        q.type === 'essay'
          ? q.type
          : 'choice',
      content: q.content || '',
      options: q.options || [],
      maxScore: q.maxScore || 5,
      standardAnswer: '', // 暂为空，第二步解题后填入
      difficulty: q.difficulty || 3,
    }));

    // 3. 创建 Exam 文档（答案为空）
    const exam = await this.create({
      name: dto.name,
      subject: dto.subject,
      grade: dto.grade,
      totalScore,
      questions,
    });

    // ──── 第二步：逐题三模型并行解题 ────
    const SOLVING_PROVIDERS = ['deepseek', 'qwen', 'doubao'];
    const BATCH_SIZE = 5;
    const batches = chunk(questions, BATCH_SIZE);

    this.logger.log(
      `Phase 2: Solving ${recognizedCount} questions in ${batches.length} batch(es), ${SOLVING_PROVIDERS.length} models each`,
    );

    for (let bi = 0; bi < batches.length; bi++) {
      const batch: any[] = batches[bi];
      this.logger.log(
        `  Batch ${bi + 1}/${batches.length}: questions ${batch[0].number}-${batch[batch.length - 1].number}`,
      );

      try {
        const batchResults = await Promise.all(
          batch.map((q: any) => {
            // 把选项拼到题目内容中，确保 AI 解题时能看到完整题目
            const fullContent = q.options?.length
              ? q.content + '\n' + q.options.join('\n')
              : q.content;
            return this.solveQuestion(
              exam._id.toString(),
              q.number,
              fullContent,
              q.type,
              SOLVING_PROVIDERS,
            );
          }),
        );

        for (let i = 0; i < batchResults.length; i++) {
          const { answer, consensus } = pickConsensusAnswer(batchResults[i]);
          const examQuestion = exam.questions.find(
            (eq: any) => eq.number === batch[i].number,
          );
          if (examQuestion) {
            examQuestion.standardAnswer = answer;
          }
          this.logger.debug(
            `    Q${batch[i].number}: answer=${answer}, consensus=${consensus}/3`,
          );
        }

        // 每批持久化
        await exam.save();
      } catch (err: any) {
        this.logger.error(
          `  Batch ${bi + 1} failed: ${err.message}, continuing...`,
        );
      }
    }

    this.logger.log(
      `Phase 2 done: solved ${recognizedCount} questions for exam ${exam._id}`,
    );

    return exam;
    } catch (err: any) {
      this.logger.error(`createFromImage FAILED: ${err.message}\n${err.stack}`);
      throw err;
    }
  }

  async update(id: string, examData: any): Promise<ExamDocument> {
    return this.examModel.findByIdAndUpdate(id, examData, { new: true }).exec();
  }

  /**
   * Find all exams with optional summary mode
   * @param summary - If true, returns minimal data for list view (no heavy question details)
   */
  async findAll(summary: boolean = true): Promise<any[]> {
    if (summary) {
      // For list view, use aggregation to return only necessary fields
      return this.examModel.aggregate([
        {
          $project: {
            _id: 1,
            name: 1,
            subject: 1,
            grade: 1,
            totalScore: 1,
            remark: 1,
            questionCount: { $size: '$questions' },
            createdAt: 1,
            updatedAt: 1,
          },
        },
        { $sort: { createdAt: -1 } },
      ]);
    }
    // Full data for detailed view
    return this.examModel
      .find()
      .populate('questions.knowledgePoints')
      .sort({ createdAt: -1 })
      .exec();
  }

  async findOne(id: string): Promise<any> {
    const start = Date.now();
    // 1. 获取 exam 数据（不包含 populate，避免 N+1）
    // 只选择需要的字段，减少数据传输量（文档约2MB，需要优化）
    const exam = await this.examModel
      .findById(id)
      .select({
        // 排除不需要的字段
        __v: 0,
        createdAt: 0,
        updatedAt: 0,
        // 排除题目中的大字段（这些字段很少在列表页使用）
        'questions.crossPageInfo': 0,
        'questions.scoringCriteria': 0,
        'questions.standardLatex': 0,
      })
      .lean()
      .exec();
    this.logger.debug(`[Exam.findById] took ${Date.now() - start}ms`);

    if (!exam) {
      return null;
    }

    // 2. 收集所有唯一的 knowledgePoint IDs
    const kpIdSet = new Set<string>();
    exam.questions?.forEach((q: any) => {
      q.knowledgePoints?.forEach((kpId: any) => {
        kpIdSet.add(kpId.toString());
      });
    });

    // 如果没有知识点，直接返回
    if (kpIdSet.size === 0) {
      return exam;
    }

    // 3. 批量查询所有知识点（单次查询）
    const kpStart = Date.now();
    const kpIds = Array.from(kpIdSet).map((id) => new Types.ObjectId(id));
    const knowledgePoints = await this.knowledgePointModel
      .find({ _id: { $in: kpIds } })
      .select('_id name level parentId')
      .lean()
      .exec();
    this.logger.debug(
      `[KnowledgePoint.find] ${kpIds.length} IDs took ${Date.now() - kpStart}ms`,
    );

    // 4. 构建知识点查找 Map
    const kpMap = new Map<string, any>();
    knowledgePoints.forEach((kp) => {
      kpMap.set(kp._id.toString(), kp);
    });

    // 5. 手动填充知识点数据
    const populatedQuestions = exam.questions?.map((q: any) => ({
      ...q,
      knowledgePoints:
        q.knowledgePoints?.map((kpId: any) => {
          const kp = kpMap.get(kpId.toString());
          return (
            kp || {
              _id: kpId,
              name: '未知知识点',
            }
          );
        }) || [],
    }));

    this.logger.debug(
      `[findOne] total: ${Date.now() - start}ms, questions: ${exam.questions?.length || 0}, knowledgePoints: ${kpIds.length}`,
    );

    return {
      ...exam,
      questions: populatedQuestions,
    };
  }

  async getExamKnowledgeMap(examId: string): Promise<any> {
    // 1. 获取 exam 数据（不包含 populate，避免 N+1）
    const exam = await this.examModel.findById(examId).lean().exec();
    if (!exam) throw new Error('Exam not found');

    // 2. 收集所有唯一的 knowledgePoint IDs
    const kpIdSet = new Set<string>();
    exam.questions?.forEach((q: any) => {
      q.knowledgePoints?.forEach((kpId: any) => {
        kpIdSet.add(kpId.toString());
      });
    });

    // 如果没有知识点，返回空数组
    if (kpIdSet.size === 0) {
      return [];
    }

    // 3. 批量查询所有知识点（单次查询）
    const kpIds = Array.from(kpIdSet).map((id) => new Types.ObjectId(id));
    const knowledgePoints = await this.knowledgePointModel
      .find({ _id: { $in: kpIds } })
      .select('_id name')
      .lean()
      .exec();

    // 4. 构建知识点查找 Map
    const kpInfoMap = new Map<string, any>();
    knowledgePoints.forEach((kp) => {
      kpInfoMap.set(kp._id.toString(), kp);
    });

    // 5. 统计知识点数据
    const kpStatsMap = new Map<string, any>();

    exam.questions?.forEach((q: any) => {
      if (q.knowledgePoints && q.knowledgePoints.length > 0) {
        q.knowledgePoints.forEach((kpId: any) => {
          const id = kpId.toString();
          const kpInfo = kpInfoMap.get(id);

          if (!kpStatsMap.has(id)) {
            kpStatsMap.set(id, {
              _id: id,
              name: kpInfo?.name || '未知知识点',
              questions: [],
              totalScore: 0,
              avgDifficulty: 0,
            });
          }
          const data = kpStatsMap.get(id);
          data.questions.push(q.number);
          data.totalScore += q.maxScore;
          data.avgDifficulty += q.difficulty || 3;
        });
      }
    });

    // Finalize stats
    const result = Array.from(kpStatsMap.values()).map((item) => ({
      ...item,
      avgDifficulty:
        Math.round((item.avgDifficulty / item.questions.length) * 10) / 10,
    }));

    return result;
  }

  async getExamStats(examId: string): Promise<any> {
    const stats = await this.solutionModel.aggregate([
      { $match: { examId: new Types.ObjectId(examId) } },
      { $group: { _id: '$questionNumber', count: { $sum: 1 } } },
    ]);

    // Convert to map for easier lookup: { questionNumber: count }
    const result = {};
    stats.forEach((s) => {
      result[s._id] = s.count;
    });
    return result;
  }

  async solveQuestion(
    examId: string,
    questionNumber: number,
    questionContent: string,
    questionType?: string,
    providers?: string[],
    includeImage = false,
    refresh = false,
  ): Promise<any> {
    // Use database-backed provider list
    // Default to common answering providers if not specified
    const defaultProviders = ['deepseek', 'qwen', 'doubao'];
    const answeringProviders =
      providers && providers.length > 0 ? providers : defaultProviders;

    // Fetch question type if not provided (from exam document)
    let finalType = questionType;
    const exam = await this.examModel.findById(examId);
    if (!finalType && exam) {
      const question = exam.questions.find(
        (q: any) => q.number === questionNumber,
      );
      finalType = question?.type;
    }

    this.logger.log(
      `[solveQuestion] Using providers: ${answeringProviders.join(', ')}`,
    );

    // If includeImage is true, fetch the question image
    const questionImages: string[] = [];
    if (includeImage) {
      const exam = await this.examModel.findById(examId);
      const question = exam?.questions.find(
        (q: any) => q.number === questionNumber,
      );
      if (question?.imageUrl) {
        questionImages.push(question.imageUrl);
        this.logger.log(
          `[solveQuestion] Including image for question ${questionNumber}: ${question.imageUrl}`,
        );
      }
    }

    // 1. Check cache per provider, skip those already solved (unless refresh)
    const cacheMap = new Map<string, any>();
    const missingProviders: string[] = [];

    if (!refresh) {
      const cachedResults = await Promise.all(
        answeringProviders.map(async (p) => {
          const doc = await this.solutionModel
            .findOne({
              examId: new Types.ObjectId(examId),
              questionNumber,
              provider: p,
            })
            .sort({ createdAt: -1 })
            .exec();
          return { provider: p, doc };
        }),
      );

      for (const { provider, doc } of cachedResults) {
        if (doc) {
          cacheMap.set(provider, {
            provider: doc.provider,
            success: doc.success,
            reasoning: doc.reasoning,
            answer: doc.answer,
            latex: doc.latex,
            error: doc.error,
            createdAt: doc['createdAt'],
          });
        } else {
          missingProviders.push(provider);
        }
      }
    } else {
      missingProviders.push(...answeringProviders);
    }

    // 2. Only call AI for providers without cached results
    if (missingProviders.length > 0) {
      const prompt = await this.llmConfigService.getRenderedTemplate(
        'solve_question',
        { CONTENT: questionContent, TYPE: finalType || '' },
      );
      const systemPrompt =
        '你是一个高中数学老师。请按照要求解答题目，直接输出文本，不要输出 JSON。';

      const requests = missingProviders.map((provider) => ({
        provider,
        request: {
          prompt,
          systemPrompt,
          jsonMode: false,
          images:
            includeImage && questionImages.length > 0
              ? questionImages
              : undefined,
        },
      }));

      const results = await this.llmService.generateAll(requests);

      // 3. Save fresh results to DB and populate cacheMap
      const savedResults = await Promise.all(
        results.map(async (res) => {
          const modelName = res.provider;

          let solutionData: any = {
            examId: new Types.ObjectId(examId),
            questionNumber,
            provider: res.provider,
            model: modelName,
            success: res.success,
          };

          if (res.success) {
            const content = res.content;

            // 提取【答案】
            const answerMatch = content.match(/【答案】([\s\S]*?)$/);
            const answer = answerMatch ? answerMatch[1].trim() : '';

            // 提取【陷阱分析】
            let trapAnalysis: any[] | null = null;
            const trapMatch = content.match(
              /【陷阱分析】\s*([\s\S]*?)(?:$|(?=【))/
            );
            if (trapMatch) {
              const trapLines = trapMatch[1]
                .split('\n')
                .map((s) => s.trim())
                .filter((s) => s.length > 0);
              trapAnalysis = [];
              for (const line of trapLines) {
                const parsed = line.match(
                  /^([A-H])\s*[:：]\s*(强逻辑陷阱|模糊干扰项|凑数随机项)\s*[-—]\s*(.+)$/
                );
                if (parsed) {
                  trapAnalysis.push({
                    label: parsed[1],
                    trap_type: parsed[2],
                    description: parsed[3],
                  });
                }
              }
            }

            // 如果有陷阱分析，存到题目元数据
            if (trapAnalysis && trapAnalysis.length > 0) {
              try {
                await this.examModel.updateOne(
                  {
                    _id: new Types.ObjectId(examId),
                    'questions.number': questionNumber,
                  },
                  {
                    $set: {
                      'questions.$.extension.commonTraps': trapAnalysis
                        .map((t) => `${t.label}: ${t.trap_type} - ${t.description}`)
                        .join('\n'),
                    },
                  },
                );
              } catch (err) {
                this.logger.warn(`Failed to save trap analysis: ${err}`);
              }
            }

            solutionData = {
              ...solutionData,
              reasoning: content,
              answer: answer,
              latex: answer,
              trapAnalysis,
            };
          } else {
            solutionData.error = res.error;
          }

          const saved = await new this.solutionModel(solutionData).save();
          const result = {
            provider: saved.provider,
            success: saved.success,
            reasoning: saved.reasoning,
            answer: saved.answer,
            latex: saved.latex,
            error: saved.error,
            createdAt: saved['createdAt'],
          };
          cacheMap.set(saved.provider, result);
          return result;
        }),
      );
    }

    // 4. Return results in the order of answeringProviders
    return answeringProviders.map((p) => cacheMap.get(p)!);
  }

  async getSolutionHistory(
    examId: string,
    questionNumber: number,
  ): Promise<any> {
    const history = await this.solutionModel
      .find({ examId: new Types.ObjectId(examId), questionNumber })
      .sort({ createdAt: -1 })
      .exec();

    // Calculate statistics
    const stats: Record<string, { count: number; providers: Set<string> }> = {};
    history.forEach((h) => {
      if (h.success && h.answer) {
        const key = h.answer.trim().toUpperCase();
        if (!stats[key]) {
          stats[key] = { count: 0, providers: new Set() };
        }
        stats[key].count++;
        stats[key].providers.add(h.provider);
      }
    });

    const agreementStats = Object.entries(stats).map(([answer, data]) => ({
      answer,
      count: data.count,
      providers: Array.from(data.providers),
    }));

    return {
      history,

      agreementStats,
    };
  }

  async batchAnswerQuestions(
    questions: Array<{ id: string | number; content: string; type: string }>,
  ): Promise<any[]> {
    const defaultProvider = 'deepseek'; // Default to deepseek

    // Process in parallel with a concurrency limit if needed (for now, Promise.all)

    const results = await Promise.all(
      questions.map(async (q) => {
        // Use database template for batch answering
        const prompt = await this.llmConfigService.getRenderedTemplate(
          'batch_answer_questions',
          { CONTENT: q.content, TYPE: q.type },
        );

        try {
          const res = await this.llmService.generate(defaultProvider, {
            prompt,
            jsonMode: true,
          });

          const content = JSON.parse(res.content);

          return {
            id: q.id,

            standardAnswer: content.answer,

            analysis: content.analysis,
          };
        } catch (e) {
          console.error(`Failed to answer question ${q.id}:`, e);

          return {
            id: q.id,

            standardAnswer: '',

            analysis: '',

            error: true,
          };
        }
      }),
    );

    return results;
  }

  async remove(id: string): Promise<any> {
    // Also delete from OSS
    await this.ossService.deleteFolder(`zhaokao-exam/exampic/${id}/`);
    return this.examModel.findByIdAndDelete(id).exec();
  }

  async reRecognizeQuestion(imageUrl: string): Promise<any> {
    // 1. Extract object path from URL
    // URL format: http://zhaokao-yzj.oss-cn-beijing.aliyuncs.com/zhaokao-exam/exampic/...
    // or /uploads/... (if local, but we migrated)

    let objectPath = '';
    const cdnUrl = this.ossService['cdnUrl']; // Access private property via bracket if needed or make public. Better: extract from URL structure.

    if (imageUrl.includes('.aliyuncs.com/')) {
      const parts = imageUrl.split('.aliyuncs.com/');
      if (parts.length > 1) objectPath = parts[1];
    } else {
      // Fallback or handle other formats
      throw new Error('Invalid image URL');
    }

    // 2. Get buffer
    const buffer = await this.ossService.getBuffer(objectPath);
    const base64Image = `data:image/png;base64,${buffer.toString('base64')}`; // Assume PNG or detect

    // 3. Call LLM - use same templates as recognizeSlices for consistency
    const userPrompt = await this.llmConfigService.getRenderedTemplate(
      'recognize_slices_user',
      {},
    );
    const systemPrompt = await this.llmConfigService.getRenderedTemplate(
      'recognize_slices_system',
      {},
    );

    const response = await this.llmService.generate('doubao', {
      prompt: userPrompt,
      systemPrompt,
      images: [base64Image],
      jsonMode: true,
    });

    try {
      const content = JSON.parse(response.content);
      // For single question, we expect content.questions[0]
      const questions = content.questions || [];
      const q = questions[0] || {};

      return {
        ...q,
        type:
          q.type === 'choice' ||
          q.type === 'multiple_choice' ||
          q.type === 'fill' ||
          q.type === 'essay'
            ? q.type
            : 'essay',
      };
    } catch (e) {
      console.error('Failed to parse re-recognition result', e);
      throw e;
    }
  }

  /**
   * Create a new solution record manually (e.g. for Agent stream results)
   */
  async createSolutionRecord(data: {
    examId: string;
    questionNumber: number;
    provider: string;
    answer: string;
    reasoning?: string;
    latex?: string;
    success?: boolean;
  }): Promise<any> {
    const solutionData = {
      examId: new Types.ObjectId(data.examId),
      questionNumber: data.questionNumber,
      provider: data.provider,
      model: 'agent', // or pass model if available
      success: data.success !== undefined ? data.success : true,
      answer: data.answer,
      reasoning: data.reasoning,
      latex: data.latex,
    };

    const saved = await new this.solutionModel(solutionData).save();
    return saved;
  }

  /**
   * Delete a specific AI answer record
   * @param solutionId - The ID of the solution record to delete
   * @returns The deleted record
   */
  async deleteSolutionRecord(solutionId: string): Promise<any> {
    const deletedRecord = await this.solutionModel
      .findByIdAndDelete(solutionId)
      .exec();
    if (!deletedRecord) {
      throw new Error('Solution record not found');
    }
    return deletedRecord;
  }

  /**
   * Delete all AI answer records for a specific question
   * @param examId - The exam ID
   * @param questionNumber - The question number
   * @returns Delete result
   */
  async deleteQuestionSolutions(
    examId: string,
    questionNumber: number,
  ): Promise<any> {
    const result = await this.solutionModel
      .deleteMany({
        examId: new Types.ObjectId(examId),
        questionNumber,
      })
      .exec();
    return { deletedCount: result.deletedCount };
  }

  /**
   * Update a single AI solution record
   * @param solutionId - The ID of the solution record to update
   * @param updates - The fields to update
   * @returns The updated record
   */
  async updateSolutionRecord(
    solutionId: string,
    updates: {
      answer?: string;
      reasoning?: string;
      latex?: string;
      success?: boolean;
    },
  ): Promise<any> {
    const updatedRecord = await this.solutionModel
      .findByIdAndUpdate(solutionId, { $set: updates }, { new: true })
      .exec();

    if (!updatedRecord) {
      throw new Error('Solution record not found');
    }
    return updatedRecord;
  }

  /**
   * Delete all AI answer records for an entire exam
   * @param examId - The exam ID
   * @returns Delete result
   */
  async deleteExamSolutions(examId: string): Promise<any> {
    const result = await this.solutionModel
      .deleteMany({
        examId: new Types.ObjectId(examId),
      })
      .exec();
    return { deletedCount: result.deletedCount };
  }

  /**
   * 分析题目难度
   * 使用 AI 分析题目的四个维度难度
   */
  async analyzeDifficulty(
    examId: string,
    questionNumber: number,
    provider: string = 'deepseek',
  ): Promise<any> {
    const exam = await this.examModel.findById(examId);
    if (!exam) {
      throw new Error('试卷不存在');
    }

    const question = exam.questions.find((q) => q.number === questionNumber);
    if (!question) {
      throw new Error('题目不存在');
    }

    // 构建 AI 提示词
    const prompt = `请分析以下高中数学题目的难度，从以下四个维度进行评分（1-5分）：
1. 计算难度：需要多少计算步骤和技巧
2. 知识点交叉程度：涉及多少知识点的综合运用
3. 思维跳跃性：思维转换的跨度
4. 步骤长度：解题步骤的数量和复杂度

题目内容：
${question.content}

请按照以下 JSON 格式输出（不要包含任何其他文字）：
{
  "computationalComplexity": 数字1-5,
  "knowledgeIntersection": 数字1-5,
  "cognitiveLeap": 数字1-5,
  "stepLength": 数字1-5,
  "overallDifficulty": 数字1-5,
  "reasoning": "简短的难度分析说明"
}`;

    try {
      const response = await this.llmService.generate(provider, {
        prompt,
        systemPrompt: '你是一个专业的数学教育分析专家。',
        jsonMode: true,
      });

      // 解析 AI 响应
      this.logger.debug(
        `难度分析 AI 原始响应: ${response.content?.substring(0, 500)}...`,
      );
      const analysisData = safeJsonParse<any>(response.content);
      if (!analysisData) {
        this.logger.error(
          `无法解析难度分析 AI 响应，原始内容: ${response.content}`,
        );
        throw new Error('AI 返回的 JSON 格式不正确');
      }

      // 保存到数据库（这里简化处理，实际应该使用 schema）
      const result = {
        examId,
        questionNumber,
        ...analysisData,
        provider,
        analyzedAt: new Date(),
      };

      return result;
    } catch (error) {
      this.logger.error('难度分析失败', error);
      throw new Error('难度分析失败：' + error.message);
    }
  }

  /**
   * 获取题目拓展信息
   */
  async getExtensionInfo(examId: string, questionNumber: number): Promise<any> {
    // 这里简化处理，实际应该从数据库查询
    // 暂时返回默认结构
    return {
      examId,
      questionNumber,
      questionType: { mainType: '', subType: '' },
      characteristics: { conditions: [], questions: [] },
      solutionTemplate: { mainline: '', coreTechnique: '' },
      knowledgePoints: { core: [], combination: '' },
      coreTechniques: [],
      commonPitfalls: [],
      abilities: [],
      thinkingMethods: [],
      errorReasons: [],
    };
  }

  /**
   * 更新题目拓展信息
   */
  async updateExtensionInfo(
    examId: string,
    questionNumber: number,
    extensionData: any,
  ): Promise<any> {
    const exam = await this.examModel.findById(examId);
    if (!exam) {
      throw new Error('试卷不存在');
    }

    const questionIndex = exam.questions.findIndex(
      (q) => q.number === questionNumber,
    );
    if (questionIndex === -1) {
      throw new Error('题目不存在');
    }

    // 更新题目的 extension 字段
    exam.questions[questionIndex].extension = {
      ...exam.questions[questionIndex].extension,
      ...extensionData.extension,
    };

    await exam.save();

    return {
      success: true,
      message: '拓展信息已更新',
      data: exam.questions[questionIndex].extension,
    };
  }

  /**
   * AI 分析题目拓展信息
   */
  async aiAnalyzeExtension(
    examId: string,
    questionNumber: number,
    provider: string = 'doubao',
  ): Promise<any> {
    const exam = await this.examModel.findById(examId);
    if (!exam) {
      throw new Error('试卷不存在');
    }

    const question = exam.questions.find((q) => q.number === questionNumber);
    if (!question) {
      throw new Error('题目不存在');
    }

    // 构建 AI 提示词
    const prompt = `请分析以下高中数学题目的拓展信息，包括：
1. 题眼：题目中的关键信息或突破口
2. 条件转化：如何将题目条件进行转化
3. 相似障碍：类似的题型或常见错误点

题目内容：
${question.content}

请按照以下 JSON 格式输出（不要包含任何其他文字）：
{
  "questionEye": "题眼描述",
  "conditionTransform": "条件转化方法",
  "similarObstacles": ["相似障碍1", "相似障碍2"]
}`;

    try {
      const response = await this.llmService.generate(provider, {
        prompt,
        systemPrompt: '你是一个专业的数学教育分析专家。',
        jsonMode: true,
      });

      // 解析 AI 响应
      this.logger.debug(
        `拓展信息 AI 原始响应: ${response.content?.substring(0, 500)}...`,
      );
      const analysisData = safeJsonParse<any>(response.content);
      if (!analysisData) {
        this.logger.error(
          `无法解析拓展信息 AI 响应，原始内容: ${response.content}`,
        );
        throw new Error('AI 返回的 JSON 格式不正确');
      }

      // 返回AI分析结果（三个实时分析字段）
      return {
        keyInsight: analysisData.keyInsight || analysisData.questionEye || '',
        conditionTransform: analysisData.conditionTransform || '',
        similarObstacles: Array.isArray(analysisData.similarObstacles)
          ? analysisData.similarObstacles.join('\n')
          : analysisData.similarObstacles || '',
        provider,
        analyzedAt: new Date(),
      };
    } catch (error) {
      this.logger.error('拓展信息分析失败', error);
      throw new Error('拓展信息分析失败：' + error.message);
    }
  }

  /**
   * Upload template sample image to OSS and update exam
   */
  async uploadTemplateSample(
    examId: string,
    file: Express.Multer.File,
    pageIndex: number,
  ): Promise<{ url: string }> {
    const exam = await this.examModel.findById(examId);
    if (!exam) {
      throw new Error('试卷不存在');
    }

    // Upload to OSS
    const objectPath = `zhaokao-exam/exampic/${examId}/template/page_${pageIndex}.png`;
    const url = await this.ossService.upload(file.buffer, objectPath);

    // Initialize templateConfig if not exists
    if (!exam.templateConfig) {
      exam.templateConfig = { pages: [] };
    }

    // Ensure pages array is large enough
    while (exam.templateConfig.pages.length <= pageIndex) {
      exam.templateConfig.pages.push({
        pageIndex: exam.templateConfig.pages.length,
        regions: [],
      });
    }

    // Update sampleImage for the page
    exam.templateConfig.pages[pageIndex].sampleImage = url;
    await exam.save();

    this.logger.log(
      `Template sample uploaded for exam ${examId}, page ${pageIndex}: ${url}`,
    );

    return { url };
  }

  async getExamAnalysis(examId: string) {
    return this.examAnalysisService.getOrGenerateAnalysis(examId);
  }

  async getExamAnalysisOnly(examId: string) {
    return this.examAnalysisService.getAnalysisOnly(examId);
  }

  async regenerateExamAnalysis(examId: string) {
    return this.examAnalysisService.regenerateAnalysis(examId);
  }
}

/**
/**
 * 共识投票：从多个模型结果中选出多数一致答案。
 * 选择题答案归一化取首字母。全不一致时取豆包。
 */
function pickConsensusAnswer(results: any[]): {
  answer: string;
  consensus: number;
  reasoningFrom: string;
} {
  const valid = results.filter((r) => r.success && r.answer);
  if (valid.length === 0) return { answer: '', consensus: 0, reasoningFrom: '' };

  const normalizeChoice = (raw: string) => raw.trim().charAt(0).toUpperCase();

  const buckets: Record<string, string[]> = {};
  for (const r of valid) {
    const key = normalizeChoice(r.answer);
    if (!buckets[key]) buckets[key] = [];
    buckets[key].push(r.provider);
  }

  let best = '',
    maxCount = 0;
  for (const [ans, providers] of Object.entries(buckets)) {
    if (providers.length > maxCount) {
      maxCount = providers.length;
      best = ans;
    }
  }

  // 全不一致 → 取 doubao（豆包看过原图，更可靠）
  if (maxCount === 1) {
    const db = valid.find((r) => r.provider === 'doubao');
    best = normalizeChoice(db?.answer || valid[0]?.answer || '');
  }

  const winner = valid.find((r) => normalizeChoice(r.answer) === best);
  return {
    answer: best,
    consensus: maxCount,
    reasoningFrom: winner?.provider || '',
  };
}

/** 将数组按指定大小分块 */
function chunk<T>(arr: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    result.push(arr.slice(i, i + size));
  }
  return result;
}

/**
 * 构造试卷识别 Prompt：让多模态 LLM 仅识别题目结构，不解答
 */
function buildExamRecognitionPrompt(subject: string, grade: string): {
  systemPrompt: string;
  userPrompt: string;
} {
  const systemPrompt = `你是一位经验丰富的${grade}${subject}教师。你的任务是识别试卷图片中的所有题目结构。

请严格遵守以下要求：
1. 识别图片中所有题目，按顺序编号
2. 判断每道题的类型（choice 单选题 / multiple_choice 多选题 / fill 填空题 / essay 解答题）
3. 选择题必须列出所有选项（如 A. xxx, B. xxx, C. xxx, D. xxx）
4. 估算每道题的分值（默认单选题5分，填空题5分，解答题10-12分）
5. 估算每道题的难度（1-5，1最简单，5最难）
6. 仅输出 JSON，不要包含任何额外文字
⚠️ 不需要给出答案和解题过程，后续会单独处理`;

  const userPrompt = `请分析这张${grade}${subject}试卷图片，识别所有题目的结构。

输出格式（纯 JSON）：
{
  "questions": [
    {
      "number": 1,
      "type": "choice",
      "content": "已知集合 A={1,2,3}，B={2,3,4}，则 A∩B 等于",
      "options": ["A. {1,2}", "B. {2,3}", "C. {3,4}", "D. {1,4}"],
      "maxScore": 5,
      "difficulty": 2
    }
  ]
}

仅输出 JSON，不要给出答案，不要包含解题过程。`;

  return { systemPrompt, userPrompt };
}
