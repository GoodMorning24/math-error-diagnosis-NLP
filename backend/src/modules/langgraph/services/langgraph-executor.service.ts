import { Injectable, Logger, Inject, forwardRef } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ModuleRef } from '@nestjs/core';
import { LLMService } from '../../llm/llm.service';
import { LLMConfigService } from '../../llm/llm-config.service';

import {
  MathRecommendationState,
  RecommendationReport,
  WorkflowConfig,
  WorkflowExecutionStatus,
  WorkflowVisualizationData,
  WorkflowError,
} from '../types';

import { AnalyzeNode } from '../nodes/analyze-node';
import { FilterConstraintsNode } from '../nodes/filter-constraints-node';
import { SimilarProblemsNode } from '../nodes/similar-problems-node';
import { VariantProblemsNode } from '../nodes/variant-problems-node';
import { FormatReportNode } from '../nodes/format-report-node';
import { QualityAssessmentNode } from '../nodes/quality-assessment-node';
import { HumanReviewNode } from '../nodes/human-review-node';
import { DynamicRoutingService } from './dynamic-routing.service';

/**
 * Core workflow executor for math recommendation LangGraph
 * Orchestrates node execution with dynamic routing
 */
@Injectable()
export class LangGraphExecutorService {
  private readonly logger = new Logger(LangGraphExecutorService.name);
  private activeWorkflows = new Map<string, MathRecommendationState>();
  private completedReports = new Map<string, RecommendationReport>(); // runId -> report

  constructor(
    private configService: ConfigService,
    private moduleRef: ModuleRef,
    private llmService: LLMService,
    private llmConfigService: LLMConfigService,
    private analyzeNode: AnalyzeNode,
    private filterConstraintsNode: FilterConstraintsNode,
    private similarProblemsNode: SimilarProblemsNode,
    private variantProblemsNode: VariantProblemsNode,
    private formatReportNode: FormatReportNode,
    private qualityAssessmentNode: QualityAssessmentNode,
    private humanReviewNode: HumanReviewNode,
    private dynamicRouting: DynamicRoutingService,
  ) {}

  /**
   * Execute the full math recommendation workflow
   */
  async executeWorkflow(
    problemId: string,
    originalProblem: any,
    config: Partial<WorkflowConfig> = {},
  ): Promise<MathRecommendationState> {
    const runId = `${problemId}-${Date.now()}`;

    // Initialize workflow state
    const state: MathRecommendationState = {
      runId,
      problemId,
      originalProblem,
      currentStep: 'start',
      completedSteps: [],
      executionMetrics: {
        startTime: new Date().toISOString(),
        stepStartTimes: {},
        stepDurations: {},
        parallelExecutionsUsed: [],
      },
      errorHistory: [],
      routingDecisions: [],
    };

    this.activeWorkflows.set(runId, state);

    try {
      // Execute workflow
      await this.runWorkflow(state);

      // Get final state
      const finalState = this.activeWorkflows.get(runId);
      if (!finalState) {
        throw new Error('Workflow state lost during execution');
      }

      return finalState;
    } catch (error) {
      this.logger.error(`Workflow ${runId} failed:`, error);
      throw error;
    }
  }

