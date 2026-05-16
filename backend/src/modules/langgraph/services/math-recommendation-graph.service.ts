import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import {
  MathRecommendationState,
  RecommendationReport,
  WorkflowConfig,
  HumanInterventionResponse,
} from '../types';

import { LangGraphExecutorService } from './langgraph-executor.service';
import { HumanReviewNode } from '../nodes/human-review-node';
import { Question } from '../../../shared/types';

/**
 * High-level service for math problem recommendation workflows
 * Provides a clean API interface for the LangGraph-based recommendation system
 */
@Injectable()
export class MathRecommendationGraphService {
  private readonly logger = new Logger(MathRecommendationGraphService.name);

  constructor(
    private configService: ConfigService,
    private langGraphExecutor: LangGraphExecutorService,
    private humanReviewNode: HumanReviewNode,
  ) {}

  /**
   * Generate recommendations for a math problem
   */
  async generateRecommendations(
    problemId: string,
    originalProblem: Question,
    options: {
      config?: Partial<WorkflowConfig>;
      priority?: 'high' | 'medium' | 'low';
      enableParallelExecution?: boolean;
      humanReviewThreshold?: number;
    } = {},
  ): Promise<{
    runId: string;
    report?: RecommendationReport;
    status: 'completed' | 'pending_review' | 'failed';
    humanReviewRequired?: boolean;
  }> {
    this.logger.log(`Generating recommendations for problem ${problemId}`);

    try {
      // Prepare workflow configuration
      const workflowConfig: Partial<WorkflowConfig> = {
        maxRetries: 3,
        timeoutMs: 300000, // 5 minutes
        enableParallelExecution: options.enableParallelExecution ?? true,
        humanReviewThreshold: options.humanReviewThreshold ?? 0.7,
        replanning: true,
        debugMode: this.configService.get('NODE_ENV') === 'development',
        ...options.config,
      };

      // Execute workflow
      const result = await this.langGraphExecutor.executeWorkflow(
        problemId,
        originalProblem,
        workflowConfig,
      );

      // Process result
      if (result.humanReviewRequired && !result.humanReviewCompleted) {
        return {
          runId: result.runId,
          status: 'pending_review',
          humanReviewRequired: true,
        };
      }

      if (!result.finalReport) {
        throw new Error('Workflow completed without generating final report');
      }

      return {
        runId: result.runId,
        report: result.finalReport,
        status: 'completed',
      };
    } catch (error) {
      this.logger.error(
        `Failed to generate recommendations for ${problemId}:`,
        error,
      );

      return {
        runId: `failed-${problemId}-${Date.now()}`,
        status: 'failed',
      };
    }
  }

  /**
   * Get recommendation status
   */
  async getRecommendationStatus(runId: string) {
    const executionStatus = this.langGraphExecutor.getExecutionStatus(runId);
    const visualizationData =
      this.langGraphExecutor.getVisualizationData(runId);

    if (!executionStatus) {
      throw new NotFoundException(`Workflow run ${runId} not found`);
    }

    return {
      runId,
      status: executionStatus.status,
      progress: executionStatus.progress,
      currentStep: executionStatus.currentStep,
      startedAt: executionStatus.startedAt,
      lastUpdated: executionStatus.lastUpdated,
      estimatedCompletion: executionStatus.estimatedCompletion,
      canResume: executionStatus.canResume,
      visualization: visualizationData,
    };
  }

  /**
   * Submit human review response
   */
  async submitHumanReview(
    runId: string,
    reviewResponse: Omit<
      HumanInterventionResponse,
      'requestId' | 'respondedAt'
    >,
  ): Promise<{
    success: boolean;
    report?: RecommendationReport;
    message: string;
  }> {
    this.logger.log(`Submitting human review for ${runId}`);

    try {
      // Find pending review for this workflow
      const pendingReviews = this.humanReviewNode.getPendingReviews();
      const workflowReview = pendingReviews.find(
        (r) => r.workflowRunId === runId,
      );

      if (!workflowReview) {
        return {
          success: false,
          message: `No pending review found for workflow ${runId}`,
        };
      }

      // Submit the review response
      await this.humanReviewNode.submitReviewResponse(
        workflowReview.requestId,
        reviewResponse,
      );

      // Resume workflow execution
      const resumeData = {
        runId,
        humanReviewCompleted: true,
        humanReviewRequired: false,
        humanReviewFeedback: reviewResponse.feedback,
      };

      const result = await this.langGraphExecutor.resumeWorkflow(
        runId,
        resumeData,
      );

      return {
        success: true,
        report: result.finalReport,
        message: 'Human review processed and workflow resumed successfully',
      };
    } catch (error) {
      this.logger.error(`Failed to process human review for ${runId}:`, error);

      return {
        success: false,
        message: `Failed to process human review: ${error.message}`,
      };
    }
  }

