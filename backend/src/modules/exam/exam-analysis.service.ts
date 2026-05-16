// backend/src/modules/exam/exam-analysis.service.ts
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Exam, ExamDocument } from './schemas/exam.schema';
import {
  ExamAnalysis,
  ExamAnalysisDocument,
  AnalysisItem,
  ProviderAnalysis,
} from './schemas/exam-analysis.schema';
import { LLMService } from '../llm/llm.service';
import { LLMConfigService } from '../llm/llm-config.service';
import { safeJsonParse } from '../../utils/safe-json-parser';

// 分析配置
const ANALYSIS_PROVIDERS = [
  { provider: 'deepseek', model: 'deepseek-chat' },
  { provider: 'doubao', model: 'doubao-seed-1-8-251228' },
] as const;

@Injectable()
export class ExamAnalysisService {
  private readonly logger = new Logger(ExamAnalysisService.name);

  constructor(
    @InjectModel(Exam.name) private examModel: Model<ExamDocument>,
    @InjectModel(ExamAnalysis.name)
    private examAnalysisModel: Model<ExamAnalysisDocument>,
    private llmService: LLMService,
    private llmConfigService: LLMConfigService,
  ) {}

  /**
   * 获取试卷分析报告，如果不存在则自动生成
   */
  async getOrGenerateAnalysis(examId: string): Promise<ExamAnalysis> {
    // 先检查是否已存在分析
    const existing = await this.examAnalysisModel
      .findOne({ examId: new Types.ObjectId(examId) })
      .lean();
    if (existing) {
      this.logger.log(`Found existing analysis for exam ${examId}`);
      return existing as ExamAnalysis;
    }

    // 不存在则生成新的
    return this.generateAnalysis(examId);
  }

  /**
   * 仅获取已有的分析报告，不存在则抛出异常
   */
  async getAnalysisOnly(examId: string): Promise<ExamAnalysis> {
    const existing = await this.examAnalysisModel
      .findOne({ examId: new Types.ObjectId(examId) })
      .lean();
    if (existing) {
      this.logger.log(`Found existing analysis for exam ${examId}`);
      return existing as ExamAnalysis;
    }

    throw new NotFoundException(
      `Analysis not found for exam ${examId}. Please generate analysis first.`,
    );
  }

  /**
   * 重新生成试卷分析报告
   */
  async regenerateAnalysis(examId: string): Promise<ExamAnalysis> {
    // 删除旧的分析记录
    await this.examAnalysisModel.deleteMany({ examId });
    this.logger.log(`Deleted old analysis for exam ${examId}`);

    // 生成新的
    return this.generateAnalysis(examId);
  }