  /**
   * Execute workflow with streaming support
   * Emits real-time progress updates during LLM generation
   */
  async executeWorkflowStream(
    problemId: string,
    originalProblem: any,
    config: Partial<WorkflowConfig> = {},
    streamingCallbacks: {
      onStepProgress?: (
        stepId: string,
        progress: number,
        message?: string,
      ) => void;
      onStepComplete?: (stepId: string, result: any) => void;
      onLLMChunk?: (stepId: string, chunk: string) => void;
      onError?: (stepId: string, error: Error) => void;
    },
  ): Promise<MathRecommendationState> {
    const runId = `${problemId}-${Date.now()}`;

    // Initialize workflow state
    const state: MathRecommendationState = {
      runId,
      problemId,
      originalProblem,
      currentStep: 'start',
      completedSteps: [],
      executionMetrics: {
        startTime: new Date().toISOString(),
        stepStartTimes: {},
        stepDurations: {},
        parallelExecutionsUsed: [],
      },
      errorHistory: [],
      routingDecisions: [],
    };

    this.activeWorkflows.set(runId, state);

    try {
      // Step 1: Analyze Problem
      await this.executeStepWithStreaming(
        state,
        'analyze-problem',
        async () => {
          const stepId = 'analyze-problem';
          streamingCallbacks.onStepProgress?.(stepId, 0, '开始深度分析...');

          const result = await this.analyzeNode.execute(state);
          this.activeWorkflows.set(runId, { ...state, ...result });

          streamingCallbacks.onStepComplete?.(stepId, result);
        },
        streamingCallbacks,
      );

      // Step 2: Filter Constraints
      // Get latest state from activeWorkflows (includes problemAnalysis from step 1)
      let currentState = this.activeWorkflows.get(runId)!;
      await this.executeStepWithStreaming(
        currentState,
        'filter-constraints',
        async () => {
          const stepId = 'filter-constraints';
          streamingCallbacks.onStepProgress?.(stepId, 0, '生成筛选约束...');

          const result = await this.filterConstraintsNode.execute(currentState);
          this.activeWorkflows.set(runId, { ...currentState, ...result });

          streamingCallbacks.onStepComplete?.(stepId, result);
        },
        streamingCallbacks,
      );

      // Step 3: Quality Assessment
      // Get latest state from activeWorkflows (includes filterConstraints from step 2)
      currentState = this.activeWorkflows.get(runId)!;
      await this.executeStepWithStreaming(
        currentState,
        'quality-assessment',
        async () => {
          const stepId = 'quality-assessment';
          streamingCallbacks.onStepProgress?.(stepId, 0, '评估生成质量...');

          const result = await this.qualityAssessmentNode.execute(currentState);
          this.activeWorkflows.set(runId, { ...currentState, ...result });

          streamingCallbacks.onStepComplete?.(stepId, result);
        },
        streamingCallbacks,
      );

      // Step 4: Generate Similar Problems (with LLM streaming)
      // Get latest state from activeWorkflows (includes qualityAssessment from step 3)
      currentState = this.activeWorkflows.get(runId)!;
      await this.executeStepWithStreaming(
        currentState,
        'generate-similar',
        async () => {
          const stepId = 'generate-similar';
          streamingCallbacks.onStepProgress?.(stepId, 0, '生成相似题目...');

          currentState = this.activeWorkflows.get(runId)!;
          const prompt = await this.llmConfigService.getRenderedTemplate(
            'math_rec_similar_problems',
            {
              problemContent: currentState.originalProblem?.content || '',
              analysis: currentState.problemAnalysis,
              constraints: currentState.filterConstraints,
            },
          );

          // Use LLM streaming to get real-time feedback (jsonMode: false for streaming)
          const streamResponse = await this.llmService.generateStream(
            'doubao',
            {
              prompt,
              model: 'doubao-seed-1-6-251015',
            },
          );

          let fullResponse = '';
          const chunkSize = 50;

          for await (const chunk of streamResponse) {
            // Extract content from ChatCompletionChunk
            const content = chunk.choices[0]?.delta?.content || '';
            fullResponse += content;
            streamingCallbacks.onLLMChunk?.(stepId, content);

            // Report progress based on chunks received
            const estimatedTotal = 2000; // Estimated total tokens
            const currentProgress = Math.min(
              100,
              Math.floor((fullResponse.length / estimatedTotal) * 100),
            );
            streamingCallbacks.onStepProgress?.(
              stepId,
              currentProgress,
              `已生成 ${currentProgress}%`,
            );
          }

          // Parse the response
          const similarProblems = this.parseSimilarProblemsResponse(
            fullResponse,
            problemId,
          );
          this.activeWorkflows.set(runId, { ...currentState, similarProblems });

          streamingCallbacks.onStepComplete?.(stepId, similarProblems);
        },
        streamingCallbacks,
      );

      // Step 5: Generate Variant Problems (with LLM streaming)
      // Get latest state from activeWorkflows (includes similarProblems from step 4)
      currentState = this.activeWorkflows.get(runId)!;
      await this.executeStepWithStreaming(
        currentState,
        'generate-variants',
        async () => {
          const stepId = 'generate-variants';
          streamingCallbacks.onStepProgress?.(stepId, 0, '生成变式题目...');

          currentState = this.activeWorkflows.get(runId)!;
          const prompt = await this.llmConfigService.getRenderedTemplate(
            'math_rec_variant_problems',
            {
              problemContent: currentState.originalProblem?.content || '',
              analysis: currentState.problemAnalysis,
              constraints: currentState.filterConstraints,
            },
          );

          // Use LLM streaming (jsonMode: false for streaming)
          const streamResponse = await this.llmService.generateStream(
            'doubao',
            {
              prompt,
              model: 'doubao-seed-1-6-251015',
            },
          );

          let fullResponse = '';

          for await (const chunk of streamResponse) {
            // Extract content from ChatCompletionChunk
            const content = chunk.choices[0]?.delta?.content || '';
            fullResponse += content;
            streamingCallbacks.onLLMChunk?.(stepId, content);

            const estimatedTotal = 2000;
            const currentProgress = Math.min(
              100,
              Math.floor((fullResponse.length / estimatedTotal) * 100),
            );
            streamingCallbacks.onStepProgress?.(
              stepId,
              currentProgress,
              `已生成 ${currentProgress}%`,
            );
          }

          const variantProblems = this.parseVariantProblemsResponse(
            fullResponse,
            problemId,
          );
          this.activeWorkflows.set(runId, { ...currentState, variantProblems });

          streamingCallbacks.onStepComplete?.(stepId, variantProblems);
        },
        streamingCallbacks,
      );

      // Step 6: Format Report
      // Get latest state from activeWorkflows (includes variantProblems from step 5)
      currentState = this.activeWorkflows.get(runId)!;
      await this.executeStepWithStreaming(
        currentState,
        'format-report',
        async () => {
          const stepId = 'format-report';
          streamingCallbacks.onStepProgress?.(stepId, 0, '格式化推荐报告...');

          const currentState = this.activeWorkflows.get(runId)!;
          const result = await this.formatReportNode.execute(currentState);
          this.activeWorkflows.set(runId, {
            ...currentState,
            finalReport: result.finalReport,
          });

          streamingCallbacks.onStepComplete?.(stepId, result);
        },
        streamingCallbacks,
      );

      // Get final state
      const finalState = this.activeWorkflows.get(runId);
      if (!finalState) {
        throw new Error('Workflow state lost during execution');
      }

      return finalState;
    } catch (error) {
      this.logger.error(`Workflow ${runId} failed:`, error);
      streamingCallbacks.onError?.('workflow', error);
      throw error;
    }
  }

