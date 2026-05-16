import { Injectable, Logger } from '@nestjs/common';
import {
  MathRecommendationState,
  WorkflowError,
  ErrorRecoveryStrategy,
} from '../types';

/**
 * Service for intelligent error handling and recovery in workflows
 * Implements smart error classification and recovery strategies
 */
@Injectable()
export class SmartErrorHandlingService {
  private readonly logger = new Logger(SmartErrorHandlingService.name);

  // Recovery strategy configurations
  private readonly maxRetries = 3;
  private readonly backoffMultiplier = 2;
  private readonly baseDelayMs = 1000;

  /**
   * Process error and determine recovery strategy
   */
  async processError(
    error: Error,
    state: MathRecommendationState,
    stepId: string,
    context: Record<string, any> = {},
  ): Promise<{
    workflowError: WorkflowError;
    recoveryStrategy: ErrorRecoveryStrategy;
    recoveryActions: any[];
  }> {
    // Classify the error
    const errorType = this.classifyError(error, context);

    // Create workflow error object
    const workflowError: WorkflowError = {
      stepId,
      errorType,
      errorMessage: error.message,
      retryCount: this.getRetryCountForStep(state, stepId),
      timestamp: new Date().toISOString(),
      context: {
        ...context,
        originalError: error.name,
        stack: error.stack,
      },
    };

    // Determine recovery strategy
    const recoveryStrategy = this.determineRecoveryStrategy(
      workflowError,
      state,
    );
    workflowError.recoveryStrategy = recoveryStrategy;

    // Generate recovery actions
    const recoveryActions = this.generateRecoveryActions(workflowError, state);

    this.logger.error(
      `Error in ${stepId}: ${error.message}. Strategy: ${recoveryStrategy}`,
      { workflowError, recoveryActions },
    );

    return {
      workflowError,
      recoveryStrategy,
      recoveryActions,
    };
  }

  /**
   * Execute recovery strategy
   */
  async executeRecoveryStrategy(
    workflowError: WorkflowError,
    state: MathRecommendationState,
    recoveryActions: any[],
  ): Promise<Partial<MathRecommendationState>> {
    const strategy = workflowError.recoveryStrategy!;

    this.logger.log(
      `Executing recovery strategy: ${strategy} for ${workflowError.stepId}`,
    );

    switch (strategy) {
      case 'simple_retry':
        return this.executeSimpleRetry(workflowError, state);

      case 'retry_with_backoff':
        return this.executeRetryWithBackoff(workflowError, state);

      case 'simplify_content':
        return this.executeContentSimplification(
          workflowError,
          state,
          recoveryActions,
        );

      case 'enrich_context':
        return this.executeContextEnrichment(
          workflowError,
          state,
          recoveryActions,
        );

      case 'use_fallback_model':
        return this.executeFallbackModel(workflowError, state, recoveryActions);

      case 'request_human_help':
        return this.executeHumanRequestStrategy(workflowError, state);

      case 'skip_and_continue':
        return this.executeSkipStrategy(workflowError, state);

      case 'abort_workflow':
        return this.executeAbortStrategy(workflowError, state);

      default:
        return this.executeSimpleRetry(workflowError, state);
    }
  }

  /**
   * Classify error type based on error details and context
   */
  private classifyError(
    error: Error,
    context: Record<string, any>,
  ): WorkflowError['errorType'] {
    const message = error.message.toLowerCase();
    const errorName = error.name.toLowerCase();

    // Timeout errors
    if (
      message.includes('timeout') ||
      message.includes('timed out') ||
      errorName.includes('timeout')
    ) {
      return 'timeout';
    }

    // Content complexity errors
    if (
      message.includes('too complex') ||
      message.includes('complex') ||
      message.includes('reduction') ||
      message.includes('simplify')
    ) {
      return 'content_too_complex';
    }

    // Context insufficiency errors
    if (
      message.includes('context') ||
      message.includes('insufficient') ||
      message.includes('missing') ||
      message.includes('required')
    ) {
      return 'insufficient_context';
    }

    // Generation failures
    if (
      message.includes('generation') ||
      message.includes('generate') ||
      message.includes('failed to create') ||
      message.includes('llm')
    ) {
      return 'generation_failed';
    }

    // Validation errors
    if (
      message.includes('validation') ||
      message.includes('invalid') ||
      message.includes('format') ||
      message.includes('parse')
    ) {
      return 'validation_error';
    }

    return 'unknown';
  }

