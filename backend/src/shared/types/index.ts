export enum QuestionType {
  CHOICE = 'choice',
  MULTIPLE_CHOICE = 'multiple_choice',
  FILL = 'fill',
  SHORT_ANSWER = 'short_answer',
  ESSAY = 'essay',
  CALCULATION = 'calculation',
}

export const SCHOOL_OPTIONS = [
  '北京市第一中学',
  '北京市第二中学',
  '北京市第三中学',
  '上海市第一中学',
  '上海市第二中学',
  '广州市第一中学',
  '广州市第二中学',
  '深圳市第一中学',
  '深圳市第二中学',
] as const;

export type SchoolOption = (typeof SCHOOL_OPTIONS)[number];

/**
 * 四点坐标格式（从阿里云 OCR 返回）
 * 按顺时针排列：左上、右上、右下、左下
 */
export interface BBoxPoints {
  x: number;
  y: number;
}

export enum RecognitionStatus {
  PENDING = 'pending',
  NORMAL = 'normal',
  ERROR = 'error',
}

export enum RecognitionErrorType {
  FORMULA_ERROR = 'formula_error',
  IMAGE_MISSING = 'image_missing',
  TEXT_MISSING = 'text_missing',
  OTHER = 'other',
}

export enum GradingStatus {
  PENDING = 'pending',
  GRADING = 'grading',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

// 题目扩展元数据（12个存储字段）
export interface QuestionExtension {
  difficultyScore?: number; // ② 难度评分 1-10
  mainType?: string; // ③ 总题型
  subType?: string; // ③ 细分题型
  typeFeatures?: string; // ④ 题型特征
  solutionTemplate?: string; // ⑥ 解题模板与方法
  knowledgePoints?: string[]; // ⑦ 考察知识点
  commonTraps?: string; // ⑨ 易错点/常设陷阱
  testedAbilities?: string[]; // ⑩ 考察能力
  thinkingMethods?: string[]; // ⑪ 思想方法
  errorCauses?: string; // ⑫ 错误原因
  confidenceLevel?: number; // ⑭ 置信度 0-1
  examFrequency?: string; // ⑮ 考题频率
}

// AI分析结果（3个实时计算字段）
export interface QuestionAIAnalysis {
  keyInsight: string; // ⑤ 题眼
  conditionTransform: string; // ⑧ 条件转化
  similarObstacles: string; // ⑬ 设置相似障碍
}

export interface Question {
  id: string;
  number: number;
  type: QuestionType;
  content: string;
  maxScore: number;
  standardAnswer?: string;
  standardLatex?: string;
  scoringCriteria?: string;
  imageUrl?: string;
  recognitionStatus: RecognitionStatus;
  recognitionErrorType?: RecognitionErrorType;
  knowledgePoints?: any[];
  difficulty?: number;
  // Frontend-specific fields for question region editor
  bboxPoints?: BBoxPoints[];
  sliceData?: {
    id: number;
    blob: Blob;
    url: string;
    isCrossPage?: boolean;
    crossPageInfo?: {
      pageIndices: number[];
      firstSlice: any;
      secondSlice: any;
    };
  };
  remark?: string;
  isRecognizing?: boolean;
  recognitionFailed?: boolean;
  extension?: QuestionExtension; // 扩展元数据
}

export interface Exam {
  id: string;
  name: string;
  examDate: Date; // 考试时间
  subject: string;
  grade: string;
  totalScore: number;
  questions: Question[];
  templateConfig?: {
    pages: {
      pageIndex: number;
      sampleImage?: string;
      regions: {
        regionType: 'group' | 'single';
        questionNumbers: number[];
        x: number;
        y: number;
        w: number;
        h: number;
      }[];
    }[];
  };
  createdAt: Date;
  updatedAt: Date;
}

export interface KnowledgePoint {
  id: string;
  name: string;
  parentId: string | null;
  level: number;
  description?: string;
  keywords: string[];
  coreConcepts?: string; // Markdown knowledge summary
  solvingTips?: string; // Markdown solving techniques
  order?: number; // Sorting order
}

export interface BankQuestion {
  id: string;
  content: string;
  type: QuestionType;
  options?: string[];
  answer: string;
  analysis?: string;
  knowledgePoints: string[]; // KP IDs
  difficulty: number;
  categoryTag?: string; // e.g. "题型1"
  source?: {
    year?: number;
    region?: string;
    school?: string;
    examType?: string; // Mock, Final, etc.
    provider?: string; // For third-party integration
  };
  md5: string; // For de-duplication
  createdAt: Date;
  updatedAt: Date;
}

export interface Student {
  id: string;
  studentNumber: string;
  name: string;
  grade?: string;
  class?: string;
  school?: string;
  remark?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface StudentAnswer {
  id: string;
  examId: string;
  studentId: string;
  studentName: string;
  answers: {
    questionId: string;
    content: string; // Standardized LaTeX/Text
    originalImageUrl?: string;
    gradingResults?: any[];
  }[];
  score?: number;
  totalScore?: number;
  status: GradingStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface GradingResult {
  id: string;
  answerId: string;
  questionId: string;
  promptTemplateId: string;
  llmProvider: string;
  llmModel: string;
  score: number;
  feedback: string;
  reasoning?: string;
  stabilityMetrics?: {
    runId: string;
    batchId: string;
    variance?: number;
  };
  isGroundTruth: boolean;
  gradedAt: Date;
}

export interface PromptTemplate {
  id: string;
  templateId: string;
  name: string;
  category: 'extraction' | 'analysis';
  template: string;
  variables: string[];
  defaultProvider?: string;
  isActive: boolean;
  description?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface LLMProviderConfig {
  id: string;
  name: string;
  provider: string;
  model: string;
  apiKey?: string;
  baseUrl?: string;
  parameters?: {
    temperature?: number;
    maxTokens?: number;
    topP?: number;
  };
  isActive: boolean;
  costPer1kInput: number;
  costPer1kOutput: number;
  isVisionCapable: boolean;
  createdAt: Date;
  updatedAt: Date;
}

// Math Problem Recommendation Types
export type ProblemType = '计算' | '证明' | '应用' | '综合';
export type QuestionTypeVariation =
  | 'fillIn'
  | 'singleChoice'
  | 'multipleChoice'
  | 'openEnded';

export interface ProblemAnalysis {
  mathConcepts: string[];
  difficulty: number;
  problemType: ProblemType;
  solutionApproach: string;
  keyFormulas: string[];
  pitfalls: string[];
}

export interface RecommendationLogic {
  targetDifficulty: number;
  difficultyStrategy: '递进式' | '跳跃式';
  typeVariations: QuestionTypeVariation[];
  focusKnowledgePoints: string[];
}

export interface RecommendedProblem {
  content: string;
  answer: string;
  difficulty: number;
  reason: string;
  solution?: string;
}

export interface OptionDetail {
  content: string;
  isCorrect: boolean;
  explanation: string;
}

export interface MultipleChoiceProblem extends RecommendedProblem {
  options: {
    A: OptionDetail;
    B: OptionDetail;
    C: OptionDetail;
    D: OptionDetail;
  };
}

export interface DifficultyRecommendations {
  easier: RecommendedProblem[];
  same: RecommendedProblem[];
  harder: RecommendedProblem[];
}

export interface TypeRecommendations {
  fillIn: RecommendedProblem[];
  singleChoice: RecommendedProblem[];
  multipleChoice: MultipleChoiceProblem[];
  openEnded: RecommendedProblem[];
}

// Exam Analysis Types
export interface AnalysisItem {
  dimension: string;
  content: string;
  order: number;
}

export interface ProviderAnalysis {
  provider: string; // 'deepseek' | 'doubao'
  model: string; // 具体模型名称
  analyzedAt: Date;
  analyses: AnalysisItem[];
  rawResponse?: any;
  duration?: number; // 分析耗时（毫秒）
}

export interface ExamAnalysis {
  id: string;
  examId: string;
  examName: string;
  examDate: Date;
  duration?: number;
  totalScore: number;
  participantCount: number;
  providerAnalyses: ProviderAnalysis[]; // 多个 Provider 的分析结果
  analyses: AnalysisItem[]; // 兼容旧字段：合并后的分析结果
  createdAt: Date;
  updatedAt: Date;
}

export * from './exam-review';
