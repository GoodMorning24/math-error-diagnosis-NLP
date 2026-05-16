export interface SolvingStep {
  stepIndex: number;
  name: string;
  description: string;
  linkedKnowledgePointId?: string;
  criticalPitfalls: string[];
}

export interface QuestionPattern {
  _id: string;
  name: string;
  alias: string[];
  definition: string;
  featureStructure: {
    requiredConditions: string[];
    targetUnknown: string[];
  };
  coreKnowledgePoints: string[]; // IDs
  solvingStrategy: SolvingStep[];
  isRecommendationSource: boolean;
  difficultyLevel: number; // 1-5
  examFrequencyWeight: number; // 1-10
  averageScoreValue: number;
}

// --- V5.0 Enums ---

export enum MistakeStatus {
  OPEN = 'OPEN',
  ANALYZING = 'ANALYZING',
  EXPLAINED = 'EXPLAINED',
  ATTEMPTED = 'ATTEMPTED',
  FIXED = 'FIXED',
  MASTERED = 'MASTERED',
  RELAPSE = 'RELAPSE',
  // Legacy
  NEW = 'NEW',
  PENDING_REVIEW = 'PENDING_REVIEW',
  STUCK = 'STUCK'
}

export enum ErrorCategory {
  OBJECTIVE_WRONG = 'OBJECTIVE_WRONG',
  PROCESS_PARTIAL = 'PROCESS_PARTIAL',
  BLANK = 'BLANK'
}

export enum CauseType {
  KNOWLEDGE = 'KNOWLEDGE',
  NON_KNOWLEDGE = 'NON_KNOWLEDGE',
  UNCERTAIN = 'UNCERTAIN'
}

export enum InterventionType {
  STRATEGY = 'STRATEGY',
  PSYCHOLOGY = 'PSYCHOLOGY'
}

export enum IssueTag {
  BUBBLING_ERROR = 'BUBBLING_ERROR',
  ANXIETY = 'ANXIETY',
  TIME_MANAGEMENT = 'TIME_MANAGEMENT'
}

export enum ReviewMode {
  DIRECT = 'DIRECT',
  VARIANT = 'VARIANT',
}

// --- V5.0 Entities ---

export interface SourceReference {
  examId?: string;
  imageUrl?: string;
  ocrText?: string;
}

export interface MistakeAnalysis {
  errorCategory: ErrorCategory;
  difficultyLevel: number;
  knowledgePoints: string[];
  questionType: string;
  initialCauses: string[];
  verifiedCause: string;
  causeType: CauseType;
  confidence: number;
  isKnowledgeBased: boolean;
}

export interface ReflectionLog {
  version: number;
  content: string;
  userConfirmed: boolean;
  createdAt: string;
}

export interface StudentMistake {
  _id: string;
  studentId: string;
  questionId?: any; // Populated BankQuestion or string
  sourceType: string;
  sourceReference: SourceReference;
  analysis: MistakeAnalysis;
  reflectionLogs: ReflectionLog[];
  status: MistakeStatus;
  errorCount: number;
  lastErrorAt: string;
  fixedAt?: string;
  masteryLevel: number;
  createdAt: string;

  // Legacy fields (optional for backward compact)
  reviewState?: any;
}

export interface TargetAssessment {
  score: number;
  deadline: string;
  feasibilityScore: number;
  status: 'ACTIVE' | 'RISKY' | 'IMPOSSIBLE';
  dailyStudyHours: number;
}

export interface KnowledgeStrategy {
  knowledgePointId: string;
  priority: number;
  strategy: 'FOCUS' | 'MAINTAIN' | 'GIVE_UP';
  estimatedScoreGain: number;
}

export interface MacroPlan {
  target: TargetAssessment;
  timeline: Array<{
    weekNumber: number;
    focusPoints: Array<KnowledgeStrategy & { patternName?: string }>;
    status: string;
  }>;
}

export interface StudentHabitIntervention {
  _id: string;
  studentId: string;
  type: InterventionType;
  issueTag: IssueTag;
  solution: {
    methodName: string;
    affirmationQuote?: string;
  };
  checkInLogs: Array<{
    date: string;
    status: 'COMPLETED' | 'SKIPPED';
  }>;
  evaluation: {
    status: string;
    aiFeedback?: string;
  };
}

export interface DailyReviewTask {
  _id: string;
  studentId: string;
  date: string;
  tasks: Array<{
    mistakeId: string;
    priority: number;
    reason: string;
    mode: ReviewMode;
    status: 'TODO' | 'DONE' | 'SKIPPED';
    variantQuestionId?: string;
    mistake?: StudentMistake;
  }>;
  estimatedScoreImpact: number;
}
