import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  StudentMistake,
  MistakeStatus,
  SourceType,
} from './schemas/student-mistake.schema';
import { DailyReviewTask } from './schemas/review-plan.schema';
import { BankQuestion } from '../exam/schemas/bank-question.schema';
import { QuestionPattern } from '../question-pattern/schemas/question-pattern.schema';
import { Student, StudentDocument } from '../grading/schemas/student.schema';
import { Exam, ExamDocument } from '../exam/schemas/exam.schema';
import {
  CreateMistakeFromCameraDto,
  CreateMistakeFromSystemDto,
} from './dto/create-mistake.dto';
import {
  RecommendFromMistakesDto,
  SimilarProblemRecommendation,
} from './dto/recommendation.dto';
import { AnalysisEngineService } from './analysis-engine.service';
import { LLMService } from '../llm/llm.service';
import * as dayjs from 'dayjs';

@Injectable()
export class MistakeBookService {
  constructor(
    @InjectModel(StudentMistake.name)
    private mistakeModel: Model<StudentMistake>,
    @InjectModel(DailyReviewTask.name)
    private taskModel: Model<DailyReviewTask>,
    @InjectModel(BankQuestion.name) private questionModel: Model<BankQuestion>,
    @InjectModel(QuestionPattern.name)
    private patternModel: Model<QuestionPattern>,
    @InjectModel(Student.name) private studentModel: Model<StudentDocument>,
    @InjectModel(Exam.name) private examModel: Model<ExamDocument>,
    private readonly analysisEngine: AnalysisEngineService,
    private readonly llmService: LLMService,
  ) {}

  // --- Phase 1: Ingestion & Deduplication ---

  /**
   * Scenario A: Camera Upload Ingestion
   */
  async ingestFromCamera(
    dto: CreateMistakeFromCameraDto,
  ): Promise<StudentMistake> {
    // 1. Check for duplicates using Vector Search (Placeholder)
    const duplicate = await this.findDuplicateByVector(
      dto.studentId,
      dto.ocrText,
    );

    if (duplicate) {
      // 2. If duplicate exists (> 0.95 similarity), update it
      // Logic: Update lastErrorAt, increment count
      duplicate.errorCount += 1;
      duplicate.lastErrorAt = new Date();
      if (
        duplicate.status === MistakeStatus.MASTERED ||
        duplicate.status === MistakeStatus.FIXED
      ) {
        duplicate.status = MistakeStatus.RELAPSE;
      }
      return duplicate.save();
    }

    // 3. Create new mistake record
    const newMistake = new this.mistakeModel({
      studentId: new Types.ObjectId(dto.studentId),
      sourceType: SourceType.CAMERA_UPLOAD,
      sourceReference: {
        imageUrl: dto.imageUrl,
        ocrText: dto.ocrText,
      },
      status: MistakeStatus.OPEN,
      errorCount: 1,
      lastErrorAt: new Date(),
      analysis: {
        // Initial empty analysis, to be filled by AnalysisEngine
        initialCauses: [],
        confidence: 0,
        isKnowledgeBased: false,
      },
    });

    return newMistake.save();
  }

  /**
   * Scenario B: System Exam Ingestion
   */
  async ingestFromSystem(
    dto: CreateMistakeFromSystemDto,
  ): Promise<StudentMistake> {
    // 1. Check for duplicates using Question ID (Exact Match)
    const duplicate = await this.findDuplicateBySystemId(
      dto.studentId,
      dto.questionId,
    );

    if (duplicate) {
      duplicate.errorCount += 1;
      duplicate.lastErrorAt = new Date();
      // Reset status if it was previously mastered
      if (
        duplicate.status === MistakeStatus.MASTERED ||
        duplicate.status === MistakeStatus.FIXED
      ) {
        duplicate.status = MistakeStatus.RELAPSE;
      }
      return duplicate.save();
    }

    // 2. Fetch Question Details and Student Info
    const question = await this.questionModel.findById(dto.questionId);
    const student = await this.studentModel.findById(dto.studentId);

    // Determine student level (Default L4 if missing)
    const studentLevel = student?.levelInfo?.levelCode || 'L4';

    // Determine difficulty (Default MID)
    const diffMap = { 1: 'EASY', 2: 'EASY', 3: 'MID', 4: 'HARD', 5: 'HARD' };
    const difficulty = diffMap[question?.difficulty || 3] || 'MID';

    // 3. Run Deep Analysis
    const errorCategory = this.analysisEngine.classifyMistake(
      question?.type || 'SINGLE',
      dto.userScore || 0,
      dto.fullScore || 5, // BankQuestion doesn't have score, use DTO or default
      dto.studentAnswer,
    );

    // Predict Initial Causes (Async/Mock)
    const analysisResult = await this.analysisEngine.predictInitialCauses(
      question?.content || '',
      question?.answer || '',
      dto.studentAnswer,
      { studentLevel, difficulty },
    );

    // Statistical Verification
    // Use the primary knowledge point for verification
    const primaryKP =
      (question?.knowledgePoints?.[0] as unknown as string) || '';
    const verification = await this.analysisEngine.verifyCause(
      dto.studentId,
      primaryKP,
    );

    // 4. Create new record
    const newMistake = new this.mistakeModel({
      studentId: new Types.ObjectId(dto.studentId),
      questionId: new Types.ObjectId(dto.questionId),
      sourceType: SourceType.SYSTEM_EXAM,
      sourceReference: {
        examId: new Types.ObjectId(dto.examId),
      },
      analysis: {
        // Step 1: Classification
        errorCategory: errorCategory,

        // Step 2: Static Info
        difficultyLevel: question?.difficulty || 3,
        knowledgePoints:
          question?.knowledgePoints?.map((id) => id.toString()) || [],
        questionType: question?.type,

        // Step 3: Analysis Results
        initialCauses: analysisResult.causes, // Updated structure
        verifiedCause: verification.verifiedCause,
        causeType: verification.causeType,
        confidence: analysisResult.confidence || verification.confidence, // Prefer new confidence
        isKnowledgeBased: verification.causeType === 'KNOWLEDGE',
      },
      status: MistakeStatus.OPEN,
      errorCount: 1,
      lastErrorAt: new Date(),
    });

    return newMistake.save();
  }