  /**
   * Determine appropriate recovery strategy
   */
  private determineRecoveryStrategy(
    workflowError: WorkflowError,
    state: MathRecommendationState,
  ): ErrorRecoveryStrategy {
    const { errorType, retryCount, stepId } = workflowError;

    // Check if max retries exceeded
    if (retryCount >= this.maxRetries) {
      // For critical steps, request human help
      if (['analyze-problem', 'generate-similar'].includes(stepId)) {
        return 'request_human_help';
      }
      // For non-critical steps, skip and continue
      return 'skip_and_continue';
    }

    // Strategy based on error type
    switch (errorType) {
      case 'timeout':
        // First retry: simplify content, then backoff, then human help
        if (retryCount === 0) return 'simplify_content';
        if (retryCount === 1) return 'retry_with_backoff';
        return 'request_human_help';

      case 'content_too_complex':
        // Always try to simplify first
        if (retryCount <= 1) return 'simplify_content';
        return 'use_fallback_model';

      case 'insufficient_context':
        // Try to enrich context, then use different model
        if (retryCount === 0) return 'enrich_context';
        return 'use_fallback_model';

      case 'generation_failed':
        // Try different model, then simplify, then human help
        if (retryCount === 0) return 'use_fallback_model';
        if (retryCount === 1) return 'simplify_content';
        return 'request_human_help';

      case 'validation_error':
        // Simple retry for validation errors
        if (retryCount <= 1) return 'simple_retry';
        return 'request_human_help';

      default:
        // Unknown errors get simple retry then backoff
        if (retryCount === 0) return 'simple_retry';
        return 'retry_with_backoff';
    }
  }

  /**
   * Generate specific recovery actions for the strategy
   */
  private generateRecoveryActions(
    workflowError: WorkflowError,
    state: MathRecommendationState,
  ): any[] {
    const actions: any[] = [];
    const strategy = workflowError.recoveryStrategy!;

    switch (strategy) {
      case 'simplify_content':
        actions.push({
          type: 'modify_parameters',
          parameters: {
            maxTokens: Math.floor(
              (workflowError.context?.maxTokens || 4096) * 0.7,
            ),
            temperature: Math.max(
              0.1,
              (workflowError.context?.temperature || 0.7) - 0.2,
            ),
            complexity_reduction: true,
          },
        });
        break;

      case 'enrich_context':
        actions.push({
          type: 'enhance_input',
          enhancements: {
            add_examples: true,
            include_hints: true,
            provide_structure: true,
          },
        });
        break;

      case 'use_fallback_model':
        actions.push({
          type: 'change_model',
          fallback_sequence: this.getFallbackModels(
            workflowError.context?.currentModel,
          ),
        });
        break;

      case 'retry_with_backoff':
        const delay =
          this.baseDelayMs *
          Math.pow(this.backoffMultiplier, workflowError.retryCount);
        actions.push({
          type: 'delay_retry',
          delay_ms: delay,
          jitter: true,
        });
        break;
    }

    return actions;
  }

  /**
   * Get retry count for a specific step
   */
  private getRetryCountForStep(
    state: MathRecommendationState,
    stepId: string,
  ): number {
    return state.errorHistory.filter((err) => err.stepId === stepId).length;
  }

  /**
   * Get fallback model sequence
   */
  private getFallbackModels(currentModel?: string): string[] {
    const modelSequence = [
      'doubao-seed-1-8-251228', // Primary
      'deepseek-chat', // Fallback 1
      'qwen-plus', // Fallback 2
      'gpt-4o-mini', // Fallback 3
    ];

    // Remove current model and return rest as fallbacks
    return modelSequence.filter((model) => model !== currentModel);
  }

  // Recovery strategy implementations

  private async executeSimpleRetry(
    workflowError: WorkflowError,
    state: MathRecommendationState,
  ): Promise<Partial<MathRecommendationState>> {
    const updatedError = {
      ...workflowError,
      retryCount: workflowError.retryCount + 1,
    };

    return {
      lastError: updatedError,
      errorHistory: [...state.errorHistory, updatedError],
      // Clear current step to allow retry
      currentStep: undefined,
    };
  }

  private async executeRetryWithBackoff(
    workflowError: WorkflowError,
    state: MathRecommendationState,
  ): Promise<Partial<MathRecommendationState>> {
    const delay =
      this.baseDelayMs *
      Math.pow(this.backoffMultiplier, workflowError.retryCount);

    await this.delay(delay);

    return this.executeSimpleRetry(workflowError, state);
  }

