import { Injectable } from '@nestjs/common';
import { LLMService } from '../../llm/llm.service';
import { BaseWorkflowNode } from './base-workflow-node';
import {
  MathRecommendationState,
  NodeConfig,
  FilterConstraints,
} from '../types';

/**
 * Node for generating recommendation constraints (Step 2)
 * Creates filtering rules based on analysis results
 */
@Injectable()
export class FilterConstraintsNode extends BaseWorkflowNode {
  constructor(private llmService: LLMService) {
    super();
  }

  async execute(
    state: MathRecommendationState,
    config?: NodeConfig,
  ): Promise<Partial<MathRecommendationState>> {
    const stepId = 'filter-constraints';
    const startTime = new Date().toISOString();

    try {
      this.validateInput(state);

      if (!state.problemAnalysis) {
        throw new Error('Problem analysis is required for filter generation');
      }

      this.logger.log(`Generating constraints for ${state.problemId}`);

      // Prepare LLM request for constraint generation
      // Note: Using math_rec_determine_logic template which handles logic/constraints analysis
      const constraintsRequest = {
        templateId: 'math_rec_determine_logic',
        variables: {
          analysis: state.problemAnalysis,
          problemId: state.problemId,
          originalDifficulty:
            state.problemAnalysis.dimensions.difficulty.overallLevel,
          knowledgePoints:
            state.problemAnalysis.dimensions.knowledge.primaryPoints,
          problemType: state.problemAnalysis.dimensions.problemType.mainType,
        },
        model: config?.model,
        jsonMode: true,
      };

      // Execute constraint generation with LLM
      const constraintsResponse =
        await this.llmService.execute(constraintsRequest);

      // Parse and validate constraints result
      const constraints = this.parseConstraintsResult(
        constraintsResponse,
        state.problemId,
      );

      const executionMetrics = this.updateMetrics(state, stepId, startTime);

      this.logExecution(
        stepId,
        executionMetrics.executionMetrics!.stepDurations![stepId],
        true,
        {
          hardConstraintsCount: Object.keys(constraints.constraints.hard)
            .length,
          softConstraintsCount: Object.keys(constraints.constraints.soft)
            .length,
        },
      );

      return {
        filterConstraints: constraints,
        currentStep: stepId,
        ...executionMetrics,
      };
    } catch (error) {
      const workflowError = this.handleError(error as Error, stepId, {
        problemId: state.problemId,
        hasAnalysis: !!state.problemAnalysis,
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
   * Parse LLM response into structured constraints result
   */
  private parseConstraintsResult(
    response: any,
    problemId: string,
  ): FilterConstraints {
    try {
      const parsed =
        typeof response === 'string' ? JSON.parse(response) : response;

      return {
        problemId,
        constraints: {
          hard: {
            knowledgePoints: parsed.constraints?.hard?.knowledgePoints || [],
            difficultyRange: parsed.constraints?.hard?.difficultyRange || [
              1, 5,
            ],
            excludeTypes: parsed.constraints?.hard?.excludeTypes || [],
            requiredMethods: parsed.constraints?.hard?.requiredMethods || [],
          },
          soft: {
            preferredFormats: parsed.constraints?.soft?.preferredFormats || [],
            scoringPreferences:
              parsed.constraints?.soft?.scoringPreferences || {},
            contextSimilarity:
              parsed.constraints?.soft?.contextSimilarity || 0.7,
          },
          desired: {
            variationTypes: parsed.constraints?.desired?.variationTypes || [],
            difficultyProgression:
              parsed.constraints?.desired?.difficultyProgression || 'gradual',
            educationalGoals:
              parsed.constraints?.desired?.educationalGoals || [],
          },
        },
        generationTimestamp: new Date().toISOString(),
      };
    } catch (error) {
      throw new Error(`Failed to parse constraints result: ${error.message}`);
    }
  }
}
