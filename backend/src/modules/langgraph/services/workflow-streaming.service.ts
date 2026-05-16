import { Injectable, Logger } from '@nestjs/common';
import { Observable, Subject, interval } from 'rxjs';
import { filter, map, takeUntil, tap } from 'rxjs/operators';

import type { MathRecommendationState } from '../types';

/**
 * Stream event types for workflow execution
 */
export enum StreamEventType {
  WORKFLOW_STARTED = 'workflow_started',
  STEP_STARTED = 'step_started',
  STEP_PROGRESS = 'step_progress',
  STEP_COMPLETED = 'step_completed',
  STEP_ERROR = 'step_error',
  ANALYSIS_UPDATE = 'analysis_update',
  GENERATION_UPDATE = 'generation_update',
  WORKFLOW_COMPLETED = 'workflow_completed',
  WORKFLOW_ERROR = 'workflow_error',
  HUMANReview_REQUIRED = 'human_review_required',
}

/**
 * Stream event payload structure
 */
export interface StreamEvent {
  type: StreamEventType;
  runId: string;
  problemId: string;
  timestamp: string;
  data: any;
}

/**
 * Step progress data
 */
export interface StepProgressData {
  stepId: string;
  stepName: string;
  progress: number; // 0-100
  message?: string;
  partialResult?: any;
}

/**
 * Analysis update data (for LLM streaming)
 */
export interface AnalysisUpdateData {
  stepId: string;
  content: string;
  isComplete: boolean;
  metadata?: any;
}

/**
 * Generation update data (for problem generation streaming)
 */
export interface GenerationUpdateData {
  type: 'similar' | 'variant';
  level?: string;
  content: string;
  isComplete: boolean;
}

/**
 * Service for streaming workflow execution events
 * Enables real-time updates to frontend via SSE/WebSocket
 */
@Injectable()
export class WorkflowStreamingService {
  private readonly logger = new Logger(WorkflowStreamingService.name);

  // Map of runId to Subject for emitting events
  private readonly streams = new Map<string, Subject<StreamEvent>>();

  // Map of runId to cancellation signal
  private readonly cancellations = new Map<string, Subject<void>>();

  /**
   * Create a new stream for a workflow execution
   */
  createStream(runId: string, problemId: string): Observable<StreamEvent> {
    this.logger.log(`Creating stream for workflow ${runId}`);

    // Create subjects for this workflow
    const eventSubject = new Subject<StreamEvent>();
    const cancellationSubject = new Subject<void>();

    this.streams.set(runId, eventSubject);
    this.cancellations.set(runId, cancellationSubject);

    // Emit workflow started event
    eventSubject.next({
      type: StreamEventType.WORKFLOW_STARTED,
      runId,
      problemId,
      timestamp: new Date().toISOString(),
      data: { message: 'Workflow execution started' },
    });

    // Return observable that completes on cancellation
    return eventSubject.asObservable().pipe(takeUntil(cancellationSubject));
  }

  /**
   * Get existing stream for a workflow
   */
  getStream(runId: string): Observable<StreamEvent> | null {
    const subject = this.streams.get(runId);
    if (!subject) {
      return null;
    }
    return subject.asObservable();
  }

  /**
   * Emit step started event
   */
  emitStepStarted(
    runId: string,
    problemId: string,
    stepId: string,
    stepName: string,
  ) {
    this.emitEvent(runId, problemId, StreamEventType.STEP_STARTED, {
      stepId,
      stepName,
      message: `Started: ${stepName}`,
    });
  }

  /**
   * Emit step progress event
   */
  emitStepProgress(
    runId: string,
    problemId: string,
    progress: StepProgressData,
  ) {
    this.emitEvent(runId, problemId, StreamEventType.STEP_PROGRESS, progress);
  }

