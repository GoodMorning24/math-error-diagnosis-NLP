import { Injectable, Logger } from '@nestjs/common';
import {
  MathRecommendationState,
  WorkflowVisualizationData,
  WorkflowExecutionStatus,
} from '../types';

/**
 * Service for generating workflow visualization data and tracking execution state
 * Provides real-time workflow monitoring and debugging capabilities
 */
@Injectable()
export class WorkflowVisualizationService {
  private readonly logger = new Logger(WorkflowVisualizationService.name);
  private activeWorkflows = new Map<string, WorkflowExecutionStatus>();
  private visualizationData = new Map<string, WorkflowVisualizationData>();

  /**
   * Initialize workflow visualization tracking
   */
  initializeVisualization(
    state: MathRecommendationState,
  ): WorkflowVisualizationData {
    const vizData: WorkflowVisualizationData = {
      nodes: this.createWorkflowNodes(),
      edges: this.createWorkflowEdges(),
      executionPath: [],
      overallStatus: 'running',
    };

    this.visualizationData.set(state.runId, vizData);

    // Initialize execution status
    const executionStatus: WorkflowExecutionStatus = {
      runId: state.runId,
      status: 'initializing',
      progress: 0,
      startedAt: new Date().toISOString(),
      lastUpdated: new Date().toISOString(),
      canResume: true,
    };

    this.activeWorkflows.set(state.runId, executionStatus);

    this.logger.log(`Initialized workflow visualization for ${state.runId}`);
    return vizData;
  }

  /**
   * Update workflow visualization based on current state
   */
  updateVisualization(
    state: MathRecommendationState,
  ): WorkflowVisualizationData {
    const existing = this.visualizationData.get(state.runId);
    if (!existing) {
      return this.initializeVisualization(state);
    }

    // Update node statuses
    this.updateNodeStatuses(existing, state);

    // Update execution path
    this.updateExecutionPath(existing, state);

    // Update edge traversal
    this.updateEdgeTraversal(existing, state);

    // Update overall status
    existing.overallStatus = this.determineOverallStatus(state);
    existing.currentNode = state.currentStep;

    // Update execution status
    this.updateExecutionStatus(state);

    this.visualizationData.set(state.runId, existing);

    this.logger.debug(
      `Updated visualization for ${state.runId}: ${existing.overallStatus}`,
    );
    return existing;
  }

  /**
   * Get current visualization data
   */
  getVisualizationData(runId: string): WorkflowVisualizationData | undefined {
    return this.visualizationData.get(runId);
  }

  /**
   * Get workflow execution status
   */
  getExecutionStatus(runId: string): WorkflowExecutionStatus | undefined {
    return this.activeWorkflows.get(runId);
  }

  /**
   * Get all active workflows
   */
  getActiveWorkflows(): WorkflowExecutionStatus[] {
    return Array.from(this.activeWorkflows.values());
  }

  /**
   * Generate execution summary report
   */
  generateExecutionSummary(runId: string): any {
    const vizData = this.visualizationData.get(runId);
    const status = this.activeWorkflows.get(runId);

    if (!vizData || !status) {
      return null;
    }

    const completedNodes = vizData.nodes.filter(
      (n) => n.status === 'completed',
    );
    const errorNodes = vizData.nodes.filter((n) => n.status === 'error');
    const skippedNodes = vizData.nodes.filter((n) => n.status === 'skipped');

    return {
      runId,
      overallStatus: vizData.overallStatus,
      progress: status.progress,
      duration: status.startedAt
        ? new Date().getTime() - new Date(status.startedAt).getTime()
        : 0,
      nodesCompleted: completedNodes.length,
      nodesError: errorNodes.length,
      nodesSkipped: skippedNodes.length,
      executionPath: vizData.executionPath,
      performance: this.calculatePerformanceMetrics(vizData),
    };
  }

  /**
   * Create initial workflow nodes
   */
  private createWorkflowNodes() {
    return [
      {
        id: 'analyze-problem',
        name: 'Problem Analysis',
        type: 'analysis' as const,
        status: 'pending' as const,
      },
      {
        id: 'filter-constraints',
        name: 'Generate Constraints',
        type: 'generation' as const,
        status: 'pending' as const,
      },
      {
        id: 'quality-check',
        name: 'Quality Assessment',
        type: 'validation' as const,
        status: 'pending' as const,
      },
      {
        id: 'parallel-decision',
        name: 'Parallel Decision',
        type: 'routing' as const,
        status: 'pending' as const,
      },
      {
        id: 'generate-similar',
        name: 'Similar Problems',
        type: 'generation' as const,
        status: 'pending' as const,
      },
      {
        id: 'generate-variants',
        name: 'Variant Problems',
        type: 'generation' as const,
        status: 'pending' as const,
      },
      {
        id: 'human-review',
        name: 'Human Review',
        type: 'human' as const,
        status: 'pending' as const,
      },
      {
        id: 'format-report',
        name: 'Format Report',
        type: 'generation' as const,
        status: 'pending' as const,
      },
    ];
  }

