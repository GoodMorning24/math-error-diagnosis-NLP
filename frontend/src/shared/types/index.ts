export enum QuestionType {
  CHOICE = 'choice',
  MULTIPLE_CHOICE = 'multiple_choice',
  FILL = 'fill',
  SHORT_ANSWER = 'short_answer',
  ESSAY = 'essay',
  CALCULATION = 'calculation',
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

export interface BBoxPoints {
  x: number;
  y: number;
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
  knowledgePoints?: (string | { _id: string; id: string; name: string })[];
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
}

export interface Exam {
  id: string;
  name: string;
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
  coreConcepts?: string;
  solvingTips?: string;
  order?: number;
}

export interface BankQuestion {
  id: string;
  content: string;
  type: QuestionType;
  options?: string[];
  answer: string;
  analysis?: string;
  knowledgePoints: string[];
  difficulty: number;
  categoryTag?: string;
  source?: {
    year?: number;
    region?: string;
    school?: string;
    examType?: string;
    provider?: string;
  };
  md5: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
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
  name: string;
  version: string;
  content: string; // The actual prompt with placeholders
  type: QuestionType;
  isActive: boolean;
  createdAt: Date;
}
