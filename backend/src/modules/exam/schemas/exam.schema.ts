import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  Document,
  HydratedDocument,
  Schema as MongooseSchema,
  Types,
} from 'mongoose';
import {
  QuestionType,
  RecognitionStatus,
  RecognitionErrorType,
} from '../../../shared/types';

export type QuestionDocument = HydratedDocument<Question>;

// 题目扩展元数据（15个分析字段中的12个存储字段）
@Schema({ _id: false })
export class QuestionExtension {
  // ② 题目难度评分 (1-10分)
  @Prop({ min: 1, max: 10 })
  difficultyScore?: number;

  // ③ 总题型/细分题型
  @Prop()
  mainType?: string;

  @Prop()
  subType?: string;

  // ④ 总体题型特征/常见细分题型特征
  @Prop()
  typeFeatures?: string;

  // ⑥ 解题模板与方法
  @Prop()
  solutionTemplate?: string;

  // ⑦ 考察知识点（详细列表）
  @Prop({ type: [String], default: [] })
  knowledgePoints?: string[];

  // ⑨ 易错点/常设陷阱
  @Prop()
  commonTraps?: string;

  // ⑩ 考察能力
  @Prop({ type: [String], default: [] })
  testedAbilities?: string[];

  // ⑪ 思想方法
  @Prop({ type: [String], default: [] })
  thinkingMethods?: string[];

  // ⑫ 错误原因
  @Prop()
  errorCauses?: string;

  // ⑭ 置信度 (0-1)
  @Prop({ min: 0, max: 1 })
  confidenceLevel?: number;

  // ⑮ 考题的频率
  @Prop()
  examFrequency?: string;
}

export const QuestionExtensionSchema =
  SchemaFactory.createForClass(QuestionExtension);

@Schema({ timestamps: true })
export class Question {
  @Prop({ required: true })
  number: number;

  @Prop({ required: true, enum: QuestionType })
  type: QuestionType;

  @Prop({ required: true })
  content: string;

  @Prop({ required: true })
  maxScore: number;

  @Prop()
  standardAnswer?: string;

  @Prop()
  standardLatex?: string;

  @Prop()
  scoringCriteria?: string;

  @Prop()
  imageUrl?: string;

  @Prop({ type: [String], required: false })
  options?: string[];

  @Prop()
  remark?: string;

  @Prop({ enum: RecognitionStatus, default: RecognitionStatus.PENDING })
  recognitionStatus: RecognitionStatus;

  @Prop({ enum: RecognitionErrorType })
  recognitionErrorType?: RecognitionErrorType;

  @Prop({
    type: [{ type: Types.ObjectId, ref: 'KnowledgePoint' }],
    default: [],
  })
  knowledgePoints: Types.ObjectId[];

  @Prop({ default: 3 })
  difficulty: number; // 1-5

  // 跨页题目支持 (MVP - 仅支持2页)
  @Prop({ default: false })
  isCrossPage: boolean;

  @Prop({ type: Object })
  crossPageInfo?: {
    pageIndices: number[];
    pageRegions: Array<{
      pageIndex: number;
      x: number;
      y: number;
      w: number;
      h: number;
    }>;
    mergedImageUrl: string;
    originalImageUrls: string[];
    createdAt?: Date;
  };

  // 扩展元数据（12个存储字段）
  @Prop({ type: QuestionExtensionSchema })
  extension?: QuestionExtension;
}

export const QuestionSchema = SchemaFactory.createForClass(Question);

export type ExamDocument = HydratedDocument<Exam>;

@Schema({ timestamps: true })
export class Exam {
  @Prop({ required: true })
  name: string;

  @Prop({ required: true, default: () => new Date() })
  examDate: Date;

  @Prop({ required: true })
  subject: string;

  @Prop({ required: true })
  grade: string;

  @Prop({ required: true })
  totalScore: number;

  @Prop()
  remark?: string;

  @Prop({ type: [QuestionSchema], default: [] })
  questions: Question[];

  @Prop({ type: MongooseSchema.Types.Mixed })
  templateConfig?: {
    pages: {
      pageIndex: number;
      sampleImage?: string; // OSS URL of sample answer sheet image
      regions: {
        regionType: 'group' | 'single';
        questionNumbers: number[];
        x: number; // Percent 0-1
        y: number; // Percent 0-1
        w: number; // Percent 0-1
        h: number; // Percent 0-1
      }[];
    }[];
  };

  @Prop({ type: Object, default: { enableMistakeBook: true } })
  settings?: {
    enableMistakeBook: boolean;
  };
}

export const ExamSchema = SchemaFactory.createForClass(Exam);

// Index for efficient exam queries
ExamSchema.index({ examDate: -1 });
ExamSchema.index({ subject: 1, grade: 1 });
ExamSchema.index({ createdAt: -1 });