  /**
   * Create workflow edges
   */
  private createWorkflowEdges() {
    return [
      { from: 'analyze-problem', to: 'filter-constraints', traversed: false },
      { from: 'filter-constraints', to: 'quality-check', traversed: false },
      { from: 'quality-check', to: 'parallel-decision', traversed: false },
      {
        from: 'quality-check',
        to: 'human-review',
        condition: 'quality_review_required',
        traversed: false,
      },
      {
        from: 'parallel-decision',
        to: 'generate-similar',
        condition: 'parallel_execution',
        traversed: false,
      },
      {
        from: 'parallel-decision',
        to: 'generate-variants',
        condition: 'parallel_execution',
        traversed: false,
      },
      {
        from: 'parallel-decision',
        to: 'generate-similar',
        condition: 'sequential_execution',
        traversed: false,
      },
      {
        from: 'generate-similar',
        to: 'generate-variants',
        condition: 'sequential_execution',
        traversed: false,
      },
      {
        from: 'generate-similar',
        to: 'format-report',
        condition: 'parallel_complete',
        traversed: false,
      },
      { from: 'generate-variants', to: 'format-report', traversed: false },
      { from: 'human-review', to: 'format-report', traversed: false },
    ];
  }

  /**
   * Update node statuses based on workflow state
   */
  private updateNodeStatuses(
    vizData: WorkflowVisualizationData,
    state: MathRecommendationState,
  ) {
    // Update completed steps
    state.completedSteps.forEach((stepId) => {
      const node = vizData.nodes.find(
        (n) => n.id === stepId || stepId.startsWith(n.id),
      );
      if (node && node.status !== 'completed') {
        node.status = stepId.includes('skipped') ? 'skipped' : 'completed';
        node.endTime = new Date().toISOString();

        if (state.executionMetrics.stepDurations[stepId]) {
          node.duration = state.executionMetrics.stepDurations[stepId];
        }
      }
    });

    // Update current step
    if (state.currentStep) {
      const currentNode = vizData.nodes.find((n) => n.id === state.currentStep);
      if (currentNode && currentNode.status === 'pending') {
        currentNode.status = 'running';
        currentNode.startTime = new Date().toISOString();
      }
    }

    // Update error steps
    state.errorHistory.forEach((error) => {
      const node = vizData.nodes.find((n) => n.id === error.stepId);
      if (node) {
        if (
          error.recoveryStrategy &&
          error.recoveryStrategy !== 'abort_workflow'
        ) {
          // Recoverable error - keep as running but add error metadata
          node.metadata = {
            ...node.metadata,
            lastError: error.errorMessage,
            retryCount: error.retryCount,
          };
        } else {
          // Unrecoverable error
          node.status = 'error';
          node.errorMessage = error.errorMessage;
          node.endTime = error.timestamp;
        }
      }
    });

    // Update human review status
    if (state.humanReviewRequired) {
      const humanNode = vizData.nodes.find((n) => n.id === 'human-review');
      if (humanNode) {
        humanNode.status =
          state.currentStep === 'human-review-pending' ? 'running' : 'pending';
        if (state.humanReviewReason) {
          humanNode.metadata = {
            ...humanNode.metadata,
            reviewReason: state.humanReviewReason,
          };
        }
      }
    }
  }

  /**
   * Update execution path
   */
  private updateExecutionPath(
    vizData: WorkflowVisualizationData,
    state: MathRecommendationState,
  ) {
    // Add completed steps to execution path
    state.completedSteps.forEach((stepId) => {
      if (!vizData.executionPath.includes(stepId)) {
        vizData.executionPath.push(stepId);
      }
    });

    // Add routing decisions
    if (state.routingDecisions) {
      state.routingDecisions.forEach((decision) => {
        const pathItem = `${decision.stepId}:${decision.decision}`;
        if (!vizData.executionPath.includes(pathItem)) {
          vizData.executionPath.push(pathItem);
        }
      });
    }
  }

