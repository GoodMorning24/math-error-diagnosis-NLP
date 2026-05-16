import { Injectable } from '@nestjs/common';
import { LLMService } from '../../llm/llm.service';
import { BaseWorkflowNode } from './base-workflow-node';
import { MathRecommendationState, NodeConfig, ProblemAnalysis } from '../types';

/**
 * Node for deep problem analysis (Step 1)
 * Analyzes problems across 6 dimensions: structure, type, method, knowledge, difficulty, traps
 */
@Injectable()
export class AnalyzeNode extends BaseWorkflowNode {
  constructor(private llmService: LLMService) {
    super();
  }

  async execute(
    state: MathRecommendationState,
    config?: NodeConfig,
  ): Promise<Partial<MathRecommendationState>> {
    const stepId = 'analyze-problem';
    const startTime = new Date().toISOString();

    try {
      this.validateInput(state);

      if (!state.originalProblem) {
        throw new Error('Original problem is required for analysis');
      }

      this.logger.log(`Starting problem analysis for ${state.problemId}`);

      // Prepare LLM request for problem analysis
      const analysisRequest = {
        templateId: 'math_rec_analyze_problem',
        variables: {
          problemContent: state.originalProblem.content,
          problemType: state.originalProblem.type,
          maxScore: state.originalProblem.maxScore,
          knowledgePoints: state.originalProblem.knowledgePoints || [],
          imageUrl: state.originalProblem.imageUrl,
        },
        model: config?.model,
        jsonMode: true,
      };

      // Execute analysis with LLM
      const analysisResponse = await this.llmService.execute(analysisRequest);

      // Parse and validate analysis result
      const analysis = this.parseAnalysisResult(
        analysisResponse,
        state.problemId,
      );

      // Calculate quality score
      const qualityScore = this.calculateQualityScore(analysis);
      analysis.qualityScore = qualityScore;

      // Note: humanReviewRequired is determined by QualityAssessmentNode, not here
      // This allows centralized control over when human review is needed

      const executionMetrics = this.updateMetrics(state, stepId, startTime);

      this.logExecution(
        stepId,
        executionMetrics.executionMetrics!.stepDurations![stepId],
        true,
        {
          qualityScore,
        },
      );

      return {
        problemAnalysis: analysis,
        currentStep: stepId,
        ...executionMetrics,
      };
    } catch (error) {
      const workflowError = this.handleError(error as Error, stepId, {
        problemId: state.problemId,
        originalProblem: state.originalProblem,
      });

      const executionMetrics = this.updateMetrics(state, stepId, startTime);
      this.logExecution(
        stepId,
        executionMetrics.executionMetrics!.stepDurations![stepId],
        false,
      );

      return {
        lastError: workflowError,
        errorHistory: [...state.errorHistory, workflowError],
        ...executionMetrics,
      };
    }
  }

