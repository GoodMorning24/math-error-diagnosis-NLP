import { Injectable, Logger } from '@nestjs/common';
import {
  MathRecommendationState,
  NodeConfig,
  LangGraphNodeFunction,
} from '../types';
import { SimilarProblemsNode } from '../nodes/similar-problems-node';
import { VariantProblemsNode } from '../nodes/variant-problems-node';

/**
 * Service for managing parallel execution of workflow nodes
 * Handles concurrent execution of similar and variant problem generation
 */
@Injectable()
export class ParallelExecutionService {
  private readonly logger = new Logger(ParallelExecutionService.name);

  constructor(
    private similarProblemsNode: SimilarProblemsNode,
    private variantProblemsNode: VariantProblemsNode,
  ) {}

  /**
   * Execute similar and variant problem generation in parallel
   */
  async executeGenerationInParallel(
    state: MathRecommendationState,
    config?: NodeConfig,
  ): Promise<Partial<MathRecommendationState>> {
    const startTime = Date.now();
    this.logger.log(`Starting parallel execution for ${state.problemId}`);

    try {
      // Record that parallel execution is being used
      const updatedState = this.markParallelExecutionStarted(state);

      // Execute both nodes concurrently
      const [similarResult, variantResult] = await Promise.all([
        this.executeSimilarProblemsWithErrorHandling(updatedState, config),
        this.executeVariantProblemsWithErrorHandling(updatedState, config),
      ]);

      const executionTime = Date.now() - startTime;
      this.logger.log(`Parallel execution completed in ${executionTime}ms`);

      // Merge results from both executions
      const mergedResult = this.mergeParallelResults(
        updatedState,
        similarResult,
        variantResult,
        executionTime,
      );

      return mergedResult;
    } catch (error) {
      const executionTime = Date.now() - startTime;
      this.logger.error(
        `Parallel execution failed after ${executionTime}ms:`,
        error,
      );

      // Fall back to sequential execution on failure
      this.logger.warn(
        'Falling back to sequential execution due to parallel execution failure',
      );
      return this.executeGenerationSequentially(state, config);
    }
  }

  /**
   * Execute generation nodes sequentially as fallback
   */
  async executeGenerationSequentially(
    state: MathRecommendationState,
    config?: NodeConfig,
  ): Promise<Partial<MathRecommendationState>> {
    const startTime = Date.now();
    this.logger.log(`Starting sequential execution for ${state.problemId}`);

    try {
      // Execute similar problems first
      const similarResult = await this.similarProblemsNode.execute(
        state,
        config,
      );
      const stateAfterSimilar = { ...state, ...similarResult };

      // Execute variant problems second
      const variantResult = await this.variantProblemsNode.execute(
        stateAfterSimilar,
        config,
      );

      const executionTime = Date.now() - startTime;
      this.logger.log(`Sequential execution completed in ${executionTime}ms`);

      // Merge both results
      return {
        ...similarResult,
        ...variantResult,
        executionMetrics: {
          ...state.executionMetrics,
          sequentialExecutionsUsed: [
            ...(state.executionMetrics.sequentialExecutionsUsed || []),
            'similar-problems',
            'variant-problems',
          ],
        },
      };
    } catch (error) {
      const executionTime = Date.now() - startTime;
      this.logger.error(
        `Sequential execution failed after ${executionTime}ms:`,
        error,
      );
      throw error;
    }
  }

  /**
   * Execute parallel branches with different priorities and timeouts
   */
  async executeWithPriority(
    state: MathRecommendationState,
    priorityConfig: {
      similarPriority: 'high' | 'medium' | 'low';
      variantPriority: 'high' | 'medium' | 'low';
      timeoutMs?: number;
    },
  ): Promise<Partial<MathRecommendationState>> {
    const timeouts = {
      high: 30000, // 30 seconds
      medium: 60000, // 1 minute
      low: 90000, // 1.5 minutes
    };

    const similarTimeout =
      priorityConfig.timeoutMs || timeouts[priorityConfig.similarPriority];
    const variantTimeout =
      priorityConfig.timeoutMs || timeouts[priorityConfig.variantPriority];

    this.logger.log(
      `Executing with timeouts: similar=${similarTimeout}ms, variant=${variantTimeout}ms`,
    );

    const executionPromises = [
      this.executeWithTimeout(
        () => this.similarProblemsNode.execute(state),
        similarTimeout,
        'similar-problems',
      ),
      this.executeWithTimeout(
        () => this.variantProblemsNode.execute(state),
        variantTimeout,
        'variant-problems',
      ),
    ];

    try {
      const [similarResult, variantResult] =
        await Promise.all(executionPromises);

      return this.mergeParallelResults(
        state,
        similarResult,
        variantResult,
        Math.max(similarTimeout, variantTimeout),
      );
    } catch (error) {
      this.logger.error('Priority execution failed:', error);
      throw error;
    }
  }