  /**
   * Emit streaming progress to workflow (public method for nodes to call)
   * This allows nodes to send progress updates without direct coupling to streaming service
   */
  emitStreamingProgress(
    runId: string,
    stepId: string,
    progress: number,
    stepName?: string,
    message?: string,
  ): void {
    this.logger.debug(
      `[Streaming Progress] ${runId}/${stepId}: ${progress}% - ${stepName || stepId}`,
    );
  }

  /**
   * Execute a single step with streaming support
   */
  private async executeStepWithStreaming(
    state: MathRecommendationState,
    stepId: string,
    executeFn: () => Promise<void>,
    streamingCallbacks?: {
      onStepProgress?: (
        stepId: string,
        progress: number,
        message?: string,
      ) => void;
      onStepComplete?: (stepId: string, result: any) => void;
      onLLMChunk?: (stepId: string, chunk: string) => void;
      onError?: (stepId: string, error: Error) => void;
    },
  ): Promise<void> {
    const startTime = Date.now();
    state.currentStep = stepId;
    state.executionMetrics.stepStartTimes![stepId] = new Date().toISOString();

    try {
      // Emit step started event via callback
      streamingCallbacks?.onStepProgress?.(stepId, 0, '步骤开始...');

      await executeFn();
      const duration = Date.now() - startTime;
      state.executionMetrics.stepDurations![stepId] = duration;
      state.completedSteps.push(stepId);
    } catch (error) {
      streamingCallbacks?.onError?.(stepId, error as Error);
      throw error;
    }
  }

