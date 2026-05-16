import { Question, KnowledgePoint } from '../../../shared/types';

/**
 * Core Analysis Results from the first step
 */
export interface ProblemAnalysis {
  problemId: string;
  originalContent: string;
  dimensions: {
    structure: {
      category: string;
      skeleton: string;
      complexity: number;
    };
    problemType: {
      mainType: string;
      subType: string;
      format: string;
    };
    method: {
      primaryMethods: string[];
      requiredSkills: string[];
      approach: string;
    };
    knowledge: {
      primaryPoints: KnowledgePoint[];
      secondaryPoints: KnowledgePoint[];
      crossDisciplinary: string[];
    };
    difficulty: {
      overallLevel: number; // 1-5 scale
      conceptualDifficulty: number;
      computationalDifficulty: number;
      reasoning: string;
    };
    traps: {
      commonMistakes: string[];
      conceptualTraps: string[];
      calculationPitfalls: string[];
      avoidanceStrategies: string[];
    };
  };
  analysisTimestamp: string;
  qualityScore: number; // 0-1 scale
}

/**
 * Filter Constraints from the second step
 */
export interface FilterConstraints {
  problemId: string;
  constraints: {
    hard: {
      knowledgePoints: string[];
      difficultyRange: [number, number];
      excludeTypes: string[];
      requiredMethods: string[];
    };
    soft: {
      preferredFormats: string[];
      scoringPreferences: Record<string, number>;
      contextSimilarity: number;
    };
    desired: {
      variationTypes: string[];
      difficultyProgression: string;
      educationalGoals: string[];
    };
  };
  generationTimestamp: string;
}

/**
 * Individual Recommended Problem
 */
export interface RecommendedProblem extends Omit<Question, 'id'> {
  id: string;
  generatedContent: string;
  difficultyLevel: 'basic' | 'advanced' | 'challenging';
  variationType?: 'similar' | 'variation';
  specificType?:
    | 'single_choice'
    | 'multiple_choice'
    | 'fill_blank'
    | 'open_ended';
  relationToOriginal: {
    similarity: number; // 0-1 scale
    sharedConcepts: string[];
    differences: string[];
  };
  rationale: string;
  estimatedSolveTime: number; // in minutes
  learningOutcomes: string[];
  solutionHints?: string[];
}

/**
 * Similar Problems from step 3
 */
export interface SimilarProblemsResult {
  problemId: string;
  recommendations: {
    basic: RecommendedProblem[];
    advanced: RecommendedProblem[];
    challenging: RecommendedProblem[];
  };
  generationMetadata: {
    timestamp: string;
    totalGenerated: number;
    qualityMetrics: {
      averageSimilarity: number;
      diversityScore: number;
      difficultyProgression: boolean;
    };
  };
}

/**
 * Variant Problems from step 4
 */
export interface VariantProblemsResult {
  problemId: string;
  variants: RecommendedProblem[];
  generationMetadata: {
    timestamp: string;
    variantTypes: Record<string, number>; // count by type
    innovationScore: number;
  };
}

/**
 * Final Recommendation Report
 */
export interface RecommendationReport {
  problemId: string;
  runId: string;
  originalProblem: Question;
  analysis: ProblemAnalysis;
  constraints: FilterConstraints;
  similarProblems: SimilarProblemsResult;
  variants: VariantProblemsResult;
  executionMetadata: {
    startTime: string;
    endTime: string;
    duration: number; // milliseconds
    stepExecutionTimes: Record<string, number>;
    parallelOptimizationUsed: boolean;
    errorRecoveryUsed: boolean;
  };
  qualityAssurance: {
    humanReviewRequired: boolean;
    humanReviewReason?: string;
    qualityScore: number;
    issues: string[];
  };
}

/**
 * Error context for intelligent error handling
 */
export interface WorkflowError {
  errorId?: string;
  stepId: string;
  errorType:
    | 'content_too_complex'
    | 'insufficient_context'
    | 'generation_failed'
    | 'validation_error'
    | 'timeout'
    | 'unknown';
  errorMessage: string;
  stackTrace?: string;
  retryCount: number;
  timestamp: string;
  context: Record<string, any>;
  recoveryStrategy?:
    | 'retry'
    | 'simplify'
    | 'enrich_context'
    | 'fallback'
    | 'human_intervention'
    | 'simple_retry'
    | 'retry_with_backoff'
    | 'simplify_content'
    | 'use_fallback_model'
    | 'request_human_help'
    | 'skip_and_continue'
    | 'abort_workflow';
  resolved?: boolean;
}

/**
 * Main LangGraph State for Math Problem Recommendation
 */
export interface MathRecommendationState {
  // Input
  problemId: string;
  originalProblem?: Question;

  // Step outputs
  problemAnalysis?: ProblemAnalysis;
  filterConstraints?: FilterConstraints;
  qualityAssessment?: any;
  similarProblems?: SimilarProblemsResult;
  variantProblems?: VariantProblemsResult;
  finalReport?: RecommendationReport;

  // Execution context
  runId: string;
  currentStep?: string;
  completedSteps: string[];

  // Error handling
  lastError?: WorkflowError;
  errorHistory: WorkflowError[];

  // Human review
  humanReviewRequired?: boolean;
  humanReviewCompleted?: boolean;
  humanReviewFeedback?: string;
  humanReviewResult?: any;
  humanReviewReason?: string;
  humanReviewMetadata?: {
    reviewerType: 'auto' | 'teacher' | 'expert';
    startTime: string;
    endTime?: string;
    additionalInstructions?: string;
    requestId?: string;
    status?: string;
    createdAt?: string;
    completedAt?: string;
    reason?: string;
    feedback?: string;
    corrections?: any;
  };

  // Performance tracking
  executionMetrics: {
    startTime?: string;
    stepStartTimes: Record<string, string>;
    stepDurations: Record<string, number>;
    parallelExecutionsUsed: string[];
    sequentialExecutionsUsed?: string[];
  };

  // Dynamic routing context
  routingDecisions: {
    stepId: string;
    decision: string;
    reason: string;
    timestamp: string;
  }[];

  // Recovery and error handling context
  recoveryContext?: any;
  skipReason?: string;
  workflowStatus?: string;
  abortReason?: string;
}

/**
 * Configuration for the LangGraph workflow
 */
export interface WorkflowConfig {
  maxRetries: number;
  timeoutMs: number;
  enableParallelExecution: boolean;
  humanReviewThreshold: number; // quality score threshold
  replanning: boolean;
  debugMode: boolean;
}

/**
 * Node execution result
 */
export interface NodeResult<T = any> {
  success: boolean;
  data?: T;
  error?: WorkflowError;
  metadata: {
    executionTime: number;
    timestamp: string;
    nodeId: string;
  };
}
