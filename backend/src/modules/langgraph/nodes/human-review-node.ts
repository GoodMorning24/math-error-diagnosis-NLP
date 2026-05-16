import { Injectable, Logger } from '@nestjs/common';
import { BaseWorkflowNode } from './base-workflow-node';
import {
  MathRecommendationState,
  NodeConfig,
  HumanInterventionRequest,
  HumanInterventionResponse,
} from '../types';

/**
 * Node for handling human review and intervention in the workflow
 * Pauses execution and waits for human input when quality thresholds aren't met
 */
@Injectable()
export class HumanReviewNode extends BaseWorkflowNode {
  private pendingReviews = new Map<string, HumanInterventionRequest>();
  private reviewResponses = new Map<string, HumanInterventionResponse>();

  async execute(
    state: MathRecommendationState,
    config?: NodeConfig,
  ): Promise<Partial<MathRecommendationState>> {
    const stepId = 'human-review';
    const startTime = new Date().toISOString();

    try {
      this.validateInput(state);

      this.logger.log(`Human review triggered for ${state.problemId}`);

      // Create human intervention request
      const interventionRequest = this.createInterventionRequest(state);

      // Store the request for tracking
      this.pendingReviews.set(
        interventionRequest.requestId,
        interventionRequest,
      );

      // Check if this is a resumption from previous review
      const existingResponse = this.reviewResponses.get(
        interventionRequest.requestId,
      );

      if (existingResponse) {
        // Process the human response
        return this.processHumanResponse(
          state,
          interventionRequest,
          existingResponse,
          startTime,
        );
      } else {
        // Pause execution and wait for human input
        return this.pauseForHumanReview(state, interventionRequest, startTime);
      }
    } catch (error) {
      const workflowError = this.handleError(error as Error, stepId, {
        problemId: state.problemId,
        humanReviewRequired: state.humanReviewRequired,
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
   * Submit human review response
   */
  async submitReviewResponse(
    requestId: string,
    response: Omit<HumanInterventionResponse, 'requestId' | 'respondedAt'>,
  ): Promise<void> {
    const fullResponse: HumanInterventionResponse = {
      ...response,
      requestId,
      respondedAt: new Date().toISOString(),
    };

    this.reviewResponses.set(requestId, fullResponse);
    this.logger.log(
      `Human review response submitted for ${requestId}: ${response.approved ? 'approved' : 'rejected'}`,
    );
  }

  /**
   * Get pending review requests
   */
  getPendingReviews(): HumanInterventionRequest[] {
    return Array.from(this.pendingReviews.values());
  }

  /**
   * Get review request by ID
   */
  getReviewRequest(requestId: string): HumanInterventionRequest | undefined {
    return this.pendingReviews.get(requestId);
  }

  /**
   * Create intervention request based on current state
   */
  private createInterventionRequest(
    state: MathRecommendationState,
  ): HumanInterventionRequest {
    const requestId = `review-${state.runId}-${Date.now()}`;

    // Determine intervention type and context
    const { interventionType, reason, options, requiredFields } =
      this.analyzeInterventionNeeds(state);

    return {
      requestId,
      workflowRunId: state.runId,
      stepId: state.currentStep || 'unknown',
      interventionType,
      context: {
        currentState: {
          problemId: state.problemId,
          problemAnalysis: state.problemAnalysis,
          similarProblems: state.similarProblems,
          variantProblems: state.variantProblems,
          errorHistory: state.errorHistory,
        },
        reason,
        options,
        requiredFields,
      },
      createdAt: new Date().toISOString(),
      urgent: this.isUrgentReview(state),
      estimatedReviewTime: this.estimateReviewTime(state),
    };
  }

  /**
   * Analyze what type of human intervention is needed
   */
  private analyzeInterventionNeeds(state: MathRecommendationState) {
    // Check for quality issues
    if (state.problemAnalysis && state.problemAnalysis.qualityScore < 0.6) {
      return {
        interventionType: 'review' as const,
        reason: `Analysis quality score (${state.problemAnalysis.qualityScore.toFixed(2)}) is below threshold`,
        options: [
          'Approve current analysis',
          'Request re-analysis',
          'Provide manual corrections',
        ],
        requiredFields: ['feedback'],
      };
    }

    // Check for insufficient generation
    const totalSimilar =
      state.similarProblems?.generationMetadata.totalGenerated || 0;
    const totalVariants = state.variantProblems?.variants.length || 0;

    if (totalSimilar < 6 || totalVariants < 4) {
      return {
        interventionType: 'decision' as const,
        reason: `Insufficient problems generated (similar: ${totalSimilar}/6, variants: ${totalVariants}/4)`,
        options: [
          'Retry generation',
          'Accept current results',
          'Manual problem creation',
        ],
        requiredFields: ['selectedOption'],
      };
    }

    // Check for high difficulty
    if (
      state.problemAnalysis &&
      state.problemAnalysis.dimensions.difficulty.overallLevel >= 4
    ) {
      return {
        interventionType: 'approval' as const,
        reason: `High difficulty problem (level ${state.problemAnalysis.dimensions.difficulty.overallLevel}) requires expert review`,
        options: [
          'Approve recommendations',
          'Request modifications',
          'Reject and retry',
        ],
        requiredFields: ['approved'],
      };
    }

    // Check for multiple errors
    if (state.errorHistory.length >= 3) {
      return {
        interventionType: 'correction' as const,
        reason: `Multiple errors encountered (${state.errorHistory.length}) - manual intervention needed`,
        options: [
          'Retry with corrections',
          'Change strategy',
          'Abort workflow',
        ],
        requiredFields: ['corrections', 'selectedOption'],
      };
    }

    // Default review
    return {
      interventionType: 'review' as const,
      reason: 'General quality assurance review',
      options: ['Approve', 'Request changes', 'Escalate'],
      requiredFields: ['feedback'],
    };
  }

  /**
   * Check if this is an urgent review
   */
  private isUrgentReview(state: MathRecommendationState): boolean {
    // Urgent if there are critical errors
    if (
      state.errorHistory.some(
        (err) =>
          err.errorType === 'timeout' || err.errorType === 'generation_failed',
      )
    ) {
      return true;
    }

    // Urgent if analysis quality is very low
    if (state.problemAnalysis && state.problemAnalysis.qualityScore < 0.4) {
      return true;
    }

    return false;
  }

  /**
   * Estimate review time based on complexity
   */
  private estimateReviewTime(state: MathRecommendationState): number {
    let baseTime = 10; // 10 minutes base

    // Add time for complex problems
    if (state.problemAnalysis) {
      const complexity = state.problemAnalysis.dimensions.structure.complexity;
      const difficulty =
        state.problemAnalysis.dimensions.difficulty.overallLevel;

      baseTime += complexity * 2;
      baseTime += difficulty * 3;
    }

    // Add time for multiple errors
    baseTime += state.errorHistory.length * 2;

    return Math.min(baseTime, 60); // Cap at 60 minutes
  }

  /**
   * Pause workflow for human review
   */
  private pauseForHumanReview(
    state: MathRecommendationState,
    request: HumanInterventionRequest,
    startTime: string,
  ): Partial<MathRecommendationState> {
    this.logger.log(`Workflow paused for human review: ${request.requestId}`);

    const executionMetrics = this.updateMetrics(
      state,
      'human-review',
      startTime,
    );

    return {
      currentStep: 'human-review-pending',
      humanReviewRequired: true,
      // Add human review metadata
      humanReviewMetadata: {
        reviewerType: 'teacher', // Default to teacher reviewer
        startTime: new Date().toISOString(),
        requestId: request.requestId,
        status: 'pending',
        createdAt: request.createdAt,
        reason: request.context.reason,
      },
      ...executionMetrics,
    };
  }

  /**
   * Process human response and continue workflow
   */
  private processHumanResponse(
    state: MathRecommendationState,
    request: HumanInterventionRequest,
    response: HumanInterventionResponse,
    startTime: string,
  ): Partial<MathRecommendationState> {
    this.logger.log(
      `Processing human response for ${request.requestId}: ${response.approved ? 'approved' : 'rejected'}`,
    );

    const executionMetrics = this.updateMetrics(
      state,
      'human-review',
      startTime,
    );

    // Clean up completed review
    this.pendingReviews.delete(request.requestId);
    this.reviewResponses.delete(request.requestId);

    if (response.approved) {
      // Continue workflow with human approval
      return {
        humanReviewRequired: false,
        humanReviewCompleted: true,
        humanReviewFeedback: response.feedback,
        currentStep: undefined, // Let workflow determine next step
        humanReviewMetadata: {
          reviewerType: 'teacher',
          startTime:
            state.humanReviewMetadata?.startTime || new Date().toISOString(),
          endTime: response.respondedAt,
          requestId: request.requestId,
          status: 'approved',
          completedAt: response.respondedAt,
          feedback: response.feedback,
        },
        ...executionMetrics,
      };
    } else {
      // Handle rejection with corrections
      const updates: Partial<MathRecommendationState> = {
        humanReviewRequired: false,
        humanReviewCompleted: true,
        humanReviewFeedback: response.feedback,
        humanReviewMetadata: {
          reviewerType: 'teacher',
          startTime:
            state.humanReviewMetadata?.startTime || new Date().toISOString(),
          endTime: response.respondedAt,
          requestId: request.requestId,
          status: 'rejected',
          completedAt: response.respondedAt,
          feedback: response.feedback,
          corrections: response.corrections,
        },
        ...executionMetrics,
      };

      // Apply corrections if provided
      if (response.corrections) {
        Object.assign(updates, response.corrections);
      }

      // Add additional instructions if provided
      if (response.additionalInstructions) {
        updates.humanReviewMetadata!.additionalInstructions =
          response.additionalInstructions;
      }

      return updates;
    }
  }
}