  /**
   * Parse similar problems response from LLM
   */
  private parseSimilarProblemsResponse(
    response: string,
    problemId: string,
  ): any {
    try {
      const parsed =
        typeof response === 'string' ? JSON.parse(response) : response;
      return {
        problemId,
        recommendations: {
          basic: parsed.recommendations?.basic || [],
          advanced: parsed.recommendations?.advanced || [],
          challenging: parsed.recommendations?.challenging || [],
        },
        generationMetadata: {
          timestamp: new Date().toISOString(),
          totalGenerated:
            parsed.recommendations?.basic?.length +
              parsed.recommendations?.advanced?.length +
              parsed.recommendations?.challenging?.length || 0,
          qualityMetrics: {
            averageSimilarity: parsed.qualityMetrics?.averageSimilarity || 0.8,
            diversityScore: parsed.qualityMetrics?.diversityScore || 0.7,
            difficultyProgression: true,
          },
        },
      };
    } catch (error) {
      this.logger.error(`Failed to parse similar problems: ${error.message}`);
      return {
        problemId,
        recommendations: { basic: [], advanced: [], challenging: [] },
        generationMetadata: {
          timestamp: new Date().toISOString(),
          totalGenerated: 0,
          qualityMetrics: {
            averageSimilarity: 0.8,
            diversityScore: 0.7,
            difficultyProgression: true,
          },
        },
      };
    }
  }

  /**
   * Parse variant problems response from LLM
   */
  private parseVariantProblemsResponse(
    response: string,
    problemId: string,
  ): any {
    try {
      const parsed =
        typeof response === 'string' ? JSON.parse(response) : response;
      return {
        problemId,
        variants: parsed.variants || [],
        generationMetadata: {
          timestamp: new Date().toISOString(),
          variantTypes: parsed.variantTypes || {
            single_choice: 3,
            multiple_choice: 2,
            fill_blank: 2,
          },
          innovationScore: parsed.innovationScore || 0.75,
        },
      };
    } catch (error) {
      this.logger.error(`Failed to parse variant problems: ${error.message}`);
      return {
        problemId,
        variants: [],
        generationMetadata: {
          timestamp: new Date().toISOString(),
          variantTypes: {},
          innovationScore: 0.75,
        },
      };
    }
  }

  /**
   * Resume a workflow after human review
   */
  async resumeWorkflow(
    runId: string,
    resumeData: Partial<MathRecommendationState>,
  ): Promise<MathRecommendationState> {
    const state = this.activeWorkflows.get(runId);
    if (!state) {
      throw new Error(`Workflow ${runId} not found`);
    }

    // Update state with resume data
    const updatedState = { ...state, ...resumeData };
    this.activeWorkflows.set(runId, updatedState);

    try {
      // Continue workflow execution
      await this.runWorkflow(updatedState);

      // Get final state
      const finalState = this.activeWorkflows.get(runId);
      if (!finalState) {
        throw new Error('Workflow state lost during execution');
      }

      return finalState;
    } catch (error) {
      this.logger.error(`Failed to resume workflow ${runId}:`, error);
      throw error;
    }
  }

  /**
   * Submit human review for a workflow
   */
  async submitHumanReview(
    runId: string,
    reviewResponse: {
      approved: boolean;
      feedback?: string;
      modifications?: any;
    },
  ): Promise<MathRecommendationState> {
    const state = this.activeWorkflows.get(runId);
    if (!state) {
      throw new Error(`Workflow ${runId} not found`);
    }

    // Update state with human review response
    state.humanReviewCompleted = true;
    state.humanReviewResult = reviewResponse;
    state.humanReviewFeedback = reviewResponse.feedback;

    // Resume workflow after review
    return this.resumeWorkflow(runId, {
      humanReviewCompleted: true,
      humanReviewRequired: false,
      humanReviewResult: reviewResponse,
    });
  }

