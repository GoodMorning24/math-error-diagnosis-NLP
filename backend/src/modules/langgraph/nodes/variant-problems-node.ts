import { Injectable } from '@nestjs/common';
import { LLMService } from '../../llm/llm.service';
import { BaseWorkflowNode } from './base-workflow-node';
import {
  MathRecommendationState,
  NodeConfig,
  VariantProblemsResult,
  RecommendedProblem,
} from '../types';

/**
 * Node for generating variant problems (Step 4)
 * Creates different types of problems: single choice, multiple choice, fill blank, open ended
 */
@Injectable()
export class VariantProblemsNode extends BaseWorkflowNode {
  constructor(private llmService: LLMService) {
    super();
  }

  async execute(
    state: MathRecommendationState,
    config?: NodeConfig,
  ): Promise<Partial<MathRecommendationState>> {
    const stepId = 'generate-variants';
    const startTime = new Date().toISOString();

    try {
      this.validateInput(state);

      if (!state.problemAnalysis || !state.filterConstraints) {
        throw new Error(
          'Analysis and constraints are required for variant generation',
        );
      }

      this.logger.log(`Generating variant problems for ${state.problemId}`);

      // Generate different types of variants
      const variants: RecommendedProblem[] = [];

      const variantTypes = [
        'single_choice',
        'multiple_choice',
        'fill_blank',
        'open_ended',
      ] as const;
      const typeCounts: Record<string, number> = {};

      for (const variantType of variantTypes) {
        try {
          const typeVariants = await this.generateVariantsByType(
            state,
            variantType,
            config,
          );
          variants.push(...typeVariants);
          typeCounts[variantType] = typeVariants.length;
        } catch (error) {
          this.logger.warn(
            `Failed to generate ${variantType} variants: ${error.message}`,
          );
          typeCounts[variantType] = 0;
        }
      }

      // Create variant problems result
      const variantProblems: VariantProblemsResult = {
        problemId: state.problemId,
        variants,
        generationMetadata: {
          timestamp: new Date().toISOString(),
          variantTypes: typeCounts,
          innovationScore: this.calculateInnovationScore(variants),
        },
      };

      const executionMetrics = this.updateMetrics(state, stepId, startTime);

      this.logExecution(
        stepId,
        executionMetrics.executionMetrics!.stepDurations![stepId],
        true,
        {
          totalVariants: variants.length,
          variantTypes: typeCounts,
          innovationScore: variantProblems.generationMetadata.innovationScore,
        },
      );

      return {
        variantProblems,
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
   * Generate variants for a specific problem type
   */
  private async generateVariantsByType(
    state: MathRecommendationState,
    variantType:
      | 'single_choice'
      | 'multiple_choice'
      | 'fill_blank'
      | 'open_ended',
    config?: NodeConfig,
  ): Promise<RecommendedProblem[]> {
    // Map variant types to available templates
    const variantTypeToTemplate: Record<string, string> = {
      single_choice: 'math_rec_types', // Use types template
      multiple_choice: 'math_rec_types', // Use types template
      fill_blank: 'math_rec_types', // Use types template
      open_ended: 'math_rec_types', // Use types template
    };

    const generateRequest = {
      templateId: variantTypeToTemplate[variantType] || 'math_rec_types',
      variables: {
        originalProblem: state.originalProblem,
        analysis: state.problemAnalysis,
        constraints: state.filterConstraints,
        variantType,
        count: 2, // Generate 2 variants per type
      },
      model: config?.model,
      jsonMode: true,
    };

    const response = await this.llmService.execute(generateRequest);

    return this.parseVariantsResponse(response, variantType);
  }

  /**
   * Parse LLM response into variant problems
   */
  private parseVariantsResponse(
    response: any,
    variantType:
      | 'single_choice'
      | 'multiple_choice'
      | 'fill_blank'
      | 'open_ended',
  ): RecommendedProblem[] {
    try {
      const parsed =
        typeof response === 'string' ? JSON.parse(response) : response;
      const variants = parsed.variants || parsed.problems || [];

      return variants.map((variant: any, index: number) => ({
        id: `variant-${variantType}-${Date.now()}-${index}`,
        number: index + 1,
        type: this.mapVariantTypeToQuestionType(variantType),
        content: variant.content || variant.generatedContent || '',
        maxScore: variant.maxScore || 10,
        standardAnswer: variant.standardAnswer || variant.answer,
        standardLatex: variant.standardLatex,
        scoringCriteria: variant.scoringCriteria,
        imageUrl: variant.imageUrl,
        recognitionStatus: 'normal' as const,
        knowledgePoints: variant.knowledgePoints || [],
        difficulty: variant.difficulty || 3,

        // LangGraph specific fields
        generatedContent: variant.content || variant.generatedContent || '',
        difficultyLevel: this.inferDifficultyLevel(variant.difficulty || 3),
        variationType: 'variation' as const,
        specificType: variantType,
        relationToOriginal: {
          similarity: variant.similarity || 0.6, // Variants are less similar than similar problems
          sharedConcepts: variant.sharedConcepts || [],
          differences: variant.differences || [
            `Different format: ${variantType}`,
          ],
        },
        rationale: variant.rationale || `Transformed to ${variantType} format`,
        estimatedSolveTime:
          variant.estimatedSolveTime ||
          this.estimateSolveTimeByType(variantType),
        learningOutcomes: variant.learningOutcomes || [],
        solutionHints: variant.solutionHints || variant.hints || [],
      }));
    } catch (error) {
      throw new Error(
        `Failed to parse ${variantType} variants response: ${error.message}`,
      );
    }
  }

  /**
   * Map variant type to Question type enum
   */
  private mapVariantTypeToQuestionType(variantType: string): string {
    const mapping: Record<string, string> = {
      single_choice: 'choice',
      multiple_choice: 'multiple_choice',
      fill_blank: 'fill',
      open_ended: 'essay',
    };
    return mapping[variantType] || 'calculation';
  }

  /**
   * Infer difficulty level from numeric difficulty
   */
  private inferDifficultyLevel(
    difficulty: number,
  ): 'basic' | 'advanced' | 'challenging' {
    if (difficulty <= 2) return 'basic';
    if (difficulty <= 3) return 'advanced';
    return 'challenging';
  }

  /**
   * Estimate solve time based on problem type
   */
  private estimateSolveTimeByType(variantType: string): number {
    const baseTimes: Record<string, number> = {
      single_choice: 5,
      multiple_choice: 8,
      fill_blank: 10,
      open_ended: 20,
    };
    return baseTimes[variantType] || 15;
  }

  /**
   * Calculate innovation score based on variety and creativity of variants
   */
  private calculateInnovationScore(variants: RecommendedProblem[]): number {
    if (variants.length === 0) return 0;

    // Factor 1: Type diversity (more types = higher score)
    const uniqueTypes = new Set(variants.map((v) => v.specificType)).size;
    const maxTypes = 4; // We have 4 variant types
    const typeScore = uniqueTypes / maxTypes;

    // Factor 2: Content creativity (based on rationale diversity)
    const uniqueRationales = new Set(variants.map((v) => v.rationale)).size;
    const creativityScore = Math.min(1, uniqueRationales / variants.length);

    // Factor 3: Difficulty range (variants should explore different difficulties)
    const difficulties = variants.map((v) => v.difficulty || 3);
    const difficultyRange =
      Math.max(...difficulties) - Math.min(...difficulties);
    const diversityScore = Math.min(1, difficultyRange / 4); // Max range is 4 (5-1)

    // Weighted average
    return typeScore * 0.4 + creativityScore * 0.4 + diversityScore * 0.2;
  }
}
