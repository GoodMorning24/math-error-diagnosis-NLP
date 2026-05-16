import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, HydratedDocument, Types } from 'mongoose';
import {
  ExamReviewImage,
  ExamReviewImageSchema,
} from './exam-review-image.schema';
import {
  ExamReviewSlice,
  ExamReviewSliceSchema,
} from './exam-review-slice.schema';
import {
  RecognizedContent,
  RecognizedContentSchema,
} from './recognized-content.schema';
import {
  AnalysisResults,
  AnalysisResultsSchema,
} from './analysis-merge.schema';

export enum SubjectEnum {
  CHINESE = '语文',
  MATH = '数学',
  ENGLISH = '英语',
  PHYSICS = '物理',
  CHEMISTRY = '化学',
  BIOLOGY = '生物',
  HISTORY = '历史',
  GEOGRAPHY = '地理',
  POLITICS = '政治',
}

export enum GradeEnum {
  GRADE_10 = '高一',
  GRADE_11 = '高二',
  GRADE_12 = '高三',
}

@Schema({ timestamps: true })
export class ExamReview {
  @Prop({ required: true })
  name: string;

  @Prop({ required: true, enum: SubjectEnum })
  subject: SubjectEnum;

  @Prop({ required: true, enum: GradeEnum })
  grade: GradeEnum;

  @Prop({ type: Date })
  examDate?: Date;

  @Prop({ type: [ExamReviewImageSchema], default: [] })
  images: ExamReviewImage[];

  @Prop({ type: [ExamReviewSliceSchema], default: [] })
  slices: ExamReviewSlice[];

  @Prop({ type: RecognizedContentSchema, default: {} })
  recognizedContent: RecognizedContent;

  @Prop({ type: AnalysisResultsSchema, default: {} })
  analysisResults: AnalysisResults;
}

export type ExamReviewDocument = HydratedDocument<ExamReview>;
export const ExamReviewSchema = SchemaFactory.createForClass(ExamReview);

// Indexes
ExamReviewSchema.index({ createdAt: -1 });
ExamReviewSchema.index({ subject: 1, grade: 1 });