  // --- Phase 4.5: Reflection ---

  async addReflection(
    mistakeId: string,
    content: string,
    version: number,
  ): Promise<StudentMistake> {
    const mistake = await this.mistakeModel.findById(mistakeId);
    if (!mistake) throw new Error('Mistake not found');

    if (!mistake.reflectionLogs) {
      mistake.reflectionLogs = [];
    }

    mistake.reflectionLogs.push({
      version,
      content,
      userConfirmed: true,
      createdAt: new Date(),
    });

    // If reflection is added, we can assume it's moving towards FIXED or EXPLAINED
    if (mistake.status === MistakeStatus.OPEN) {
      mistake.status = MistakeStatus.EXPLAINED;
    }

    return mistake.save();
  }

  // --- Helper Methods ---

  private async findDuplicateByVector(
    studentId: string,
    ocrText?: string,
  ): Promise<StudentMistake | null> {
    if (!ocrText) return null;

    // TODO: Implement actual Vector Search here
    // For Phase 1 (Prototype): Use simple text match or assume no duplicate if text is short
    // In production, this would call a Vector DB service.

    // Simple exact match fallback for prototype
    return this.mistakeModel
      .findOne({
        studentId,
        'sourceReference.ocrText': ocrText,
      })
      .exec();
  }

  private async findDuplicateBySystemId(
    studentId: string,
    questionId: string,
  ): Promise<StudentMistake | null> {
    return this.mistakeModel
      .findOne({
        studentId,
        questionId,
      })
      .exec();
  }

  // --- Legacy / Ongoing Refactor Methods (Retained for compatibility) ---

  /**
   * 核心任务：为学生生成今日复习计划
   * @deprecated logic needs to be moved to StrategyEngine
   */
  async generateDailyPlan(studentId: string) {
    // Placeholder to keep controller working, will replace with StrategyEngine later
    return [];
  }

  /**
   * 更新错题复习状态
   * @deprecated logic needs to be moved to ReviewService
   */
  async submitReview(
    mistakeId: string,
    result: 'FORGOT' | 'HARD' | 'GOOD' | 'EASY',
  ) {
    // Placeholder
    return null;
  }

  async findByStudent(studentId: string) {
    return this.mistakeModel.find({ studentId }).sort({ createdAt: -1 }).exec();
  }

  async createMistake(data: any) {
    // Legacy create
    const mistake = new this.mistakeModel(data);
    return mistake.save();
  }

  // --- Recommendation Feature: Generate similar problems based on mistakes ---

  /**
   * 根据错题推荐相似题目
   * @param dto 推荐请求参数
   * @returns 相似题目推荐列表
   */
  async recommendFromMistakes(
    dto: RecommendFromMistakesDto,
  ): Promise<SimilarProblemRecommendation[]> {
    const {
      studentId,
      examId,
      mistakeIds,
      count = 3,
      difficultyAdjustment = 'same',
    } = dto;

    // 1. 构建错题查询条件
    const query: any = { studentId: new Types.ObjectId(studentId) };

    if (examId) {
      query['sourceReference.examId'] = new Types.ObjectId(examId);
    }

    if (mistakeIds && mistakeIds.length > 0) {
      query._id = { $in: mistakeIds.map((id) => new Types.ObjectId(id)) };
    }

    // 2. 查询错题
    const mistakes = await this.mistakeModel.find(query).exec();

    if (mistakes.length === 0) {
      return [];
    }

    // 3. 为每个错题生成相似题目
    const recommendations: SimilarProblemRecommendation[] = [];

    for (const mistake of mistakes) {
      const recommendation = await this.generateSimilarProblemsForMistake(
        mistake,
        count,
        difficultyAdjustment,
      );
      recommendations.push(recommendation);
    }

    return recommendations;
  }

