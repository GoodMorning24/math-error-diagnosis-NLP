import {
  MathRecommendationState,
  WorkflowError,
  NodeResult,
} from './workflow-state.types';

/**
 * LangGraph Node Function Signature
 */
export type LangGraphNodeFunction<TInput = any, TOutput = any> = (
  state: MathRecommendationState,
  config?: NodeConfig,
) => Promise<Partial<MathRecommendationState>>;

/**
 * Conditional Edge Function Signature
 */
export type ConditionalEdgeFunction = (
  state: MathRecommendationState,
) => string | string[];

/**
 * Configuration for individual nodes
 */
export interface NodeConfig {
  nodeId: string;
  maxRetries?: number;
  timeoutMs?: number;
  temperature?: number;
  maxTokens?: number;
  model?: string;
  enableCaching?: boolean;
  metadata?: Record<string, any>;
}

/**
 * Graph execution configuration
 */
export interface GraphExecution {
  checkpointer?: any; // LangGraph checkpointer
  configurable?: Record<string, any>;
  recursionLimit?: number;
  debug?: boolean;
}

/**
 * Workflow visualization data
 */
export interface WorkflowVisualizationData {
  nodes: {
    id: string;
    name: string;
    type: 'analysis' | 'generation' | 'validation' | 'routing' | 'human';
    status: 'pending' | 'running' | 'completed' | 'error' | 'skipped';
    startTime?: string;
    endTime?: string;
    duration?: number;
    errorMessage?: string;
    metadata?: Record<string, any>;
  }[];
  edges: {
    from: string;
    to: string;
    condition?: string;
    traversed: boolean;
    timestamp?: string;
  }[];
  executionPath: string[];
  currentNode?: string;
  currentStep?: string;
  overallStatus: 'running' | 'completed' | 'error' | 'paused';
}

/**
 * Human intervention request
 */
export interface HumanInterventionRequest {
  requestId: string;
  workflowRunId: string;
  stepId: string;
  interventionType: 'review' | 'decision' | 'correction' | 'approval';
  context: {
    currentState: Partial<MathRecommendationState>;
    reason: string;
    options?: string[];
    requiredFields?: string[];
  };
  createdAt: string;
  urgent: boolean;
  estimatedReviewTime?: number; // minutes
}

/**
 * Human intervention response
 */
export interface HumanInterventionResponse {
  requestId: string;
  approved: boolean;
  feedback?: string;
  corrections?: Record<string, any>;
  selectedOption?: string;
  additionalInstructions?: string;
  respondedAt: string;
  reviewer: string;
}

/**
 * Performance metrics for analysis
 */
export interface PerformanceMetrics {
  workflowId: string;
  runId: string;
  overallDuration: number;
  stepMetrics: {
    stepId: string;
    duration: number;
    retryCount: number;
    cacheHit?: boolean;
    parallelExecution?: boolean;
  }[];
  resourceUsage: {
    totalTokensUsed: number;
    apiCalls: number;
    cacheHits: number;
    cacheMisses: number;
  };
  qualityMetrics: {
    finalQualityScore: number;
    humanReviewRequired: boolean;
    stepQualityScores: Record<string, number>;
  };
  timestamp: string;
}

/**
 * Dynamic routing decision types
 */
export type RoutingDecision =
  | 'standard_analysis'
  | 'deep_analysis'
  | 'computational_variants'
  | 'conceptual_variants'
  | 'skip_step'
  | 'require_human_review'
  | 'retry_with_different_model'
  | 'parallel_generation'
  | 'sequential_generation';

/**
 * Error recovery strategies
 */
export type ErrorRecoveryStrategy =
  | 'simple_retry'
  | 'retry_with_backoff'
  | 'simplify_content'
  | 'enrich_context'
  | 'use_fallback_model'
  | 'request_human_help'
  | 'skip_and_continue'
  | 'abort_workflow';

/**
 * Workflow execution status
 */
export interface WorkflowExecutionStatus {
  runId: string;
  status:
    | 'initializing'
    | 'running'
    | 'paused'
    | 'completed'
    | 'failed'
    | 'cancelled';
  progress: number; // 0-100
  currentStep?: string;
  estimatedCompletion?: string;
  startedAt: string;
  lastUpdated: string;
  errorSummary?: string;
  canResume: boolean;
}

export * from './workflow-state.types';