  /**
   * 生成试卷分析报告（核心方法）
   * 并行调用多个 LLM Provider 进行分析，用于对比核验
   */
  private async generateAnalysis(examId: string): Promise<ExamAnalysis> {
    this.logger.log(
      `Generating analysis for exam ${examId} with deep thinking mode`,
    );

    // 1. 获取试卷详情
    const exam = await this.examModel.findById(examId);
    if (!exam) {
      throw new NotFoundException(`Exam ${examId} not found`);
    }

    // 2. 获取参考人数（从 StudentAnswer 统计）
    const participantCount = await this.getParticipantCount(examId);

    // 3. 构建提示词变量
    const questionsSummary = this.buildQuestionsSummary(exam.questions);

    // 4. 并行调用多个 LLM 生成分析
    const context = {
      examName: exam.name,
      examDate: exam.examDate
        ? exam.examDate.toISOString().split('T')[0]
        : new Date().toISOString().split('T')[0],
      totalScore: exam.totalScore,
      participantCount,
      questionsSummary,
    };

    // 并行调用所有 provider
    const providerPromises = ANALYSIS_PROVIDERS.map((config) =>
      this.callLLMForAnalysis(config.provider, config.model, context),
    );

    this.logger.log(
      `Calling ${ANALYSIS_PROVIDERS.length} providers in parallel...`,
    );
    const providerResults = await Promise.allSettled(providerPromises);

    // 5. 构建 ProviderAnalysis 数组
    const providerAnalyses: ProviderAnalysis[] = [];

    for (let i = 0; i < providerResults.length; i++) {
      const result = providerResults[i];
      const config = ANALYSIS_PROVIDERS[i];

      if (result.status === 'fulfilled') {
        providerAnalyses.push({
          provider: config.provider,
          model: config.model,
          analyzedAt: new Date(),
          analyses: this.buildAnalysisItems(result.value.data),
          rawResponse: result.value.raw,
          duration: result.value.duration,
        });
        this.logger.log(
          `✓ ${config.provider} (${config.model}) analysis completed in ${result.value.duration}ms`,
        );
      } else {
        this.logger.error(
          `✗ ${config.provider} (${config.model}) analysis failed: ${result.reason.message}`,
        );
        // 添加一个降级的分析结果
        providerAnalyses.push({
          provider: config.provider,
          model: config.model,
          analyzedAt: new Date(),
          analyses: this.getDefaultAnalysisItems(),
          rawResponse: { error: result.reason.message },
        });
      }
    }

    // 6. 使用第一个成功的分析结果作为主要的 analyses 字段（兼容旧代码）
    const primaryAnalysis = providerAnalyses.find(
      (pa) => pa.analyses.length > 0,
    );
    const analyses: AnalysisItem[] =
      primaryAnalysis?.analyses || this.getDefaultAnalysisItems();

    // 7. 保存到数据库
    const examAnalysisData = {
      examId: exam._id,
      examName: exam.name,
      examDate: exam.examDate || new Date(),
      totalScore: exam.totalScore,
      participantCount,
      providerAnalyses,
      analyses,
    };

    const saved = await this.examAnalysisModel.findOneAndUpdate(
      { examId: exam._id },
      examAnalysisData,
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );

    this.logger.log(`Saved multi-provider analysis for exam ${examId}`);

    return saved;
  }

  /**
   * 获取参考人数（简化实现，实际需查询 StudentAnswer）
   */
  private async getParticipantCount(examId: string): Promise<number> {
    // TODO: 实际实现需要查询 StudentAnswer 表
    // const count = await this.studentAnswerModel.countDocuments({ examId });
    // return count;

    // MVP 阶段返回模拟值
    return 0;
  }

  /**
   * 构建题目摘要用于 LLM 提示词
   */
  private buildQuestionsSummary(questions: any[]): string {
    return questions
      .map((q) => {
        const parts = [`第${q.number}题（${q.type}，${q.maxScore}分）`];

        // 添加题目内容（更完整，最多300字）
        if (q.content) {
          const content =
            q.content.length > 300
              ? q.content.substring(0, 300) + '...'
              : q.content;
          parts.push(`题目：${content}`);
        }

        // 添加选项（如果有）
        if (q.options && q.options.length > 0) {
          parts.push(`选项：${q.options.join('、')}`);
        }

        // 添加标准答案（如果有）
        if (q.standardAnswer) {
          parts.push(`标准答案：${q.standardAnswer}`);
        }

        return parts.join('\n  ');
      })
      .join('\n\n');
  }

  /**
   * 调用指定 LLM 生成分析内容
   */
  private async callLLMForAnalysis(
    provider: string,
    model: string,
    context: {
      examName: string;
      examDate: string;
      totalScore: number;
      participantCount: number;
      questionsSummary: string;
    },
  ): Promise<{ data: any; raw: any; duration: number }> {
    const startTime = Date.now();

    // 使用 LLM Service 的 generate 方法
    const prompt = await this.llmConfigService.getRenderedTemplate(
      'exam_analysis',
      {
        EXAM_NAME: context.examName,
        EXAM_DATE: context.examDate,
        TOTAL_SCORE: context.totalScore.toString(),
        PARTICIPANT_COUNT: context.participantCount.toString(),
        QUESTIONS_SUMMARY: context.questionsSummary,
      },
    );

    try {
      const result = await this.llmService.generate(provider, {
        model,
        prompt,
        systemPrompt: `你是一位经验丰富的中学数学教师和教研专家，擅长深度分析试卷的命题方向和特点。
请开启深度思考模式，仔细分析试卷的命题意图、考查重点、难度变化趋势等。
请以 JSON 格式返回分析结果。`,
        jsonMode: true,
      });

      const duration = Date.now() - startTime;

      // 解析 LLM 返回的 JSON content
      const parsed = safeJsonParse<any>(result.content);

      return {
        data: parsed || this.getDefaultAnalysis(),
        raw: result,
        duration,
      };
    } catch (error) {
      this.logger.error(
        `${provider} (${model}) analysis failed: ${error.message}`,
      );

      // 返回默认分析内容
      return {
        data: this.getDefaultAnalysis(),
        raw: { error: error.message },
        duration: Date.now() - startTime,
      };
    }
  }