  /**
   * Parse LLM response into structured analysis result
   * Handles both the expected English format and the actual Chinese template format
   */
  private parseAnalysisResult(
    response: any,
    problemId: string,
  ): ProblemAnalysis {
    try {
      const parsed =
        typeof response === 'string' ? JSON.parse(response) : response;

      // Debug: Log raw response to understand format
      this.logger.debug(
        `Raw LLM response (first 500 chars): ${typeof response === 'string' ? response.substring(0, 500) : 'not a string'}`,
      );
      this.logger.debug(`Parsed keys: ${Object.keys(parsed).join(', ')}`);

      // Check if response is in Chinese format (from math_rec_analyze_problem template)
      if (
        parsed['知识点维度'] ||
        parsed['方法维度'] ||
        parsed['结构维度'] ||
        parsed['难度维度'] ||
        parsed['陷阱维度']
      ) {
        this.logger.debug('Detected Chinese format, using Chinese parser');
        return this.parseChineseFormatAnalysis(parsed, problemId);
      }

      // Otherwise use English format (expected structure)
      this.logger.debug('Detected English format, using standard parser');
      return {
        problemId,
        originalContent: parsed.originalContent || '',
        dimensions: {
          structure: {
            category: parsed.dimensions?.structure?.category || 'unknown',
            skeleton: parsed.dimensions?.structure?.skeleton || '',
            complexity: parsed.dimensions?.structure?.complexity || 1,
          },
          problemType: {
            mainType: parsed.dimensions?.problemType?.mainType || 'unknown',
            subType: parsed.dimensions?.problemType?.subType || '',
            format: parsed.dimensions?.problemType?.format || 'standard',
          },
          method: {
            primaryMethods: parsed.dimensions?.method?.primaryMethods || [],
            requiredSkills: parsed.dimensions?.method?.requiredSkills || [],
            approach: parsed.dimensions?.method?.approach || '',
          },
          knowledge: {
            primaryPoints: parsed.dimensions?.knowledge?.primaryPoints || [],
            secondaryPoints:
              parsed.dimensions?.knowledge?.secondaryPoints || [],
            crossDisciplinary:
              parsed.dimensions?.knowledge?.crossDisciplinary || [],
          },
          difficulty: {
            overallLevel: parsed.dimensions?.difficulty?.overallLevel || 3,
            conceptualDifficulty:
              parsed.dimensions?.difficulty?.conceptualDifficulty || 3,
            computationalDifficulty:
              parsed.dimensions?.difficulty?.computationalDifficulty || 3,
            reasoning: parsed.dimensions?.difficulty?.reasoning || '',
          },
          traps: {
            commonMistakes: parsed.dimensions?.traps?.commonMistakes || [],
            conceptualTraps: parsed.dimensions?.traps?.conceptualTraps || [],
            calculationPitfalls:
              parsed.dimensions?.traps?.calculationPitfalls || [],
            avoidanceStrategies:
              parsed.dimensions?.traps?.avoidanceStrategies || [],
          },
        },
        analysisTimestamp: new Date().toISOString(),
        qualityScore: 0, // Will be calculated separately
      };
    } catch (error) {
      throw new Error(`Failed to parse analysis result: ${error.message}`);
    }
  }

  /**
   * Parse Chinese format analysis result (from math_rec_analyze_problem template)
   * Maps Chinese keys to the expected English structure
   */
  private parseChineseFormatAnalysis(
    parsed: any,
    problemId: string,
  ): ProblemAnalysis {
    const knowledgeDim = parsed['知识点维度'] || {};
    const methodDim = parsed['方法维度'] || {};
    const structureDim = parsed['结构维度'] || {};
    const difficultyDim = parsed['难度维度'] || {};
    const trapsDim = parsed['陷阱维度'] || {};

    return {
      problemId,
      originalContent: parsed['原始题目'] || '',
      dimensions: {
        structure: {
          category:
            structureDim['题型类别'] || structureDim['条件结构']
              ? 'standard'
              : 'unknown',
          skeleton: structureDim['条件结构'] || '',
          complexity: this.inferComplexity(structureDim, difficultyDim),
        },
        problemType: {
          mainType: structureDim['题型类别'] || 'unknown',
          subType: structureDim['题型子类'] || '',
          format: structureDim['题目格式'] || 'standard',
        },
        method: {
          primaryMethods: methodDim['解题主线'] ? [methodDim['解题主线']] : [],
          requiredSkills: methodDim['核心技巧'] || [],
          approach: methodDim['数学思想']?.join(', ') || '',
        },
        knowledge: {
          primaryPoints:
            knowledgeDim['知识点权重'] || knowledgeDim['核心概念'] || [],
          secondaryPoints: knowledgeDim['知识点组合']
            ? [knowledgeDim['知识点组合']]
            : [],
          crossDisciplinary: knowledgeDim['定理公式'] || [],
        },
        difficulty: {
          overallLevel: this.mapDifficultyToLevel(
            difficultyDim['整体难度'] || difficultyDim['计算难度'] || 3,
          ),
          conceptualDifficulty: this.mapDifficultyToLevel(
            difficultyDim['概念难度'] || 3,
          ),
          computationalDifficulty: this.mapDifficultyToLevel(
            difficultyDim['计算难度'] || 3,
          ),
          reasoning: difficultyDim['推理要求'] || '',
        },
        traps: {
          commonMistakes: trapsDim['常见错误'] || [],
          conceptualTraps: trapsDim['概念陷阱'] || [],
          calculationPitfalls: trapsDim['计算陷阱'] || [],
          avoidanceStrategies: trapsDim['规避策略'] || [],
        },
      },
      analysisTimestamp: new Date().toISOString(),
      qualityScore: 0, // Will be calculated separately
    };
  }

