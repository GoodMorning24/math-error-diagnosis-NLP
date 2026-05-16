import {
  Controller,
  Post,
  Get,
  Param,
  Body,
  Query,
  HttpStatus,
  HttpException,
  Sse,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { Observable, interval, map, switchMap } from 'rxjs';

import { LangGraphExecutorService } from './services/langgraph-executor.service';
import { WorkflowVisualizationService } from './services/workflow-visualization.service';
import { WorkflowStreamingService } from './services/workflow-streaming.service';

import {
  GenerateRecommendationsDto,
  SubmitHumanReviewDto,
  WorkflowStatusResponseDto,
  RecommendationResponseDto as RecommendationReportDto,
} from './dto';

import type {
  MathRecommendationState,
  WorkflowVisualizationData,
  RecommendationReport,
  WorkflowConfig,
} from './types';

@ApiTags('Math Recommendation')
@Controller('api/math-recommendation')
export class MathRecommendationController {
  constructor(
    private readonly executor: LangGraphExecutorService,
    private readonly visualization: WorkflowVisualizationService,
    private readonly streaming: WorkflowStreamingService,
  ) {}

  @Post('generate')
  @ApiOperation({
    summary: 'Start math recommendation workflow',
    description:
      'Initialize and start a new math recommendation workflow for the given problem',
  })
  @ApiResponse({
    status: 201,
    description: 'Workflow started successfully',
    type: 'MathRecommendationState',
  })
  @ApiResponse({ status: 400, description: 'Bad request - invalid input data' })
  @ApiResponse({ status: 500, description: 'Internal server error' })
  async generateRecommendations(
    @Body() request: GenerateRecommendationsDto,
  ): Promise<MathRecommendationState> {
    try {
      const result = await this.executor.executeWorkflow(
        request.problemId,
        request.originalProblem,
        request.config || {},
      );

      return result;
    } catch (error) {
      throw new HttpException(
        `Failed to start workflow: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Get(':problemId/status/:runId')
  @ApiOperation({
    summary: 'Get workflow status',
    description: 'Retrieve the current status and state of a running workflow',
  })
  @ApiParam({ name: 'problemId', description: 'Problem identifier' })
  @ApiParam({ name: 'runId', description: 'Workflow run identifier' })
  @ApiResponse({
    status: 200,
    description: 'Workflow status retrieved successfully',
    type: WorkflowStatusResponseDto,
  })
  @ApiResponse({ status: 404, description: 'Workflow not found' })
  async getWorkflowStatus(
    @Param('problemId') problemId: string,
    @Param('runId') runId: string,
  ): Promise<{
    status: 'running' | 'completed' | 'error' | 'waiting_review';
    currentStep?: string;
    progress: number;
    state: MathRecommendationState;
    visualization?: WorkflowVisualizationData;
  }> {
    try {
      const state = await this.executor.getWorkflowState(runId);
      const visualization =
        await this.visualization.getVisualizationData(runId);

      if (!state) {
        throw new HttpException('Workflow not found', HttpStatus.NOT_FOUND);
      }

      // Determine workflow status
      let status: 'running' | 'completed' | 'error' | 'waiting_review' =
        'running';
      let progress = 0;
      let currentStep: string | undefined;

      if (state.humanReviewRequired && !state.humanReviewResult) {
        status = 'waiting_review';
      } else if (
        state.errorHistory &&
        state.errorHistory.some((e) => !e.resolved)
      ) {
        status = 'error';
      } else if (state.completedSteps?.includes('format-report')) {
        status = 'completed';
        progress = 100;
      } else {
        status = 'running';
        // Calculate progress based on completed steps
        const totalSteps = 5; // analyze, filter, similar, variant, format
        progress = Math.round(
          ((state.completedSteps?.length || 0) / totalSteps) * 100,
        );

        // Determine current step from workflow state
        if (visualization?.currentStep) {
          currentStep = visualization.currentStep;
        }
      }

      return {
        status,
        currentStep,
        progress,
        state,
        visualization,
      };
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(
        `Failed to get workflow status: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Get(':problemId/visualization/:runId')
  @ApiOperation({
    summary: 'Get workflow visualization',
    description: 'Retrieve visualization data for workflow graph display',
  })
  @ApiParam({ name: 'problemId', description: 'Problem identifier' })
  @ApiParam({ name: 'runId', description: 'Workflow run identifier' })
  @ApiResponse({
    status: 200,
    description: 'Visualization data retrieved successfully',
  })
  @ApiResponse({ status: 404, description: 'Workflow not found' })
  async getWorkflowVisualization(
    @Param('problemId') problemId: string,
    @Param('runId') runId: string,
  ): Promise<WorkflowVisualizationData> {
    try {
      const visualization =
        await this.visualization.getVisualizationData(runId);

      if (!visualization) {
        throw new HttpException(
          'Workflow visualization not found',
          HttpStatus.NOT_FOUND,
        );
      }

      return visualization;
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(
        `Failed to get visualization: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Post(':problemId/review/:runId')
  @ApiOperation({
    summary: 'Submit human review',
    description:
      'Submit human review results for a workflow waiting for approval',
  })
  @ApiParam({ name: 'problemId', description: 'Problem identifier' })
  @ApiParam({ name: 'runId', description: 'Workflow run identifier' })
  @ApiResponse({
    status: 200,
    description: 'Review submitted successfully',
    type: 'MathRecommendationState',
  })
  @ApiResponse({ status: 404, description: 'Workflow not found' })
  async submitHumanReview(
    @Param('problemId') problemId: string,
    @Param('runId') runId: string,
    @Body() review: SubmitHumanReviewDto,
  ): Promise<MathRecommendationState> {
    try {
      const result = await this.executor.submitHumanReview(runId, {
        approved: review.approved,
        feedback: review.feedback,
        modifications: review.modifications,
      });

      return result;
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(
        `Failed to submit review: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Get(':problemId/report/:runId')
  @ApiOperation({
    summary: 'Get recommendation report',
    description:
      'Retrieve the final recommendation report for a completed workflow',
  })
  @ApiParam({ name: 'problemId', description: 'Problem identifier' })
  @ApiParam({ name: 'runId', description: 'Workflow run identifier' })
  @ApiResponse({
    status: 200,
    description: 'Report retrieved successfully',
    type: RecommendationReportDto,
  })
  @ApiResponse({ status: 404, description: 'Report not found' })
  async getRecommendationReport(
    @Param('problemId') problemId: string,
    @Param('runId') runId: string,
  ): Promise<RecommendationReport> {
    try {
      const state = await this.executor.getWorkflowState(runId);

      if (!state || !state.finalReport) {
        throw new HttpException('Report not found', HttpStatus.NOT_FOUND);
      }

      return state.finalReport;
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(
        `Failed to get report: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Get(':problemId/history')
  @ApiOperation({
    summary: 'Get workflow history',
    description: 'Retrieve execution history for a problem',
  })
  @ApiParam({ name: 'problemId', description: 'Problem identifier' })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    description: 'Number of results to return (default: 10)',
  })
  @ApiQuery({
    name: 'offset',
    required: false,
    type: Number,
    description: 'Offset for pagination (default: 0)',
  })
  @ApiResponse({
    status: 200,
    description: 'History retrieved successfully',
  })
  async getWorkflowHistory(
    @Param('problemId') problemId: string,
    @Query('limit') limit: number = 10,
    @Query('offset') offset: number = 0,
  ): Promise<{
    total: number;
    workflows: Array<{
      runId: string;
      status: string;
      startTime: string;
      endTime?: string;
      qualityScore?: number;
    }>;
  }> {
    try {
      const history = await this.executor.getWorkflowHistory(
        problemId,
        limit,
        offset,
      );

      // Map executions to workflows format
      const workflows = history.executions.map((execution) => ({
        runId: execution.runId || 'unknown',
        status: execution.completedSteps.includes('format_report')
          ? 'completed'
          : 'running',
        startTime:
          execution.executionMetrics?.startTime || new Date().toISOString(),
        endTime: execution.completedSteps.includes('format_report')
          ? new Date().toISOString()
          : undefined,
        qualityScore: 0.85, // This would come from actual quality assessment
      }));

      return {
        total: history.total,
        workflows,
      };
    } catch (error) {
      throw new HttpException(
        `Failed to get history: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Post(':problemId/cancel/:runId')
  @ApiOperation({
    summary: 'Cancel workflow',
    description: 'Cancel a running workflow',
  })
  @ApiParam({ name: 'problemId', description: 'Problem identifier' })
  @ApiParam({ name: 'runId', description: 'Workflow run identifier' })
  @ApiResponse({
    status: 200,
    description: 'Workflow cancelled successfully',
  })
  @ApiResponse({ status: 404, description: 'Workflow not found' })
  async cancelWorkflow(
    @Param('problemId') problemId: string,
    @Param('runId') runId: string,
  ): Promise<{ message: string }> {
    try {
      await this.executor.cancelWorkflow(runId);
      return { message: 'Workflow cancelled successfully' };
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(
        `Failed to cancel workflow: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Post(':problemId/retry/:runId/:stepId')
  @ApiOperation({
    summary: 'Retry workflow step',
    description: 'Retry a failed workflow step',
  })
  @ApiParam({ name: 'problemId', description: 'Problem identifier' })
  @ApiParam({ name: 'runId', description: 'Workflow run identifier' })
  @ApiParam({ name: 'stepId', description: 'Step identifier to retry' })
  @ApiResponse({
    status: 200,
    description: 'Step retry started successfully',
    type: 'MathRecommendationState',
  })
  @ApiResponse({ status: 404, description: 'Workflow not found' })
  async retryWorkflowStep(
    @Param('problemId') problemId: string,
    @Param('runId') runId: string,
    @Param('stepId') stepId: string,
  ): Promise<MathRecommendationState> {
    try {
      const result = await this.executor.retryStep(runId, stepId);
      return result;
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(
        `Failed to retry step: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Get('browse')
  @ApiOperation({
    summary: 'Browse all recommendations',
    description:
      'Get paginated list of all recommendation reports with filtering',
  })
  @ApiQuery({ name: 'problemType', required: false, type: String })
  @ApiQuery({ name: 'difficulty', required: false, type: String })
  @ApiQuery({ name: 'dateFrom', required: false, type: String })
  @ApiQuery({ name: 'dateTo', required: false, type: String })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  @ApiResponse({
    status: 200,
    description: 'Recommendations retrieved successfully',
  })
  async getAllRecommendations(
    @Query('problemType') problemType?: string,
    @Query('difficulty') difficulty?: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('limit') limit: number = 20,
    @Query('offset') offset: number = 0,
  ): Promise<{
    total: number;
    recommendations: RecommendationReport[];
  }> {
    try {
      const filters = {
        problemType,
        difficulty,
        dateFrom,
        dateTo,
        limit,
        offset,
      };

      const result = await this.executor.browseRecommendations(filters);
      return result;
    } catch (error) {
      throw new HttpException(
        `Failed to browse recommendations: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Sse(':problemId/events/:runId')
  @ApiOperation({
    summary: 'Server-sent events for workflow updates',
    description:
      'Stream real-time workflow updates via server-sent events (polling mode)',
  })
  @ApiParam({ name: 'problemId', description: 'Problem identifier' })
  @ApiParam({ name: 'runId', description: 'Workflow run identifier' })
  workflowEvents(
    @Param('problemId') problemId: string,
    @Param('runId') runId: string,
  ): Observable<any> {
    return interval(2000).pipe(
      switchMap(async () => {
        try {
          const [state, visualization] = await Promise.all([
            this.executor.getWorkflowState(runId),
            this.visualization.getVisualizationData(runId),
          ]);

          return {
            data: {
              type: 'status_update',
              payload: {
                status: this.determineWorkflowStatus(state),
                state,
                visualization,
                timestamp: new Date().toISOString(),
              },
            },
          };
        } catch (error) {
          return {
            data: {
              type: 'error',
              payload: {
                error: error.message,
                timestamp: new Date().toISOString(),
              },
            },
          };
        }
      }),
    );
  }

  @Sse(':problemId/stream/:runId')
  @ApiOperation({
    summary: 'Real-time streaming for workflow execution',
    description:
      'Stream real-time workflow events with true streaming (non-polling)',
  })
  @ApiParam({ name: 'problemId', description: 'Problem identifier' })
  @ApiParam({ name: 'runId', description: 'Workflow run identifier' })
  @ApiResponse({
    status: 200,
    description: 'Streaming events established',
    type: 'Observable<StreamEvent>',
  })
  workflowStream(
    @Param('problemId') problemId: string,
    @Param('runId') runId: string,
  ): Observable<any> {
    // Get or create the stream for this workflow
    const stream = this.streaming.getStream(runId);

    if (!stream) {
      // If stream doesn't exist, return a fallback observable
      return interval(2000).pipe(
        map(() => ({
          data: {
            type: 'info',
            payload: {
              message:
                'Workflow stream not found, workflow may have completed or not started',
              runId,
              timestamp: new Date().toISOString(),
            },
          },
        })),
      );
    }

    // Transform StreamEvent to SSE format
    return stream.pipe(
      map((event) => ({
        data: {
          type: event.type,
          payload: {
            ...event.data,
            runId: event.runId,
            problemId: event.problemId,
            timestamp: event.timestamp,
          },
        },
      })),
    );
  }

  @Post('stream/generate')
  @ApiOperation({
    summary: 'Start workflow with streaming output',
    description:
      'Start a new math recommendation workflow and return stream ID for real-time updates',
  })
  @ApiResponse({
    status: 201,
    description: 'Workflow started and stream ready',
    schema: {
      type: 'object',
      properties: {
        runId: { type: 'string' },
        problemId: { type: 'string' },
        streamUrl: { type: 'string' },
      },
    },
  })
  async generateRecommendationsWithStream(
    @Body() request: GenerateRecommendationsDto,
  ): Promise<{
    runId: string;
    problemId: string;
    streamUrl: string;
  }> {
    try {
      // Generate a unique runId
      const runId = `run-${request.problemId}-${Date.now()}`;

      // Create the stream before starting execution
      this.streaming.createStream(runId, request.problemId);

      // Build originalProblem object if not provided directly
      const originalProblem = request.originalProblem || {
        content: request.problemContent || '',
        gradeLevel: request.gradeLevel || '',
        subject: request.subject || '',
      };

      // Create modified request with proper originalProblem
      const enhancedRequest = {
        ...request,
        originalProblem,
      };

      // Start the workflow execution asynchronously
      this.executeWorkflowWithStream(runId, enhancedRequest);

      return {
        runId,
        problemId: request.problemId,
        streamUrl: `/api/math-recommendation/${request.problemId}/stream/${runId}`,
      };
    } catch (error) {
      throw new HttpException(
        `Failed to start streaming workflow: ${error.message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Execute workflow with streaming events
   * This runs asynchronously and emits events to the stream
   */
  private async executeWorkflowWithStream(
    runId: string,
    request: GenerateRecommendationsDto,
  ): Promise<void> {
    const { problemId } = request;

    try {
      // Get original problem or create default
      const originalProblem = request.originalProblem || {
        content: request.problemContent || '',
        gradeLevel: request.gradeLevel || '',
        subject: request.subject || '',
      };

      // Get configuration from request
      const config: Partial<WorkflowConfig> = request.config
        ? {
            debugMode: true,
            enableParallelExecution: true,
            maxRetries: 2,
            timeoutMs: 30000,
          }
        : {};

      // Create streaming callbacks for real-time updates
      const streamingCallbacks = {
        onStepProgress: (
          stepId: string,
          progress: number,
          message?: string,
        ) => {
          // Emit step started event when progress is 0 (step just started)
          if (progress === 0) {
            this.streaming.emitStepStarted(runId, problemId, stepId, stepId);
          }
          this.streaming.emitStepProgress(runId, problemId, {
            stepId,
            stepName: stepId,
            progress,
            message: message || `${stepId} 进行中...`,
          });
        },
        onStepComplete: (stepId: string, result: any) => {
          this.streaming.emitStepCompleted(runId, problemId, stepId, stepId);
        },
        onLLMChunk: (stepId: string, chunk: string) => {
          // Emit LLM chunk to stream for real-time feedback display
          this.streaming.emitAnalysisUpdate(runId, problemId, {
            stepId,
            content: chunk,
            isComplete: false,
          });
        },
        onError: (stepId: string, error: Error) => {
          this.streaming.emitStepError(runId, problemId, stepId, error);
        },
      };

      // Execute workflow with streaming support
      const result = await this.executor.executeWorkflowStream(
        problemId,
        originalProblem,
        config || {},
        streamingCallbacks,
      );

      // Emit workflow completed
      this.streaming.emitWorkflowCompleted(runId, problemId, result);

      // Complete stream
      this.streaming.completeStream(runId);
    } catch (error) {
      this.streaming.emitStepError(
        runId,
        problemId,
        'execute-workflow',
        error as Error,
      );
      this.streaming.completeStream(runId);
    }
  }

  // Helper method to determine workflow status
  private determineWorkflowStatus(state: MathRecommendationState): string {
    if (!state) return 'not_found';

    if (state.humanReviewRequired && !state.humanReviewResult) {
      return 'waiting_review';
    }

    if (state.errorHistory && state.errorHistory.some((e) => !e.resolved)) {
      return 'error';
    }

    if (state.completedSteps?.includes('format-report')) {
      return 'completed';
    }

    return 'running';
  }
}
