// backend/src/modules/exam/schemas/exam-analysis.schema.ts
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, HydratedDocument, Types } from 'mongoose';

export interface AnalysisItem {
  dimension: string;
  content: string;
  order: number;
}

@Schema({ _id: false })
export class AnalysisItem {
  @Prop({ required: true })
  dimension: string;

  @Prop({ required: true })
  content: string;

  @Prop({ required: true, default: 0 })
  order: number;
}

export const AnalysisItemSchema = SchemaFactory.createForClass(AnalysisItem);

/**
 * 单个 Provider 的分析结果
 */
@Schema({ _id: false })
export class ProviderAnalysis {
  @Prop({ required: true })
  provider: string; // 'deepseek' | 'doubao'

  @Prop({ required: true })
  model: string; // 具体模型名称，如 'deepseek-chat', 'doubao-pro-4k'

  @Prop({ required: true, default: Date.now })
  analyzedAt: Date;

  @Prop({ type: [AnalysisItemSchema], default: [] })
  analyses: AnalysisItem[];

  // 原始 AI 返回，用于调试
  @Prop({ type: Object })
  rawResponse?: any;

  // 分析耗时（毫秒）
  @Prop({ required: false })
  duration?: number;
}

export const ProviderAnalysisSchema =
  SchemaFactory.createForClass(ProviderAnalysis);

export type ExamAnalysisDocument = HydratedDocument<ExamAnalysis>;

@Schema({ timestamps: true })
export class ExamAnalysis {
  @Prop({ required: true, type: Types.ObjectId, ref: 'Exam' })
  examId: Types.ObjectId;

  @Prop({ required: true })
  examName: string;

  @Prop({ required: true, type: Date })
  examDate: Date;

  @Prop({ required: false })
  duration?: number;

  @Prop({ required: true })
  totalScore: number;

  @Prop({ required: true, default: 0 })
  participantCount: number;

  // 多个 Provider 的分析结果（用于对比核验）
  @Prop({ type: [ProviderAnalysisSchema], default: [] })
  providerAnalyses: ProviderAnalysis[];

  // 兼容旧字段：合并后的分析结果（默认使用第一个 provider 的结果）
  @Prop({ type: [AnalysisItemSchema], default: [] })
  analyses: AnalysisItem[];

  @Prop({ default: Date.now })
  createdAt: Date;

  @Prop({ default: Date.now })
  updatedAt: Date;
}

export const ExamAnalysisSchema = SchemaFactory.createForClass(ExamAnalysis);

// Index for efficient queries
ExamAnalysisSchema.index({ examId: 1 }, { unique: true });
ExamAnalysisSchema.index({ createdAt: -1 });