  /**
   * Get execution status for a workflow
   */
  getExecutionStatus(runId: string): WorkflowExecutionStatus | undefined {
    const state = this.activeWorkflows.get(runId);
    if (!state) {
      return undefined;
    }

    const status = this.determineStatus(state);
    return {
      runId: state.runId,
      status,
      progress: this.calculateProgress(state),
      currentStep: state.currentStep,
      estimatedCompletion: this.estimateCompletion(state),
      startedAt: state.executionMetrics.startTime || new Date().toISOString(),
      lastUpdated: new Date().toISOString(),
      canResume: !state.humanReviewCompleted,
    };
  }

  /**
   * Get visualization data for a workflow
   */
  getVisualizationData(runId: string): WorkflowVisualizationData | undefined {
    const state = this.activeWorkflows.get(runId);
    if (!state) {
      return undefined;
    }

    const visData = this.buildVisualization(state);
    return visData;
  }

  /**
   * Clean up a completed workflow
   */
  async cleanupWorkflow(runId: string): Promise<void> {
    this.activeWorkflows.delete(runId);
    this.logger.log(`Cleaned up workflow ${runId}`);
  }

  /**
   * Run the main workflow logic
   */
  private async runWorkflow(state: MathRecommendationState): Promise<void> {
    let currentStep = state.currentStep || 'start';

    while (
      currentStep !== 'end' &&
      currentStep !== 'human_review' &&
      currentStep !== 'error'
    ) {
      const newState = await this.executeStep(state, currentStep);
      const mergedState = { ...state, ...newState };
      this.activeWorkflows.set(state.runId, mergedState);

      // Store completed report
      if (mergedState.finalReport) {
        this.completedReports.set(state.runId, mergedState.finalReport);
      }

      // Handle routing result which can be string or string[]
      let nextStep = newState.currentStep || currentStep;
      if (Array.isArray(nextStep)) {
        nextStep = nextStep[0]; // Take first route for simplicity
      }

      currentStep = nextStep;
      state.currentStep = currentStep;
    }
  }

  /**
   * Execute a single workflow step
   */
  private async executeStep(
    state: MathRecommendationState,
    stepName: string,
  ): Promise<Partial<MathRecommendationState>> {
    const stepId = stepName;
    const startTime = new Date().toISOString();
    this.logger.log(`Executing step: ${stepName}`);

    // Update step start time
    if (!state.executionMetrics.stepStartTimes) {
      state.executionMetrics.stepStartTimes = {};
    }
    state.executionMetrics.stepStartTimes[stepId] = startTime;

    let result: Partial<MathRecommendationState> = {};

    try {
      switch (stepName) {
        case 'start':
        case 'analyze-problem': {
          result = await this.analyzeNode.execute(state);
          const routeResult = this.dynamicRouting.routeAfterAnalysis(state);
          result.currentStep = Array.isArray(routeResult)
            ? routeResult[0]
            : routeResult;
          break;
        }

        case 'filter-constraints': {
          result = await this.filterConstraintsNode.execute(state);
          const routeResult = this.dynamicRouting.routeAfterConstraints(state);
          result.currentStep = Array.isArray(routeResult)
            ? routeResult[0]
            : routeResult;
          break;
        }

        case 'quality-assessment': {
          result = await this.qualityAssessmentNode.execute(state);
          const routeResult = this.dynamicRouting.routeForHumanReview(state);
          result.currentStep = Array.isArray(routeResult)
            ? routeResult[0]
            : routeResult;
          break;
        }

        case 'generate-similar': {
          result = await this.similarProblemsNode.execute(state);
          // After similar problems, check if we should do variants or report
          result.currentStep = 'generate-variants';
          break;
        }

        case 'generate-variants': {
          result = await this.variantProblemsNode.execute(state);
          // After variants, do quality assessment
          result.currentStep = 'quality-assessment';
          break;
        }

        case 'format-report': {
          result = await this.formatReportNode.execute(state);
          result.currentStep = 'end';
          break;
        }

        case 'human_review': {
          result.humanReviewRequired = true;
          result.currentStep = 'human_review';
          break;
        }

        case 'error': {
          result.currentStep = 'error';
          break;
        }

        default: {
          this.logger.warn(`Unknown step: ${stepName}`);
          result.currentStep = 'error';
        }
      }

      return result;
    } catch (error) {
      this.logger.error(`Step ${stepName} failed:`, error);

      const workflowError: WorkflowError = {
        stepId: stepName,
        errorType: 'unknown',
        errorMessage: error.message,
        stackTrace: error.stack,
        retryCount: 0,
        timestamp: new Date().toISOString(),
        context: { stepName, state: JSON.stringify(state) },
      };

      return {
        currentStep: 'error',
        lastError: workflowError,
        errorHistory: [...(state.errorHistory || []), workflowError],
      };
    }
  }

