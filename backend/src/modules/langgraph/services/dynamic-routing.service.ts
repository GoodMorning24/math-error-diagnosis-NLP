import { Injectable, Logger } from '@nestjs/common';
import {
  MathRecommendationState,
  ConditionalEdgeFunction,
  RoutingDecision,
} from '../types';

/**
 * Service for dynamic routing logic in the math recommendation workflow
 * Implements conditional edges that determine workflow paths based on state
 */
@Injectable()
export class DynamicRoutingService {
  private readonly logger = new Logger(DynamicRoutingService.name);

  /**
   * Route after analysis step - determines next steps based on analysis quality and complexity
   */
  routeAfterAnalysis: ConditionalEdgeFunction = (
    state: MathRecommendationState,
  ) => {
    if (!state.problemAnalysis) {
      return 'error';
    }

    const analysis = state.problemAnalysis;
    const decision = this.makeAnalysisRoutingDecision(analysis);

    this.recordRoutingDecision(
      state,
      'analyze-problem',
      decision.route,
      decision.reason,
    );
    this.logger.log(`Analysis routing: ${decision.route} - ${decision.reason}`);

    return decision.route;
  };

  /**
   * Route after constraints generation - determines generation strategy
   */
  routeAfterConstraints: ConditionalEdgeFunction = (
    state: MathRecommendationState,
  ) => {
    if (!state.filterConstraints || !state.problemAnalysis) {
      return 'error';
    }

    const decision = this.makeConstraintsRoutingDecision(
      state.problemAnalysis,
      state.filterConstraints,
    );

    this.recordRoutingDecision(
      state,
      'filter-constraints',
      decision.route,
      decision.reason,
    );
    this.logger.log(
      `Constraints routing: ${decision.route} - ${decision.reason}`,
    );

    return decision.route;
  };

  /**
   * Route for parallel execution decision - determines if similar and variant can run in parallel
   */
  routeForParallelExecution: ConditionalEdgeFunction = (
    state: MathRecommendationState,
  ) => {
    const decision = this.makeParallelExecutionDecision(state);

    this.recordRoutingDecision(
      state,
      'parallel-check',
      decision.route,
      decision.reason,
    );
    this.logger.log(
      `Parallel execution: ${decision.route} - ${decision.reason}`,
    );

    return decision.route;
  };

  /**
   * Route for human review requirement
   */
  routeForHumanReview: ConditionalEdgeFunction = (
    state: MathRecommendationState,
  ) => {
    const decision = this.makeHumanReviewDecision(state);

    this.recordRoutingDecision(
      state,
      'human-review-check',
      decision.route,
      decision.reason,
    );
    this.logger.log(
      `Human review routing: ${decision.route} - ${decision.reason}`,
    );

    return decision.route;
  };

  /**
   * Route for error recovery strategy
   */
  routeForErrorRecovery: ConditionalEdgeFunction = (
    state: MathRecommendationState,
  ) => {
    if (!state.lastError) {
      return 'continue';
    }

    const decision = this.makeErrorRecoveryDecision(state);

    this.recordRoutingDecision(
      state,
      'error-recovery',
      decision.route,
      decision.reason,
    );
    this.logger.log(`Error recovery: ${decision.route} - ${decision.reason}`);

    return decision.route;
  };

  /**
   * Make routing decision based on analysis results
   */
  private makeAnalysisRoutingDecision(analysis: any) {
    const difficulty = analysis.dimensions.difficulty.overallLevel;
    const qualityScore = analysis.qualityScore;
    const problemType = analysis.dimensions.problemType.mainType;

    // High difficulty problems require deeper analysis
    if (difficulty >= 4 && qualityScore >= 0.8) {
      return {
        route: 'deep_analysis',
        reason: `High difficulty (${difficulty}) with good quality (${qualityScore.toFixed(2)}) - requires deeper analysis`,
      };
    }

    // Low quality analysis needs human review regardless of difficulty
    if (qualityScore < 0.6) {
      return {
        route: 'require_human_review',
        reason: `Low analysis quality (${qualityScore.toFixed(2)}) requires human intervention`,
      };
    }

    // Computational problems can skip some steps
    if (problemType === 'computational' || problemType === 'calculation') {
      return {
        route: 'computational_flow',
        reason: `Computational problem type allows streamlined processing`,
      };
    }

    // Comprehensive problems need full analysis
    if (problemType === 'comprehensive' || problemType === 'synthesis') {
      return {
        route: 'comprehensive_analysis',
        reason: `Comprehensive problem requires full analysis pipeline`,
      };
    }

    // Default standard flow
    return {
      route: 'standard_analysis',
      reason: `Standard problem characteristics - using default flow`,
    };
  }