  /**
   * Update edge traversal based on execution path
   */
  private updateEdgeTraversal(
    vizData: WorkflowVisualizationData,
    state: MathRecommendationState,
  ) {
    // Mark edges as traversed based on completed steps
    for (let i = 1; i < vizData.executionPath.length; i++) {
      const from = vizData.executionPath[i - 1];
      const to = vizData.executionPath[i];

      const edge = vizData.edges.find((e) => e.from === from && e.to === to);
      if (edge && !edge.traversed) {
        edge.traversed = true;
        edge.timestamp = new Date().toISOString();
      }
    }

    // Handle parallel execution edges
    if (state.executionMetrics.parallelExecutionsUsed?.length > 0) {
      const parallelEdges = vizData.edges.filter(
        (e) =>
          e.condition === 'parallel_execution' &&
          state.executionMetrics.parallelExecutionsUsed.some(
            (step) => e.to === step,
          ),
      );

      parallelEdges.forEach((edge) => {
        edge.traversed = true;
        edge.timestamp = edge.timestamp || new Date().toISOString();
      });
    }
  }

  /**
   * Determine overall workflow status
   */
  private determineOverallStatus(
    state: MathRecommendationState,
  ): 'running' | 'completed' | 'error' | 'paused' {
    if (state.currentStep === 'human-review-pending') {
      return 'paused';
    }

    if (
      state.lastError &&
      state.lastError.recoveryStrategy === 'abort_workflow'
    ) {
      return 'error';
    }

    if (state.finalReport) {
      return 'completed';
    }

    return 'running';
  }

  /**
   * Update execution status
   */
  private updateExecutionStatus(state: MathRecommendationState) {
    const status = this.activeWorkflows.get(state.runId);
    if (!status) return;

    // Calculate progress
    const totalSteps = 8; // Total expected steps
    const completedSteps = state.completedSteps.length;
    status.progress = Math.min(100, (completedSteps / totalSteps) * 100);

    // Update status
    if (state.currentStep === 'human-review-pending') {
      status.status = 'paused';
    } else if (state.finalReport) {
      status.status = 'completed';
    } else if (state.lastError?.recoveryStrategy === 'abort_workflow') {
      status.status = 'failed';
      status.errorSummary = state.lastError.errorMessage;
    } else {
      status.status = 'running';
    }

    status.currentStep = state.currentStep;
    status.lastUpdated = new Date().toISOString();

    // Estimate completion time
    if (status.status === 'running' && status.progress > 10) {
      const elapsed =
        new Date().getTime() - new Date(status.startedAt).getTime();
      const estimatedTotal = elapsed / (status.progress / 100);
      const remaining = estimatedTotal - elapsed;
      status.estimatedCompletion = new Date(
        Date.now() + remaining,
      ).toISOString();
    }
  }

  /**
   * Calculate performance metrics
   */
  private calculatePerformanceMetrics(vizData: WorkflowVisualizationData) {
    const completedNodes = vizData.nodes.filter(
      (n) => n.status === 'completed' && n.duration,
    );

    if (completedNodes.length === 0) {
      return {
        totalExecutionTime: 0,
        averageStepTime: 0,
        parallelEfficiency: 0,
      };
    }

    const totalExecutionTime = completedNodes.reduce(
      (sum, node) => sum + (node.duration || 0),
      0,
    );
    const averageStepTime = totalExecutionTime / completedNodes.length;

    // Calculate parallel efficiency (theoretical sequential time vs actual time)
    const parallelNodes = completedNodes.filter(
      (n) => n.id === 'generate-similar' || n.id === 'generate-variants',
    );

    let parallelEfficiency = 0;
    if (parallelNodes.length === 2) {
      const sequentialTime = parallelNodes.reduce(
        (sum, n) => sum + (n.duration || 0),
        0,
      );
      const actualParallelTime = Math.max(
        ...parallelNodes.map((n) => n.duration || 0),
      );
      parallelEfficiency =
        actualParallelTime > 0
          ? ((sequentialTime - actualParallelTime) / sequentialTime) * 100
          : 0;
    }

    return {
      totalExecutionTime,
      averageStepTime,
      parallelEfficiency: Math.round(parallelEfficiency),
    };
  }

  /**
   * Clean up completed workflows
   */
  cleanupWorkflow(runId: string) {
    this.visualizationData.delete(runId);
    this.activeWorkflows.delete(runId);
    this.logger.log(`Cleaned up workflow visualization data for ${runId}`);
  }

  /**
   * Get workflow statistics for monitoring
   */
  getWorkflowStatistics() {
    const statuses = Array.from(this.activeWorkflows.values());

    return {
      totalWorkflows: statuses.length,
      statusBreakdown: statuses.reduce(
        (acc, status) => {
          acc[status.status] = (acc[status.status] || 0) + 1;
          return acc;
        },
        {} as Record<string, number>,
      ),
      averageProgress:
        statuses.length > 0
          ? statuses.reduce((sum, s) => sum + s.progress, 0) / statuses.length
          : 0,
    };
  }
}