  /**
   * Emit step completed event
   */
  emitStepCompleted(
    runId: string,
    problemId: string,
    stepId: string,
    stepName: string,
    result?: any,
  ) {
    this.emitEvent(runId, problemId, StreamEventType.STEP_COMPLETED, {
      stepId,
      stepName,
      message: `Completed: ${stepName}`,
      result,
    });
  }

  /**
   * Emit step error event
   */
  emitStepError(
    runId: string,
    problemId: string,
    stepId: string,
    error: Error,
  ) {
    this.emitEvent(runId, problemId, StreamEventType.STEP_ERROR, {
      stepId,
      error: error.message,
      stack: error.stack,
    });
  }

  /**
   * Emit analysis update (for streaming LLM responses)
   */
  emitAnalysisUpdate(
    runId: string,
    problemId: string,
    update: AnalysisUpdateData,
  ) {
    this.emitEvent(runId, problemId, StreamEventType.ANALYSIS_UPDATE, update);
  }

  /**
   * Emit generation update (for streaming problem generation)
   */
  emitGenerationUpdate(
    runId: string,
    problemId: string,
    update: GenerationUpdateData,
  ) {
    this.emitEvent(runId, problemId, StreamEventType.GENERATION_UPDATE, update);
  }

  /**
   * Emit workflow completed event
   */
  emitWorkflowCompleted(
    runId: string,
    problemId: string,
    finalState: MathRecommendationState,
  ) {
    this.emitEvent(runId, problemId, StreamEventType.WORKFLOW_COMPLETED, {
      message: 'Workflow completed successfully',
      state: finalState,
    });
  }

  /**
   * Emit workflow error event
   */
  emitWorkflowError(runId: string, problemId: string, error: Error) {
    this.emitEvent(runId, problemId, StreamEventType.WORKFLOW_ERROR, {
      error: error.message,
      stack: error.stack,
    });
  }

  /**
   * Emit human review required event
   */
  emitHumanReviewRequired(runId: string, problemId: string, reviewData: any) {
    this.emitEvent(
      runId,
      problemId,
      StreamEventType.HUMANReview_REQUIRED,
      reviewData,
    );
  }

  /**
   * Complete and cleanup a stream
   */
  completeStream(runId: string) {
    this.logger.log(`Completing stream for workflow ${runId}`);

    const cancellation = this.cancellations.get(runId);
    if (cancellation) {
      cancellation.next();
      cancellation.complete();
    }

    this.cleanup(runId);
  }

  /**
   * Cancel a running stream
   */
  cancelStream(runId: string) {
    this.logger.log(`Cancelling stream for workflow ${runId}`);
    this.completeStream(runId);
  }

  /**
   * Cleanup resources for a workflow
   */
  private cleanup(runId: string) {
    this.streams.delete(runId);
    this.cancellations.delete(runId);
  }

  /**
   * Emit an event to the stream
   */
  private emitEvent(
    runId: string,
    problemId: string,
    type: StreamEventType,
    data: any,
  ) {
    const subject = this.streams.get(runId);
    if (!subject) {
      this.logger.warn(`No stream found for workflow ${runId}`);
      return;
    }

    const event: StreamEvent = {
      type,
      runId,
      problemId,
      timestamp: new Date().toISOString(),
      data,
    };

    subject.next(event);
  }

  /**
   * Get active streams count
   */
  getActiveStreamsCount(): number {
    return this.streams.size;
  }

  /**
   * Get all active stream IDs
   */
  getActiveStreamIds(): string[] {
    return Array.from(this.streams.keys());
  }
}

/**
 * Streaming execution options for LangGraph
 */
export interface StreamingExecutionOptions {
  enableStepProgress?: boolean;
  enableLLMStreaming?: boolean;
  progressInterval?: number; // ms
  includePartialResults?: boolean;
}

/**
 * Result from streaming workflow execution
 */
export interface StreamingExecutionResult {
  finalState: MathRecommendationState;
  events: StreamEvent[];
  executionTime: number;
}
