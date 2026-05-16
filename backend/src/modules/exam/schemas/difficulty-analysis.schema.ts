import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema } from 'mongoose';

export type DifficultyAnalysisDocument = HydratedDocument<DifficultyAnalysis>;

/**
 * 难度分析 Schema
 * 存储题目难度分析结果
 */
@Schema({ timestamps: true })
export class DifficultyAnalysis {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Exam', required: true })
  examId: MongooseSchema.Types.ObjectId;

  @Prop({ required: true })
  questionNumber: number;

  @Prop({ required: true })
  computationalComplexity: number; // 计算难度 (1-5)

  @Prop({ required: true })
  knowledgeIntersection: number; // 知识点交叉程度 (1-5)

  @Prop({ required: true })
  cognitiveLeap: number; // 思维跳跃性 (1-5)

  @Prop({ required: true })
  stepLength: number; // 步骤长度 (1-5)

  @Prop({ required: true })
  overallDifficulty: number; // 总难度 (1-5)

  @Prop({ required: true })
  reasoning: string; // 分析说明

  @Prop({ required: true })
  provider: string; // AI 提供商
}

export const DifficultyAnalysisSchema =
  SchemaFactory.createForClass(DifficultyAnalysis);