  /**
   * 为单个错题生成相似题目
   */
  private async generateSimilarProblemsForMistake(
    mistake: StudentMistake,
    count: number,
    difficultyAdjustment: 'easier' | 'same' | 'harder',
  ): Promise<SimilarProblemRecommendation> {
    // 获取错题相关信息
    const questionContent = await this.getMistakeContent(mistake);
    const knowledgePoints = mistake.analysis?.knowledgePoints || [];
    const difficulty = mistake.analysis?.difficultyLevel || 3;

    // 调整难度
    let targetDifficulty = difficulty;
    if (difficultyAdjustment === 'easier') {
      targetDifficulty = Math.max(1, difficulty - 1);
    } else if (difficultyAdjustment === 'harder') {
      targetDifficulty = Math.min(5, difficulty + 1);
    }

    // 构建提示词
    const prompt = this.buildSimilarProblemPrompt(
      questionContent,
      knowledgePoints,
      targetDifficulty,
      count,
    );

    try {
      // 调用 LLM 生成相似题目
      const response = await this.llmService.generate('deepseek', {
        prompt,
        maxTokens: 3000,
      });

      // 解析生成的题目
      const similarProblems = this.parseGeneratedProblems(response.content);

      return {
        originalMistakeId: mistake._id.toString(),
        originalQuestionContent: questionContent,
        similarProblems,
      };
    } catch (error) {
      console.error('Failed to generate similar problems:', error);
      return {
        originalMistakeId: mistake._id.toString(),
        originalQuestionContent: questionContent,
        similarProblems: [],
      };
    }
  }

  /**
   * 获取错题内容
   */
  private async getMistakeContent(mistake: StudentMistake): Promise<string> {
    // 如果是系统导入的错题，尝试从题库获取原题
    if (mistake.questionId) {
      const question = await this.questionModel.findById(mistake.questionId);
      if (question) {
        return question.content;
      }
    }

    // 如果是拍照上传的错题，使用 OCR 文本
    if (mistake.sourceReference?.ocrText) {
      return mistake.sourceReference.ocrText;
    }

    // 如果关联了考试，尝试从考试中获取题目
    if (mistake.sourceReference?.examId) {
      const exam = await this.examModel.findById(
        mistake.sourceReference.examId,
      );
      if (exam && exam.questions) {
        // 尝试匹配知识点找到相关题目
        const kpIds = mistake.analysis?.knowledgePoints || [];
        const relatedQuestion = exam.questions.find((q) =>
          q.knowledgePoints?.some((kp) => kpIds.includes(kp.toString())),
        );
        if (relatedQuestion) {
          return relatedQuestion.content;
        }
      }
    }

    return '题目内容暂不可用';
  }

  /**
   * 构建生成相似题目的提示词
   */
  private buildSimilarProblemPrompt(
    originalContent: string,
    knowledgePoints: string[],
    difficulty: number,
    count: number,
  ): string {
    const kpText =
      knowledgePoints.length > 0
        ? knowledgePoints.join('、')
        : '（根据题目内容自动判断）';

    const difficultyText = ['入门', '基础', '中等', '较难', '挑战'][
      difficulty - 1
    ];

    return `你是一位专业的数学教师。请基于以下学生做错的题目，生成 ${count} 道相似但不同的练习题，帮助学生巩固知识点。

【原题内容】
${originalContent}

【考察知识点】
${kpText}

【目标难度】
${difficultyText} (${difficulty}/5)

【要求】
1. 生成 ${count} 道相似的练习题，数字和情境要有所变化
2. 每道题必须包含：题目内容、难度等级(1-5)、考察知识点、详细解答、解题提示
3. 题目应该针对学生的薄弱环节，帮助其掌握原题涉及的知识点
4. 解答步骤要详细，便于学生自学理解

【输出格式】
请按以下 JSON 格式输出：
{
  "problems": [
    {
      "content": "题目内容",
      "difficulty": 3,
      "knowledgePoints": ["知识点1", "知识点2"],
      "solution": "详细解答步骤",
      "hints": ["提示1", "提示2"]
    }
  ]
}`;
  }

  /**
   * 解析 LLM 生成的题目
   */
  private parseGeneratedProblems(content: string): any[] {
    try {
      // 尝试提取 JSON
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const data = JSON.parse(jsonMatch[0]);
        if (data.problems && Array.isArray(data.problems)) {
          return data.problems;
        }
      }
      return [];
    } catch (error) {
      console.error('Failed to parse generated problems:', error);
      return [];
    }
  }
}
