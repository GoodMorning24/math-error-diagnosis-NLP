import { Injectable } from '@nestjs/common';
import { LLMService } from '../../llm/llm.service';
import { BaseWorkflowNode } from './base-workflow-node';
import {
  MathRecommendationState,
  NodeConfig,
  SimilarProblemsResult,
  RecommendedProblem,
} from '../types';

/**
 * Node for generating similar problems (Step 3)
 * Creates basic, advanced, and challenging variants of the original problem
 */
@Injectable()
export class SimilarProblemsNode extends BaseWorkflowNode {
  constructor(private llmService: LLMService) {
    super();
  }

  async execute(
    state: MathRecommendationState,
    config?: NodeConfig,
  ): Promise<Partial<MathRecommendationState>> {
    const stepId = 'generate-similar';
    const startTime = new Date().toISOString();

    try {
      this.validateInput(state);

      if (!state.problemAnalysis || !state.filterConstraints) {
        throw new Error(
          'Analysis and constraints are required for similar problem generation',
        );
      }

      this.logger.log(`Generating similar problems for ${state.problemId}`);

      // Generate problems for each difficulty level
      const basicProblems = await this.generateProblemsByLevel(
        state,
        'basic',
        config,
      );

      const advancedProblems = await this.generateProblemsByLevel(
        state,
        'advanced',
        config,
      );

      const challengingProblems = await this.generateProblemsByLevel(
        state,
        'challenging',
        config,
      );

      // Create similar problems result
      const similarProblems: SimilarProblemsResult = {
        problemId: state.problemId,
        recommendations: {
          basic: basicProblems,
          advanced: advancedProblems,
          challenging: challengingProblems,
        },
        generationMetadata: {
          timestamp: new Date().toISOString(),
          totalGenerated:
            basicProblems.length +
            advancedProblems.length +
            challengingProblems.length,
          qualityMetrics: this.calculateQualityMetrics(
            basicProblems,
            advancedProblems,
            challengingProblems,
          ),
        },
      };

      const executionMetrics = this.updateMetrics(state, stepId, startTime);

      this.logExecution(
        stepId,
        executionMetrics.executionMetrics!.stepDurations![stepId],
        true,
        {
          totalProblems: similarProblems.generationMetadata.totalGenerated,
          qualityMetrics: similarProblems.generationMetadata.qualityMetrics,
        },
      );

      return {
        similarProblems,
        currentStep: stepId,
        ...executionMetrics,
      };
    } catch (error) {
      const workflowError = this.handleError(error as Error, stepId, {
        problemId: state.problemId,
        hasAnalysis: !!state.problemAnalysis,
        hasConstraints: !!state.filterConstraints,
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
   * Generate problems for a specific difficulty level
   */
  private async generateProblemsByLevel(
    state: MathRecommendationState,
    level: 'basic' | 'advanced' | 'challenging',
    config?: NodeConfig,
  ): Promise<RecommendedProblem[]> {
    const difficultyAdjustment = {
      basic: -1,
      advanced: 0,
      challenging: 1,
    };

    const targetDifficulty = Math.max(
      1,
      Math.min(
        5,
        state.problemAnalysis!.dimensions.difficulty.overallLevel +
          difficultyAdjustment[level],
      ),
    );

    // Map difficulty levels to template types
    const levelToTemplate: Record<string, string> = {
      basic: 'math_rec_difficulty', // Lower difficulty
      advanced: 'math_rec_types', // Standard difficulty
      challenging: 'math_rec_difficulty', // Higher difficulty
    };

    const generateRequest = {
      templateId: levelToTemplate[level] || 'math_rec_types',
      variables: {
        originalProblem: state.originalProblem,
        analysis: state.problemAnalysis,
        constraints: state.filterConstraints,
        targetDifficulty,
        level,
        count: 3, // Generate 3 problems per level
      },
      model: config?.model,
      jsonMode: true,
    };

    const response = await this.llmService.execute(generateRequest);

    return this.parseProblemsResponse(response, level);
  }

  /**
   * Parse LLM response into recommended problems
   */
  private parseProblemsResponse(
    response: any,
    level: 'basic' | 'advanced' | 'challenging',
  ): RecommendedProblem[] {
    try {
      const parsed =
        typeof response === 'string' ? JSON.parse(response) : response;
      const problems = parsed.problems || parsed.recommendations || [];

      return problems.map((problem: any, index: number) => ({
        id: `${level}-${Date.now()}-${index}`,
        number: index + 1,
        type: problem.type || 'calculation',
        content: problem.content || problem.generatedContent || '',
        maxScore: problem.maxScore || 10,
        standardAnswer: problem.standardAnswer || problem.answer,
        standardLatex: problem.standardLatex,
        scoringCriteria: problem.scoringCriteria,
        imageUrl: problem.imageUrl,
        recognitionStatus: 'normal' as const,
        knowledgePoints: problem.knowledgePoints || [],
        difficulty: problem.difficulty || 3,

        // LangGraph specific fields
        generatedContent: problem.content || problem.generatedContent || '',
        difficultyLevel: level,
        variationType: 'similar' as const,
        relationToOriginal: {
          similarity: problem.similarity || 0.8,
          sharedConcepts: problem.sharedConcepts || [],
          differences: problem.differences || [],
        },
        rationale: problem.rationale || '',
        estimatedSolveTime: problem.estimatedSolveTime || 15,
        learningOutcomes: problem.learningOutcomes || [],
        solutionHints: problem.solutionHints || problem.hints || [],
      }));
    } catch (error) {
      throw new Error(
        `Failed to parse ${level} problems response: ${error.message}`,
      );
    }
  }

  /**
   * Calculate quality metrics for generated problems
   */
  private calculateQualityMetrics(
    basicProblems: RecommendedProblem[],
    advancedProblems: RecommendedProblem[],
    challengingProblems: RecommendedProblem[],
  ) {
    const allProblems = [
      ...basicProblems,
      ...advancedProblems,
      ...challengingProblems,
    ];

    if (allProblems.length === 0) {
      return {
        averageSimilarity: 0,
        diversityScore: 0,
        difficultyProgression: false,
      };
    }

    // Calculate average similarity
    const averageSimilarity =
      allProblems.reduce(
        (sum, problem) => sum + problem.relationToOriginal.similarity,
        0,
      ) / allProblems.length;

    // Calculate diversity score based on different approaches
    const uniqueApproaches = new Set(allProblems.map((p) => p.rationale)).size;
    const diversityScore = uniqueApproaches / allProblems.length;

    // Check difficulty progression
    const basicAvg =
      basicProblems.reduce((sum, p) => sum + (p.difficulty || 3), 0) /
      (basicProblems.length || 1);
    const advancedAvg =
      advancedProblems.reduce((sum, p) => sum + (p.difficulty || 3), 0) /
      (advancedProblems.length || 1);
    const challengingAvg =
      challengingProblems.reduce((sum, p) => sum + (p.difficulty || 3), 0) /
      (challengingProblems.length || 1);

    const difficultyProgression =
      basicAvg < advancedAvg && advancedAvg < challengingAvg;

    return {
      averageSimilarity,
      diversityScore,
      difficultyProgression,
    };
  }
}
