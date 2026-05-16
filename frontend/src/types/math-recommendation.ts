// Math recommendation workflow types for frontend-backend communication

// Stream event types for real-time workflow updates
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
  HUMAN_REVIEW_REQUIRED = 'human_review_required',
}

export interface StreamEvent {
  type: StreamEventType;
  runId: string;
  problemId: string;
  timestamp: string;
  data: any;
}

export interface StepProgressData {
  stepId: string;
  stepName: string;
  progress: number; // 0-100
  message?: string;
  partialResult?: any;
}

export interface AnalysisUpdateData {
  stepId: string;
  content: string;
  isComplete: boolean;
  metadata?: any;
}

export interface GenerationUpdateData {
  type: 'similar' | 'variant';
  level?: string;
  content: string;
  isComplete: boolean;
}

export interface StreamInfo {
  runId: string;
  problemId: string;
  streamUrl: string;
}

// Basic data types
export interface ExecutionMetrics {
  startTime: string;
  endTime?: string;
  stepStartTimes: Record<string, string>;
  stepDurations: Record<string, number>;
  parallelExecutionsUsed: string[];
}

export interface WorkflowError {
  step: string;
  error: string;
  timestamp: string;
  context?: any;
  resolved?: boolean;
}

export interface RoutingDecision {
  fromStep: string;
  toStep: string;
  condition: string;
  timestamp: string;
  metadata?: any;
}

export interface ProblemAnalysis {
  structure: string;
  problemType: string;
  method: string;
  knowledge: string;
  difficulty: string;
  traps: string;
  analysisTimestamp: string;
}

export interface FilterConstraints {
  hard: string[];
  soft: string[];
  desired: string[];
}

export interface RecommendedProblem {
  id: string;
  title: string;
  content: string;
  difficulty: 'basic' | 'advanced' | 'challenging';
  type: 'single-choice' | 'multiple-choice' | 'fill-blank' | 'open-ended' | 'proof';
  confidence: number;
  reasoning: string;
  metadata?: {
    knowledgePoints: string[];
    estimatedDuration: number;
    source?: string;
  };
}

export interface SimilarRecommendations {
  basic: RecommendedProblem[];
  advanced: RecommendedProblem[];
  challenging: RecommendedProblem[];
}

export interface VariantRecommendations {
  variants: RecommendedProblem[];
}

export interface QualityMetrics {
  relevance: number;
  diversity: number;
  difficulty_appropriateness: number;
  content_quality: number;
  overall_score: number;
}

export interface HumanReviewResult {
  approved: boolean;
  feedback?: string;
  reviewer: string;
  reviewedAt: string;
  modifications?: any;
}

export interface RecommendationReport {
  problemId: string;
  runId: string;
  originalProblem: any;
  analysis: ProblemAnalysis;
  recommendations: {
    similar: SimilarRecommendations;
    variants: VariantRecommendations;
  };
  metadata: {
    generatedAt: string;
    executionTimeMs: number;
    qualityScore: number;
    totalRecommendations: number;
  };
}

// Main state interface
export interface MathRecommendationState {
  problemId: string;
  originalProblem: any;
  runId: string;
  completedSteps: string[];
  errorHistory: WorkflowError[];
  executionMetrics: ExecutionMetrics;
  routingDecisions: RoutingDecision[];
  
  // Step results
  analysisResult?: ProblemAnalysis;
  filterConstraints?: FilterConstraints;
  similarRecommendations?: SimilarRecommendations;
  variantRecommendations?: VariantRecommendations;
  finalReport?: RecommendationReport;
  
  // Quality assessment
  qualityScore?: number;
  qualityMetrics?: QualityMetrics;
  humanReviewRequired?: boolean;
  humanReviewResult?: HumanReviewResult;
}

export interface WorkflowVisualizationData {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  currentStep?: string;
  completedSteps: string[];
  errorSteps: string[];
}

export interface WorkflowNode {
  id: string;
  label: string;
  type: 'analysis' | 'filter' | 'generate' | 'format' | 'quality' | 'review';
  status: 'pending' | 'running' | 'completed' | 'error' | 'skipped';
  startTime?: string;
  endTime?: string;
  duration?: number;
  progress?: number; // Real-time progress percentage (0-100)
  metadata?: any;
}

export interface WorkflowEdge {
  from: string;
  to: string;
  label?: string;
  condition?: string;
  weight?: number;
}

// API Request/Response types
export interface GenerateRecommendationsRequest {
  problemId: string;
  originalProblem: any;
  config?: {
    maxRetries?: number;
    timeoutMs?: number;
    enableParallelExecution?: boolean;
    humanReviewThreshold?: number;
    debugMode?: boolean;
  };
  priority?: 'high' | 'medium' | 'low';
}

export interface SubmitHumanReviewRequest {
  approved: boolean;
  feedback?: string;
  modifications?: any;
}

export interface WorkflowStatusResponse {
  status: 'running' | 'completed' | 'error' | 'waiting_review';
  currentStep?: string;
  progress: number;
  state: MathRecommendationState;
  visualization?: WorkflowVisualizationData;
}

// UI specific types
export interface RecommendationCardData {
  problem: RecommendedProblem;
  isExpanded: boolean;
  isSelected: boolean;
  userFeedback?: {
    useful: boolean;
    comment?: string;
  };
}

export interface WorkflowStepStatus {
  id: string;
  name: string;
  status: 'pending' | 'running' | 'completed' | 'error';
  progress: number;
  startTime?: Date;
  endTime?: Date;
  duration?: number;
  error?: string;
  currentMessage?: string;
}

export interface RecommendationFilters {
  difficulty?: ('basic' | 'advanced' | 'challenging')[];
  type?: ('single-choice' | 'multiple-choice' | 'fill-blank' | 'open-ended' | 'proof')[];
  minConfidence?: number;
  knowledgePoints?: string[];
}

export interface RecommendationSortOptions {
  field: 'confidence' | 'difficulty' | 'type' | 'created_at';
  direction: 'asc' | 'desc';
}