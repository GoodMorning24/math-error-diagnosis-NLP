export enum SubjectEnum {
  CHINESE = '语文',
  MATH = '数学',
  ENGLISH = '英语',
  PHYSICS = '物理',
  CHEMISTRY = '化学',
  BIOLOGY = '生物',
  HISTORY = '历史',
  GEOGRAPHY = '地理',
  POLITICS = '政治'
}

export enum GradeEnum {
  GRADE_10 = '高一',
  GRADE_11 = '高二',
  GRADE_12 = '高三'
}

export interface BBoxPoints {
  x: number;
  y: number;
}

export interface ExamReviewImage {
  id: string;
  url: string;
  pageIndex: number;
  width: number;
  height: number;
}

export interface CrossPageInfo {
  pageIndices: number[];
  regions: BBoxPoints[];
}

export type SliceStatus = 'pending' | 'recognizing' | 'recognized' | 'confirmed';

export interface ExamReviewSlice {
  id: string;
  imageUrl: string;
  sourceImageIds: string[];
  bbox?: BBoxPoints;
  isCrossPage: boolean;
  crossPageInfo?: CrossPageInfo;
  isMerged?: boolean;
  status: SliceStatus;
  markdown?: string;
  editedMarkdown?: string;
  recognizedAt?: string;
  order: number;
}

export interface QuestionMarkdown {
  sliceId: string;
  markdown: string;
  editedMarkdown?: string;
}

export interface RecognizedContent {
  fullMarkdown: string;
  questionMarkdowns: QuestionMarkdown[];
}

export interface ReviewProviderAnalysis {
  provider: string;
  model: string;
  analyzedAt: Date;
  analyses: ReviewAnalysisItem[];
  rawResponse?: any;
  duration?: number;
}

export interface ReviewAnalysisItem {
  dimension: string;
  content: string;
  order: number;
}

export interface MergedAnalysisItem {
  type: 'consensus' | 'conflict' | 'unique';
  order: number;
  dimension: string;
  content?: string;
  model1Content?: string;
  model2Content?: string;
  confidence: number;
  metadata?: {
    similarityScore?: number;
    mergeReason?: string;
  };
}

export interface AnalysisResults {
  providerAnalyses: ReviewProviderAnalysis[];
  mergedAnalysis: MergedAnalysisItem[];
  confidenceScore: number;
}

export interface ExamReview {
  _id: string;
  name: string;
  subject: SubjectEnum;
  grade: GradeEnum;
  examDate?: Date;
  images: ExamReviewImage[];
  slices: ExamReviewSlice[];
  recognizedContent: RecognizedContent;
  analysisResults: AnalysisResults;
  createdAt: Date;
  updatedAt: Date;
}
