import { Injectable, Logger } from '@nestjs/common';
import {
  MathRecommendationState,
  NodeResult,
  NodeConfig,
  WorkflowError,
} from '../types';

/**
 * Base class for all LangGraph workflow nodes
 */
@Injectable()
export abstract class BaseWorkflowNode {
  protected readonly logger = new Logger(this.constructor.name);

  /**
   * Execute the node logic
   */
  abstract execute(
    state: MathRecommendationState,
    config?: NodeConfig,
  ): Promise<Partial<MathRecommendationState>>;

  /**
   * Validate input state before execution
   */
  protected validateInput(state: MathRecommendationState): void {
    if (!state.runId) {
      throw new Error('Missing runId in workflow state');
    }
    if (!state.problemId) {
      throw new Error('Missing problemId in workflow state');
    }
  }

  /**
   * Handle errors and create appropriate error context
   */
  protected handleError(
    error: Error,
    stepId: string,
    context: Record<string, any>,
  ): WorkflowError {
    this.logger.error(`Error in ${stepId}: ${error.message}`, error.stack);

    // Classify error type
    let errorType: WorkflowError['errorType'] = 'unknown';

    if (error.message.includes('timeout')) {
      errorType = 'timeout';
    } else if (error.message.includes('validation')) {
      errorType = 'validation_error';
    } else if (error.message.includes('generation')) {
      errorType = 'generation_failed';
    } else if (error.message.includes('complex')) {
      errorType = 'content_too_complex';
    } else if (error.message.includes('context')) {
      errorType = 'insufficient_context';
    }

    return {
      stepId,
      errorType,
      errorMessage: error.message,
      retryCount: 0,
      timestamp: new Date().toISOString(),
      context,
    };
  }

  /**
   * Update execution metrics in state
   */
  protected updateMetrics(
    state: MathRecommendationState,
    stepId: string,
    startTime: string,
  ): Partial<MathRecommendationState> {
    const endTime = new Date().toISOString();
    const duration =
      new Date(endTime).getTime() - new Date(startTime).getTime();

    return {
      executionMetrics: {
        ...state.executionMetrics,
        stepDurations: {
          ...state.executionMetrics.stepDurations,
          [stepId]: duration,
        },
      },
      completedSteps: [...state.completedSteps, stepId],
      currentStep: undefined, // Clear current step when completed
    };
  }

  /**
   * Check if quality threshold is met for human review
   */
  protected requiresHumanReview(
    qualityScore: number,
    threshold = 0.7,
  ): boolean {
    return qualityScore < threshold;
  }

  /**
   * Generate a standardized node result
   */
  protected createResult<T>(
    success: boolean,
    data?: T,
    error?: WorkflowError,
    nodeId?: string,
  ): NodeResult<T> {
    return {
      success,
      data,
      error,
      metadata: {
        executionTime: 0, // Will be updated by caller
        timestamp: new Date().toISOString(),
        nodeId: nodeId || this.constructor.name,
      },
    };
  }

  /**
   * Log step execution for debugging and monitoring
   */
  protected logExecution(
    stepId: string,
    duration: number,
    success: boolean,
    additionalInfo?: Record<string, any>,
  ): void {
    const logData = {
      stepId,
      duration,
      success,
      ...additionalInfo,
    };

    if (success) {
      this.logger.log(`Step ${stepId} completed in ${duration}ms`, logData);
    } else {
      this.logger.error(`Step ${stepId} failed after ${duration}ms`, logData);
    }
  }
}