  /**
   * Determine workflow status from state
   */
  private determineStatus(
    state: MathRecommendationState,
  ): WorkflowExecutionStatus['status'] {
    if (state.currentStep === 'end' && state.finalReport) {
      return 'completed';
    }
    if (state.currentStep === 'human_review' && state.humanReviewRequired) {
      return 'paused';
    }
    if (state.currentStep === 'error') {
      return 'failed';
    }
    return 'running';
  }

  /**
   * Calculate workflow progress percentage
   */
  private calculateProgress(state: MathRecommendationState): number {
    const totalSteps = 6; // analyze, constraints, similar, variants, quality, report
    const completedSteps = state.completedSteps?.length || 0;
    return Math.round((completedSteps / totalSteps) * 100);
  }

  /**
   * Estimate completion time based on current progress
   */
  private estimateCompletion(
    state: MathRecommendationState,
  ): string | undefined {
    const progress = this.calculateProgress(state);
    if (progress === 0 || progress === 100) {
      return undefined;
    }

    const startTime =
      state.executionMetrics.startTime || new Date().toISOString();
    const elapsed = Date.now() - new Date(startTime).getTime();
    const remaining = (elapsed / progress) * (100 - progress);
    return new Date(Date.now() + remaining).toISOString();
  }

  /**
   * Build visualization data from state
   */
  private buildVisualization(
    state: MathRecommendationState,
  ): WorkflowVisualizationData {
    const nodes = [
      {
        id: 'start',
        name: 'Start',
        type: 'analysis' as const,
        status: 'completed' as const,
      },
      {
        id: 'analyze-problem',
        name: 'Analyze Problem',
        type: 'analysis' as const,
        status: this.getNodeStatus(state, 'analyze-problem'),
      },
      {
        id: 'filter-constraints',
        name: 'Filter Constraints',
        type: 'generation' as const,
        status: this.getNodeStatus(state, 'filter-constraints'),
      },
      {
        id: 'generate-similar',
        name: 'Generate Similar',
        type: 'generation' as const,
        status: this.getNodeStatus(state, 'generate-similar'),
      },
      {
        id: 'generate-variants',
        name: 'Generate Variants',
        type: 'generation' as const,
        status: this.getNodeStatus(state, 'generate-variants'),
      },
      {
        id: 'quality-assessment',
        name: 'Quality Assessment',
        type: 'validation' as const,
        status: this.getNodeStatus(state, 'quality-assessment'),
      },
      {
        id: 'format-report',
        name: 'Format Report',
        type: 'generation' as const,
        status: this.getNodeStatus(state, 'format-report'),
      },
    ];

    const edges = [
      { from: 'start', to: 'analyze-problem', traversed: true },
      {
        from: 'analyze-problem',
        to: 'filter-constraints',
        traversed: state.completedSteps.includes('filter-constraints'),
      },
      {
        from: 'filter-constraints',
        to: 'generate-similar',
        traversed: state.completedSteps.includes('generate-similar'),
      },
      {
        from: 'generate-similar',
        to: 'generate-variants',
        traversed: state.completedSteps.includes('generate-variants'),
      },
      {
        from: 'generate-variants',
        to: 'quality-assessment',
        traversed: state.completedSteps.includes('quality-assessment'),
      },
      {
        from: 'quality-assessment',
        to: 'format-report',
        traversed: state.completedSteps.includes('format-report'),
      },
    ];

    return {
      nodes,
      edges,
      executionPath: state.completedSteps,
      currentNode: state.currentStep,
      currentStep: state.currentStep,
      overallStatus: this.determineVisualizationStatus(state),
    };
  }