  /**
   * Make routing decision based on constraints and analysis
   */
  private makeConstraintsRoutingDecision(analysis: any, constraints: any) {
    const difficulty = analysis.dimensions.difficulty.overallLevel;
    const hardConstraints = Object.keys(constraints.constraints.hard).length;

    // Complex constraints require careful generation
    if (hardConstraints > 3 && difficulty >= 4) {
      return {
        route: 'careful_generation',
        reason: `Complex constraints (${hardConstraints}) with high difficulty (${difficulty}) require careful approach`,
      };
    }

    // Simple problems can use parallel generation
    if (difficulty <= 2 && analysis.dimensions.structure.complexity <= 2) {
      return {
        route: 'parallel_generation',
        reason: `Simple problem structure allows parallel generation`,
      };
    }

    // Geometric or proof problems need sequential generation
    const problemType = analysis.dimensions.problemType.mainType;
    if (problemType.includes('geometric') || problemType.includes('proof')) {
      return {
        route: 'sequential_generation',
        reason: `${problemType} problems require sequential generation for coherence`,
      };
    }

    // Default to standard generation
    return {
      route: 'standard_generation',
      reason: `Standard constraints and complexity - using default generation`,
    };
  }

  /**
   * Decide if parallel execution is appropriate
   */
  private makeParallelExecutionDecision(state: MathRecommendationState) {
    if (!state.problemAnalysis) {
      return { route: 'sequential', reason: 'No analysis available' };
    }

    const analysis = state.problemAnalysis;
    const complexity = analysis.dimensions.structure.complexity;
    const difficulty = analysis.dimensions.difficulty.overallLevel;

    // High complexity problems should be processed sequentially for better quality
    if (complexity >= 4 || difficulty >= 4) {
      return {
        route: 'sequential',
        reason: `High complexity (${complexity}) or difficulty (${difficulty}) requires sequential processing`,
      };
    }

    // Check for errors in recent execution
    if (state.errorHistory.length > 0) {
      const recentErrors = state.errorHistory.filter(
        (err) =>
          new Date().getTime() - new Date(err.timestamp).getTime() < 300000, // Last 5 minutes
      );

      if (recentErrors.length > 0) {
        return {
          route: 'sequential',
          reason: `Recent errors detected - using sequential processing for stability`,
        };
      }
    }

    // Computational problems are good candidates for parallel processing
    const problemType = analysis.dimensions.problemType.mainType;
    if (problemType === 'computational' || problemType === 'calculation') {
      return {
        route: 'parallel',
        reason: `Computational problem type is suitable for parallel processing`,
      };
    }

    // Default to parallel for standard problems
    return {
      route: 'parallel',
      reason: `Standard problem characteristics support parallel execution`,
    };
  }