  /**
   * Execute node with timeout protection
   */
  private async executeWithTimeout<T>(
    fn: () => Promise<T>,
    timeoutMs: number,
    nodeName: string,
  ): Promise<T> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(
          new Error(`${nodeName} execution timed out after ${timeoutMs}ms`),
        );
      }, timeoutMs);

      fn()
        .then((result) => {
          clearTimeout(timer);
          resolve(result);
        })
        .catch((error) => {
          clearTimeout(timer);
          reject(error);
        });
    });
  }

  /**
   * Execute similar problems with error handling
   */
  private async executeSimilarProblemsWithErrorHandling(
    state: MathRecommendationState,
    config?: NodeConfig,
  ): Promise<Partial<MathRecommendationState>> {
    try {
      return await this.similarProblemsNode.execute(state, config);
    } catch (error) {
      this.logger.error('Similar problems generation failed:', error);

      // Return partial result with error information
      return {
        lastError: {
          stepId: 'generate-similar',
          errorType: 'generation_failed',
          errorMessage: error.message,
          retryCount: 0,
          timestamp: new Date().toISOString(),
          context: { parallelExecution: true },
        },
        errorHistory: [
          ...state.errorHistory,
          {
            stepId: 'generate-similar',
            errorType: 'generation_failed',
            errorMessage: error.message,
            retryCount: 0,
            timestamp: new Date().toISOString(),
            context: { parallelExecution: true },
          },
        ],
      };
    }
  }

  /**
   * Execute variant problems with error handling
   */
  private async executeVariantProblemsWithErrorHandling(
    state: MathRecommendationState,
    config?: NodeConfig,
  ): Promise<Partial<MathRecommendationState>> {
    try {
      return await this.variantProblemsNode.execute(state, config);
    } catch (error) {
      this.logger.error('Variant problems generation failed:', error);

      // Return partial result with error information
      return {
        lastError: {
          stepId: 'generate-variants',
          errorType: 'generation_failed',
          errorMessage: error.message,
          retryCount: 0,
          timestamp: new Date().toISOString(),
          context: { parallelExecution: true },
        },
        errorHistory: [
          ...state.errorHistory,
          {
            stepId: 'generate-variants',
            errorType: 'generation_failed',
            errorMessage: error.message,
            retryCount: 0,
            timestamp: new Date().toISOString(),
            context: { parallelExecution: true },
          },
        ],
      };
    }
  }

  /**
   * Mark that parallel execution has started
   */
  private markParallelExecutionStarted(
    state: MathRecommendationState,
  ): MathRecommendationState {
    return {
      ...state,
      executionMetrics: {
        ...state.executionMetrics,
        parallelExecutionsUsed: [
          ...state.executionMetrics.parallelExecutionsUsed,
          'similar-problems',
          'variant-problems',
        ],
      },
    };
  }

  /**
   * Merge results from parallel execution
   */
  private mergeParallelResults(
    originalState: MathRecommendationState,
    similarResult: Partial<MathRecommendationState>,
    variantResult: Partial<MathRecommendationState>,
    executionTime: number,
  ): Partial<MathRecommendationState> {
    // Merge execution metrics
    const mergedMetrics = {
      ...originalState.executionMetrics,
      ...similarResult.executionMetrics,
      ...variantResult.executionMetrics,
      stepDurations: {
        ...originalState.executionMetrics.stepDurations,
        ...similarResult.executionMetrics?.stepDurations,
        ...variantResult.executionMetrics?.stepDurations,
        'parallel-execution': executionTime,
      },
    };

    // Merge completed steps
    const mergedCompletedSteps = [
      ...new Set([
        ...originalState.completedSteps,
        ...(similarResult.completedSteps || []),
        ...(variantResult.completedSteps || []),
      ]),
    ];

    // Merge error history
    const mergedErrorHistory = [
      ...originalState.errorHistory,
      ...(similarResult.errorHistory || []),
      ...(variantResult.errorHistory || []),
    ];

    // Use the most recent error as the last error
    const lastError = variantResult.lastError || similarResult.lastError;

    return {
      // Include results from both executions
      similarProblems: similarResult.similarProblems,
      variantProblems: variantResult.variantProblems,

      // Merge metadata
      executionMetrics: mergedMetrics,
      completedSteps: mergedCompletedSteps,
      errorHistory: mergedErrorHistory,
      lastError,

      // Human review flags from either execution
      humanReviewRequired:
        originalState.humanReviewRequired ||
        similarResult.humanReviewRequired ||
        variantResult.humanReviewRequired,
    };
  }

  /**
   * Check if parallel execution is recommended for current state
   */
  isParallelExecutionRecommended(state: MathRecommendationState): boolean {
    // Don't use parallel execution if there are recent errors
    if (state.errorHistory.length > 0) {
      const recentErrors = state.errorHistory.filter(
        (err) =>
          new Date().getTime() - new Date(err.timestamp).getTime() < 300000, // Last 5 minutes
      );
      if (recentErrors.length > 0) {
        return false;
      }
    }

    // Don't use parallel execution for high complexity problems
    if (state.problemAnalysis) {
      const complexity = state.problemAnalysis.dimensions.structure.complexity;
      const difficulty =
        state.problemAnalysis.dimensions.difficulty.overallLevel;

      if (complexity >= 4 || difficulty >= 4) {
        return false;
      }
    }

    return true;
  }
}
