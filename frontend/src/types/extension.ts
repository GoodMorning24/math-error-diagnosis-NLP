/**
 * Extension Types
 * Types for difficulty analysis and question extension info
 */

/**
 * Difficulty analysis result
 */
export interface DifficultyAnalysis {
  computationalComplexity: number;  // 计算难度 (1-5)
  knowledgeIntersection: number;     // 知识点交叉程度 (1-5)
  cognitiveLeap: number;             // 思维跳跃性 (1-5)
  stepLength: number;                // 步骤长度 (1-5)
  overallDifficulty: number;         // 总难度 (1-5)
  reasoning: string;                 // 分析说明
  analyzedAt: Date;
  provider: string;
}

/**
 * Question type breakdown
 */
export interface QuestionType {
  mainType: string;
  subType: string;
}

/**
 * Question characteristics
 */
export interface QuestionCharacteristics {
  conditions: string[];
  questions: string[];
}

/**
 * Solution template
 */
export interface SolutionTemplate {
  mainline: string;
  coreTechnique: string;
}

/**
 * Knowledge points breakdown
 */
export interface KnowledgePointsBreakdown {
  core: string[];
  combination: string;
}

/**
 * AI analysis for extension info
 */
export interface AIAnalysis {
  questionEye: string;
  conditionTransform: string;
  similarObstacles: string[];
  analyzedAt: Date;
  provider: string;
}

/**
 * Question extension info
 */
export interface QuestionExtensionInfo {
  // Stored fields (stable)
  questionType: QuestionType;
  characteristics: QuestionCharacteristics;
  solutionTemplate: SolutionTemplate;
  knowledgePoints: KnowledgePointsBreakdown;
  coreTechniques: string[];
  commonPitfalls: string[];
  abilities: string[];
  thinkingMethods: string[];
  errorReasons: string[];

  // AI analysis fields (dynamic)
  aiAnalysis?: AIAnalysis;
}

/**
 * Difficulty analysis by question type (for statistics)
 */
export interface DifficultyByQuestionType {
  questionType: string;
  questionTypeLabel: string;
  totalAttempts: number;
  modelStats: ModelStats[];
}

/**
 * Model statistics for difficulty analysis
 */
export interface ModelStats {
  provider: string;
  providerLabel: string;
  attemptCount: number;
  correctCount: number;
  incorrectCount: number;
  correctnessRate: number;
}