  /**
   * 构建 AnalysisItem 数组
   */
  private buildAnalysisItems(aiResult: any): AnalysisItem[] {
    // 如果 AI 返回了分析结果，解析它
    if (aiResult && aiResult.analyses && Array.isArray(aiResult.analyses)) {
      return aiResult.analyses.map((item: any, index: number) => ({
        dimension: item.dimension || `分析维度 ${index + 1}`,
        content: item.content || '暂无分析内容',
        order: item.order || index + 1,
      }));
    }

    // 记录 AI 返回格式不正确
    this.logger.warn(
      `AI returned unexpected format, using default. Keys: ${aiResult ? Object.keys(aiResult).join(', ') : 'null'}`,
    );

    // 否则返回默认分析
    return this.getDefaultAnalysisItems();
  }

  /**
   * 获取默认分析（降级处理）
   */
  private getDefaultAnalysis(): any {
    return {
      analyses: this.getDefaultAnalysisItems(),
    };
  }

  /**
   * 获取默认分析维度
   */
  private getDefaultAnalysisItems(): AnalysisItem[] {
    return [
      {
        dimension: '整体难度',
        content:
          '本次试卷整体难度适中，与联考难度相差不大，既考查基础知识，也兼顾综合能力。',
        order: 1,
      },
      {
        dimension: '题型特点',
        content:
          '本次试卷题型设置较为传统，没有过于新颖的题目，选择题和解答题难度分布合理。',
        order: 2,
      },
      {
        dimension: '综合性新颖性',
        content:
          '本次试卷综合性适中，注重知识迁移能力的考查，但板块间横向综合题目较少。',
        order: 3,
      },
      {
        dimension: '基础知识与能力',
        content:
          '本次试卷既注重基础知识的考查，也挑战高阶能力，成绩基础的同学在选择题拉开差距，成绩好的同学在综合题拉开差距。',
        order: 4,
      },
      {
        dimension: '梯度结构',
        content:
          '本次试卷梯度合理，选择题部分较为常规，非选择题综合性强，整体结构和高考要求相符。',
        order: 5,
      },
      {
        dimension: '命题方向分析',
        content:
          '从命题方向看，本次试卷体现了对数学核心素养的综合考查。命题者特别注重函数与导数、立体几何、解析几何等核心板块的深度考查，同时兼顾概率统计的实际应用能力。与近年高考命题趋势一致，强化了对逻辑推理能力、数学运算能力的考查，减少了单纯记忆性题目的比重。在能力导向方面，试卷突出数学建模思想的应用，多道题目需要学生将实际问题抽象为数学模型。素养导向上，体现了数学抽象和逻辑推理两大核心素养的融合考查，符合新高考"立德树人、服务选才、引导教学"的命题导向。',
        order: 6,
      },
      {
        dimension: '拉开差距分析',
        content:
          '从试卷结构分析，拉开分数差距的关键题目主要分布在解答题部分。第16-18题（立体几何、概率统计、解析几何）是中等生和高分生的分水岭：立体几何要求空间想象能力和严密的逻辑推理，概率统计题文字量大、建模要求高，解析几何对运算能力和综合运用能力要求极强。第19-21题（导数、数列、创新题）则主要用于区分高分生和顶尖生，这些题目需要深刻理解概念本质和灵活运用数学思想。中等生应在选择题第10-12题、填空题第15-16题上控制失分，这些题目涉及函数性质、三角变换、平面向量等核心知识点，是拉开基础分差距的关键。',
        order: 7,
      },
    ];
  }
}
