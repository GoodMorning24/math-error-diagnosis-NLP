/**
 * Math Problem Recommendation Workflow DTOs
 *
 * Defines data structures for the 4-step recommendation workflow:
 * 1. Analyze original problem
 * 2. Determine recommendation logic
 * 3. Difficulty-based recommendations
 * 4. Type-based variations
 */

/**
 * Step 1 Output: Original Problem Analysis
 */
export interface ProblemAnalysis {
  /** Mathematical concepts involved (e.g., ["二次函数", "配方法"]) */
  mathConcepts: string[];
  /** Difficulty level 1-5 */
  difficulty: number;
  /** Problem type classification */
  problemType: ProblemType;
  /** Solution approach in LaTeX format */
  solutionApproach: string;
  /** Key LaTeX formulas */
  keyFormulas: string[];
  /** Common mistakes students make */
  pitfalls: string[];
}

export type ProblemType =
  | '计算' // Calculation
  | '证明' // Proof
  | '应用' // Application
  | '综合'; // Comprehensive

/**
 * Step 2 Output: Recommendation Logic
 */
export interface RecommendationLogic {
  /** Target difficulty (original problem difficulty) */
  targetDifficulty: number;
  /** Strategy for difficulty progression */
  difficultyStrategy: '递进式' | '跳跃式';
  /** Question types to generate */
  typeVariations: QuestionTypeVariation[];
  /** Key knowledge points to reinforce */
  focusKnowledgePoints: string[];
}

export type QuestionTypeVariation =
  | 'fillIn'
  | 'singleChoice'
  | 'multipleChoice'
  | 'openEnded';

/**
 * Step 3 Output: Difficulty-based Recommendations
 */
export interface DifficultyRecommendations {
  /** Easier problems (2-3 problems) */
  easier: RecommendedProblem[];
  /** Same difficulty problems (3-5 problems) */
  same: RecommendedProblem[];
  /** Harder problems (2-3 problems) */
  harder: RecommendedProblem[];
}

/**
 * Step 4 Output: Type-based Recommendations
 */
export interface TypeRecommendations {
  /** Fill-in-the-blank variations (2-3 problems) */
  fillIn: RecommendedProblem[];
  /** Single choice variations (2-3 problems) */
  singleChoice: RecommendedProblem[];
  /** Multiple choice variations with distractor analysis (2-3 problems) */
  multipleChoice: MultipleChoiceProblem[];
  /** Open-ended/essay variations (2-3 problems) */
  openEnded: RecommendedProblem[];
}

/**
 * Base recommended problem structure
 */
export interface RecommendedProblem {
  /** Problem content in LaTeX format */
  content: string;
  /** Standard answer in LaTeX format */
  answer: string;
  /** Difficulty level 1-5 */
  difficulty: number;
  /** Why this problem is recommended */
  reason: string;
  /** Optional: Detailed solution/analysis */
  solution?: string;
}

/**
 * Extended problem for multiple choice with option analysis
 */
export interface MultipleChoiceProblem extends RecommendedProblem {
  /** Multiple choice options with analysis */
  options: {
    A: OptionDetail;
    B: OptionDetail;
    C: OptionDetail;
    D: OptionDetail;
  };
}

export interface OptionDetail {
  /** Option content in LaTeX format */
  content: string;
  /** Whether this is the correct answer */
  isCorrect: boolean;
  /** Explanation for why this option is correct/incorrect */
  explanation: string;
}

/**
 * Input DTO for recommendation workflow
 */
export interface RecommendProblemsDto {
  /** Bank question ID to analyze */
  problemId: string;
  /** Optional: Override default model */
  model?: string;
  /** Optional: Override default provider */
  provider?: string;
  /** Optional: Specific variations to generate */
  variations?: QuestionTypeVariation[];
}

/**
 * Output DTO for complete workflow result
 */
export interface RecommendationResult {
  /** Original problem that was analyzed */
  originalProblem: {
    id: string;
    content: string;
    answer: string;
    type: string;
    difficulty: number;
  };
  /** Step 1: Problem analysis */
  analysis: ProblemAnalysis;
  /** Step 2: Recommendation logic */
  logic: RecommendationLogic;
  /** Step 3: Difficulty recommendations */
  difficulty: DifficultyRecommendations;
  /** Step 4: Type variations */
  types: TypeRecommendations;
  /** Metadata */
  metadata: {
    generatedAt: string;
    model: string;
    provider: string;
    totalProblems: number;
  };
}

/**
 * Workflow step definition
 */
export interface WorkflowStep {
  /** Step identifier */
  step: string;
  /** Prompt template ID from MongoDB */
  prompt: string;
  /** Input variable paths (e.g., ['original.content', 'analysis.mathConcepts']) */
  input: string[];
  /** Output path for storing results (e.g., 'analysis.mathConcepts') */
  outputKey: string;
  /** Optional: Override default model */
  model?: string;
  /** Optional: Step dependencies for topological sort */
  dependsOn?: string[];
}

/**
 * Complete workflow definition
 */
export interface WorkflowDefinition {
  /** Workflow intent identifier */
  intent: string;
  /** Workflow display name */
  name: string;
  /** Ordered workflow steps */
  steps: WorkflowStep[];
}

/**
 * Workflow execution context
 */
export interface WorkflowContext {
  /** Collected data from all steps */
  data: Record<string, any>;
  /** Execution metadata */
  metadata: {
    startedAt: Date;
    completedSteps: string[];
    errors: Array<{
      step: string;
      error: string;
      timestamp: Date;
    }>;
  };
}