  /**
   * Get node status for visualization
   */
  private getNodeStatus(
    state: MathRecommendationState,
    nodeId: string,
  ): 'pending' | 'running' | 'completed' | 'error' | 'skipped' {
    if (state.currentStep === nodeId) {
      return 'running';
    }
    if (state.completedSteps?.includes(nodeId)) {
      return 'completed';
    }
    return 'pending';
  }

  /**
   * Get workflow state by runId
   */
  getWorkflowState(runId: string): MathRecommendationState | undefined {
    return this.activeWorkflows.get(runId);
  }

  /**
   * Get workflow history for a problem
   */
  async getWorkflowHistory(
    problemId: string,
    limit: number = 10,
    offset: number = 0,
  ): Promise<{
    executions: MathRecommendationState[];
    total: number;
  }> {
    // Get all workflows for this problem
    const allWorkflows = Array.from(this.activeWorkflows.values()).filter(
      (w) => w.problemId === problemId,
    );

    // Apply pagination
    const executions = allWorkflows.slice(offset, offset + limit);

    return {
      executions,
      total: allWorkflows.length,
    };
  }

  /**
   * Cancel a running workflow
   */
  async cancelWorkflow(runId: string): Promise<void> {
    const state = this.activeWorkflows.get(runId);
    if (!state) {
      throw new Error(`Workflow ${runId} not found`);
    }

    // Mark as cancelled
    state.workflowStatus = 'cancelled';
    state.currentStep = 'cancelled';

    this.logger.log(`Cancelled workflow ${runId}`);
  }

  /**
   * Retry a failed workflow step
   */
  async retryStep(
    runId: string,
    stepId: string,
  ): Promise<MathRecommendationState> {
    const state = this.activeWorkflows.get(runId);
    if (!state) {
      throw new Error(`Workflow ${runId} not found`);
    }

    // Clear error for this step if exists
    if (state.lastError?.stepId === stepId) {
      state.lastError = undefined;
    }

    // Execute the step
    const result = await this.executeStep(state, stepId);
    const mergedState = { ...state, ...result };
    this.activeWorkflows.set(runId, mergedState);

    // Continue workflow
    await this.runWorkflow(mergedState);

    return this.activeWorkflows.get(runId)!;
  }

  /**
   * Browse all recommendations with filtering
   */
  async browseRecommendations(filters: {
    problemType?: string;
    difficulty?: string;
    dateFrom?: string;
    dateTo?: string;
    limit?: number;
    offset?: number;
  }): Promise<{
    total: number;
    recommendations: RecommendationReport[];
  }> {
    const {
      limit = 20,
      offset = 0,
      problemType,
      difficulty,
      dateFrom,
      dateTo,
    } = filters;

    // Get all completed reports
    let reports = Array.from(this.completedReports.values());

    // Apply filters
    if (problemType) {
      // Filter by problem type - would need to parse from problem content
      reports = reports.filter(
        (r) => r.analysis.dimensions?.problemType?.mainType === problemType,
      );
    }

    if (difficulty) {
      // Filter by difficulty
      const diffLevel = parseInt(difficulty);
      reports = reports.filter(
        (r) => r.analysis?.dimensions?.difficulty?.overallLevel === diffLevel,
      );
    }

    if (dateFrom) {
      reports = reports.filter(
        (r) => r.executionMetadata.startTime >= dateFrom,
      );
    }

    if (dateTo) {
      reports = reports.filter((r) => r.executionMetadata.startTime <= dateTo);
    }

    const total = reports.length;
    const recommendations = reports.slice(offset, offset + limit);

    return { total, recommendations };
  }

  /**
   * Determine visualization status from workflow status
   */
  private determineVisualizationStatus(
    state: MathRecommendationState,
  ): 'running' | 'completed' | 'error' | 'paused' {
    if (state.currentStep === 'end' && state.finalReport) {
      return 'completed';
    }
    if (state.currentStep === 'human_review' && state.humanReviewRequired) {
      return 'paused';
    }
    if (state.currentStep === 'error' || state.lastError) {
      return 'error';
    }
    return 'running';
  }
}