  /**
   * Infer complexity from structure and difficulty dimensions
   */
  private inferComplexity(structureDim: any, difficultyDim: any): number {
    const stepCount = structureDim['条件结构']?.split('→').length || 1;
    const difficulty = difficultyDim['整体难度'] || 3;

    // Map to 1-5 scale
    if (stepCount >= 5 || difficulty >= 5) return 5;
    if (stepCount >= 4 || difficulty >= 4) return 4;
    if (stepCount >= 3 || difficulty >= 3) return 3;
    if (stepCount >= 2 || difficulty >= 2) return 2;
    return 1;
  }

  /**
   * Map Chinese difficulty description to 1-5 level
   */
  private mapDifficultyToLevel(difficulty: any): number {
    if (typeof difficulty === 'number')
      return Math.max(1, Math.min(5, difficulty));
    const descMap: Record<string, number> = {
      非常容易: 1,
      容易: 2,
      中等: 3,
      较难: 4,
      很难: 5,
      基础: 1,
      简单: 2,
      中等偏易: 2,
      中等偏难: 4,
      困难: 5,
    };
    return descMap[difficulty] || 3;
  }

  /**
   * Calculate quality score based on analysis completeness and consistency
   */
  private calculateQualityScore(analysis: ProblemAnalysis): number {
    let score = 0;
    let maxScore = 0;

    // Check structure dimension completeness (20 points)
    maxScore += 20;
    if (analysis.dimensions.structure.category !== 'unknown') score += 5;
    if (analysis.dimensions.structure.skeleton.length > 10) score += 5;
    if (
      analysis.dimensions.structure.complexity >= 1 &&
      analysis.dimensions.structure.complexity <= 5
    )
      score += 10;

    // Check problem type dimension (15 points)
    maxScore += 15;
    if (analysis.dimensions.problemType.mainType !== 'unknown') score += 10;
    if (analysis.dimensions.problemType.subType.length > 0) score += 5;

    // Check method dimension (20 points)
    maxScore += 20;
    if (analysis.dimensions.method.primaryMethods.length > 0) score += 10;
    if (analysis.dimensions.method.requiredSkills.length > 0) score += 5;
    if (analysis.dimensions.method.approach.length > 10) score += 5;

    // Check knowledge dimension (20 points)
    maxScore += 20;
    if (analysis.dimensions.knowledge.primaryPoints.length > 0) score += 10;
    if (analysis.dimensions.knowledge.secondaryPoints.length > 0) score += 5;
    if (analysis.dimensions.knowledge.crossDisciplinary.length > 0) score += 5;

    // Check difficulty dimension (15 points)
    maxScore += 15;
    if (
      analysis.dimensions.difficulty.overallLevel >= 1 &&
      analysis.dimensions.difficulty.overallLevel <= 5
    )
      score += 5;
    if (analysis.dimensions.difficulty.reasoning.length > 10) score += 10;

    // Check traps dimension (10 points)
    maxScore += 10;
    if (analysis.dimensions.traps.commonMistakes.length > 0) score += 5;
    if (analysis.dimensions.traps.avoidanceStrategies.length > 0) score += 5;

    return maxScore > 0 ? score / maxScore : 0;
  }
}