  private async executeContentSimplification(
    workflowError: WorkflowError,
    state: MathRecommendationState,
    actions: any[],
  ): Promise<Partial<MathRecommendationState>> {
    const simplificationAction = actions.find(
      (a) => a.type === 'modify_parameters',
    );

    return {
      lastError: { ...workflowError, retryCount: workflowError.retryCount + 1 },
      errorHistory: [...state.errorHistory, workflowError],
      // Add simplification context
      recoveryContext: {
        contentSimplification: {
          applied: true,
          parameters: simplificationAction?.parameters,
          reason: 'Content too complex - applying simplification',
        },
      },
      currentStep: undefined,
    };
  }

  private async executeContextEnrichment(
    workflowError: WorkflowError,
    state: MathRecommendationState,
    actions: any[],
  ): Promise<Partial<MathRecommendationState>> {
    const enrichmentAction = actions.find((a) => a.type === 'enhance_input');

    return {
      lastError: { ...workflowError, retryCount: workflowError.retryCount + 1 },
      errorHistory: [...state.errorHistory, workflowError],
      // Add enrichment context
      recoveryContext: {
        contextEnrichment: {
          applied: true,
          enhancements: enrichmentAction?.enhancements,
          reason: 'Insufficient context - adding enhancements',
        },
      },
      currentStep: undefined,
    };
  }

  private async executeFallbackModel(
    workflowError: WorkflowError,
    state: MathRecommendationState,
    actions: any[],
  ): Promise<Partial<MathRecommendationState>> {
    const modelAction = actions.find((a) => a.type === 'change_model');
    const fallbackModel = modelAction?.fallback_sequence?.[0];

    return {
      lastError: { ...workflowError, retryCount: workflowError.retryCount + 1 },
      errorHistory: [...state.errorHistory, workflowError],
      // Add model fallback context
      recoveryContext: {
        modelFallback: {
          applied: true,
          originalModel: workflowError.context?.currentModel,
          fallbackModel,
          reason: 'Using fallback model due to generation failure',
        },
      },
      currentStep: undefined,
    };
  }

  private async executeHumanRequestStrategy(
    workflowError: WorkflowError,
    state: MathRecommendationState,
  ): Promise<Partial<MathRecommendationState>> {
    return {
      lastError: workflowError,
      errorHistory: [...state.errorHistory, workflowError],
      humanReviewRequired: true,
      humanReviewReason: `Multiple errors in ${workflowError.stepId}: ${workflowError.errorMessage}`,
      currentStep: 'human-review-pending',
    };
  }

  private async executeSkipStrategy(
    workflowError: WorkflowError,
    state: MathRecommendationState,
  ): Promise<Partial<MathRecommendationState>> {
    this.logger.warn(
      `Skipping step ${workflowError.stepId} due to repeated failures`,
    );

    return {
      lastError: workflowError,
      errorHistory: [...state.errorHistory, workflowError],
      completedSteps: [
        ...state.completedSteps,
        `${workflowError.stepId}-skipped`,
      ],
      currentStep: undefined,
      skipReason: `Skipped due to repeated failures: ${workflowError.errorMessage}`,
    };
  }

  private async executeAbortStrategy(
    workflowError: WorkflowError,
    state: MathRecommendationState,
  ): Promise<Partial<MathRecommendationState>> {
    this.logger.error(
      `Aborting workflow ${state.runId} due to critical error in ${workflowError.stepId}`,
    );

    return {
      lastError: workflowError,
      errorHistory: [...state.errorHistory, workflowError],
      workflowStatus: 'aborted',
      abortReason: `Critical error in ${workflowError.stepId}: ${workflowError.errorMessage}`,
    };
  }

  /**
   * Utility method for delays with jitter
   */
  private delay(ms: number, jitter = true): Promise<void> {
    const actualDelay = jitter ? ms + Math.random() * ms * 0.1 : ms;
    return new Promise((resolve) => setTimeout(resolve, actualDelay));
  }

  /**
   * Get error statistics for monitoring
   */
  getErrorStatistics(state: MathRecommendationState) {
    const errors = state.errorHistory;
    const errorsByType = errors.reduce(
      (acc, err) => {
        acc[err.errorType] = (acc[err.errorType] || 0) + 1;
        return acc;
      },
      {} as Record<string, number>,
    );

    const errorsByStep = errors.reduce(
      (acc, err) => {
        acc[err.stepId] = (acc[err.stepId] || 0) + 1;
        return acc;
      },
      {} as Record<string, number>,
    );

    return {
      totalErrors: errors.length,
      errorsByType,
      errorsByStep,
      recoveryStrategiesUsed: errors
        .filter((err) => err.recoveryStrategy)
        .map((err) => err.recoveryStrategy)
        .reduce(
          (acc, strategy) => {
            acc[strategy!] = (acc[strategy!] || 0) + 1;
            return acc;
          },
          {} as Record<string, number>,
        ),
    };
  }
}