  /**
   * Get pending human reviews
   */
  async getPendingReviews(): Promise<any[]> {
    return this.humanReviewNode.getPendingReviews();
  }

  /**
   * Cancel workflow execution
   */
  async cancelWorkflow(
    runId: string,
  ): Promise<{ success: boolean; message: string }> {
    this.logger.log(`Cancelling workflow ${runId}`);

    try {
      await this.langGraphExecutor.cleanupWorkflow(runId);

      return {
        success: true,
        message: `Workflow ${runId} cancelled successfully`,
      };
    } catch (error) {
      this.logger.error(`Failed to cancel workflow ${runId}:`, error);

      return {
        success: false,
        message: `Failed to cancel workflow: ${error.message}`,
      };
    }
  }

  /**
   * Batch generate recommendations for multiple problems
   */
  async batchGenerateRecommendations(
    problems: { problemId: string; problem: Question }[],
    options: {
      maxConcurrent?: number;
      priority?: 'high' | 'medium' | 'low';
      config?: Partial<WorkflowConfig>;
    } = {},
  ): Promise<{
    completed: Array<{
      problemId: string;
      runId: string;
      report: RecommendationReport;
    }>;
    pendingReview: Array<{ problemId: string; runId: string }>;
    failed: Array<{ problemId: string; error: string }>;
  }> {
    this.logger.log(
      `Starting batch generation for ${problems.length} problems`,
    );

    const maxConcurrent = options.maxConcurrent || 3;
    const results = {
      completed: [] as Array<{
        problemId: string;
        runId: string;
        report: RecommendationReport;
      }>,
      pendingReview: [] as Array<{ problemId: string; runId: string }>,
      failed: [] as Array<{ problemId: string; error: string }>,
    };

    // Process problems in batches to avoid overwhelming the system
    for (let i = 0; i < problems.length; i += maxConcurrent) {
      const batch = problems.slice(i, i + maxConcurrent);

      const batchPromises = batch.map(async ({ problemId, problem }) => {
        try {
          const result = await this.generateRecommendations(
            problemId,
            problem,
            options,
          );

          if (result.status === 'completed' && result.report) {
            results.completed.push({
              problemId,
              runId: result.runId,
              report: result.report,
            });
          } else if (result.status === 'pending_review') {
            results.pendingReview.push({
              problemId,
              runId: result.runId,
            });
          } else {
            results.failed.push({
              problemId,
              error: 'Workflow failed without specific error',
            });
          }
        } catch (error) {
          results.failed.push({
            problemId,
            error: error.message,
          });
        }
      });

      await Promise.all(batchPromises);

      // Add delay between batches to prevent resource exhaustion
      if (i + maxConcurrent < problems.length) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }

    this.logger.log(
      `Batch generation completed: ${results.completed.length} successful, ` +
        `${results.pendingReview.length} pending review, ${results.failed.length} failed`,
    );

    return results;
  }

  /**
   * Get workflow statistics and monitoring data
   */
  async getWorkflowStatistics(): Promise<{
    overview: any;
    performance: any;
    errorAnalysis: any;
  }> {
    // This would combine data from visualization service and other monitoring
    // For now, return basic structure
    return {
      overview: {
        totalWorkflows: 0,
        activeWorkflows: 0,
        completedToday: 0,
        averageExecutionTime: 0,
      },
      performance: {
        parallelExecutionUsage: 0,
        humanReviewRate: 0,
        averageQualityScore: 0,
      },
      errorAnalysis: {
        commonErrors: [],
        recoverySuccessRate: 0,
        errorTrends: [],
      },
    };
  }

  /**
   * Validate problem before processing
   */
  private validateProblem(problem: Question): {
    valid: boolean;
    errors: string[];
  } {
    const errors: string[] = [];

    if (!problem.content || problem.content.trim().length === 0) {
      errors.push('Problem content is required');
    }

    if (!problem.type) {
      errors.push('Problem type is required');
    }

    if (typeof problem.maxScore !== 'number' || problem.maxScore <= 0) {
      errors.push('Valid max score is required');
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  /**
   * Get system health status
   */
  async getSystemHealth(): Promise<{
    status: 'healthy' | 'degraded' | 'unhealthy';
    components: Record<string, 'ok' | 'warning' | 'error'>;
    message?: string;
  }> {
    // Basic health check - in real implementation, this would check:
    // - LLM provider availability
    // - Database connectivity
    // - Memory/CPU usage
    // - Active workflow count

    return {
      status: 'healthy',
      components: {
        langGraphExecutor: 'ok',
        llmProviders: 'ok',
        database: 'ok',
        humanReviewSystem: 'ok',
      },
    };
  }
}