  /**
   * Decide if human review is required
   */
  private makeHumanReviewDecision(state: MathRecommendationState) {
    // Already flagged for review
    if (state.humanReviewRequired) {
      return {
        route: 'human_review',
        reason: 'Previously flagged for human review',
      };
    }

    // Check analysis quality
    if (state.problemAnalysis && state.problemAnalysis.qualityScore < 0.7) {
      return {
        route: 'human_review',
        reason: `Low analysis quality (${state.problemAnalysis.qualityScore.toFixed(2)})`,
      };
    }

    // Check if similar and variant problems already exist - if so, proceed to report
    if (state.similarProblems && state.variantProblems) {
      return {
        route: 'continue',
        reason:
          'Similar and variant problems already generated - proceeding to report',
      };
    }

    // Check if similar and variant problems already exist - if so, proceed to report
    if (state.similarProblems && state.variantProblems) {
      return {
        route: 'continue',
        reason:
          'Similar and variant problems already generated - proceeding to report',
      };
    }

    // For very poor quality analysis (< 0.05), require human review
    if (state.problemAnalysis && state.problemAnalysis.qualityScore < 0.05) {
      return {
        route: 'human_review',
        reason: 'Very poor analysis quality requires human intervention',
      };
    }

    // For low-quality analysis (0.05-0.7), allow workflow to continue with warning
    if (state.problemAnalysis && state.problemAnalysis.qualityScore < 0.7) {
      return {
        route: 'continue_with_warning',
        reason: `Analysis quality is ${state.problemAnalysis.qualityScore.toFixed(2)} - continuing with caution`,
      };
    }

    // Check generation results (removed, now covered by continue_with_warning)
    if (state.similarProblems && state.variantProblems) {
      const totalGenerated =
        state.similarProblems.generationMetadata.totalGenerated +
        state.variantProblems.variants.length;

      if (totalGenerated < 8) {
        // Expect at least 8 problems total
        return {
          route: 'human_review',
          reason: `Insufficient problems generated (${totalGenerated}/8)`,
        };
      }
    }

    // Check for multiple errors
    if (state.errorHistory.length >= 3) {
      return {
        route: 'human_review',
        reason: `Multiple errors encountered (${state.errorHistory.length})`,
      };
    }

    // High difficulty problems should be reviewed
    if (
      state.problemAnalysis &&
      state.problemAnalysis.dimensions.difficulty.overallLevel >= 4
    ) {
      return {
        route: 'human_review',
        reason: `High difficulty problem (${state.problemAnalysis.dimensions.difficulty.overallLevel}) requires review`,
      };
    }

    return {
      route: 'continue',
      reason: 'Quality metrics meet standards - no human review required',
    };
  }

  /**
   * Decide error recovery strategy
   */
  private makeErrorRecoveryDecision(state: MathRecommendationState) {
    const error = state.lastError!;
    const retryCount = error.retryCount;
    const errorType = error.errorType;

    // Too many retries
    if (retryCount >= 3) {
      return {
        route: 'human_intervention',
        reason: `Maximum retries (${retryCount}) exceeded for ${errorType}`,
      };
    }

    // Handle different error types
    switch (errorType) {
      case 'timeout':
        return {
          route: 'retry_with_reduced_complexity',
          reason: 'Timeout error - reducing complexity and retrying',
        };

      case 'content_too_complex':
        return {
          route: 'simplify_and_retry',
          reason: 'Content complexity issue - simplifying approach',
        };

      case 'insufficient_context':
        return {
          route: 'enrich_context_and_retry',
          reason: 'Context insufficient - enriching input data',
        };

      case 'generation_failed':
        if (retryCount === 0) {
          return {
            route: 'retry_with_different_model',
            reason: 'Generation failed - trying different model',
          };
        } else {
          return {
            route: 'fallback_generation',
            reason: 'Multiple generation failures - using fallback approach',
          };
        }

      case 'validation_error':
        return {
          route: 'fix_validation_and_retry',
          reason: 'Validation error - fixing format and retrying',
        };

      default:
        return {
          route: 'simple_retry',
          reason: `Unknown error type (${errorType}) - attempting simple retry`,
        };
    }
  }

  /**
   * Record routing decision for debugging and analytics
   */
  private recordRoutingDecision(
    state: MathRecommendationState,
    stepId: string,
    decision: string,
    reason: string,
  ): void {
    const routingRecord = {
      stepId,
      decision,
      reason,
      timestamp: new Date().toISOString(),
    };

    // Add to routing decisions array (create if doesn't exist)
    if (!state.routingDecisions) {
      (state as any).routingDecisions = [];
    }
    state.routingDecisions.push(routingRecord);
  }
}
