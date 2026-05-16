import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema } from 'mongoose';

export type QuestionExtensionDocument = HydratedDocument<QuestionExtension>;

/**
 * AI 分析结果 Schema
 */
@Schema()
export class AIAnalysis {
  @Prop()
  questionEye: string; // 题眼

  @Prop()
  conditionTransform: string; // 条件转化

  @Prop({ type: [String] })
  similarObstacles: string[]; // 相似障碍

  @Prop({ required: true })
  provider: string; // AI 提供商

  @Prop({ required: true, default: Date.now })
  analyzedAt: Date;
}

/**
 * 题目类型 Schema
 */
@Schema()
export class QuestionTypeClass {
  @Prop()
  mainType: string; // 主类型

  @Prop()
  subType: string; // 子类型
}

/**
 * 题目特征 Schema
 */
@Schema()
export class QuestionCharacteristics {
  @Prop({ type: [String] })
  conditions: string[]; // 条件

  @Prop({ type: [String] })
  questions: string[]; // 问题
}

/**
 * 解题模板 Schema
 */
@Schema()
export class SolutionTemplate {
  @Prop()
  mainline: string; // 主线思路

  @Prop()
  coreTechnique: string; // 核心技巧
}

/**
 * 知识点分解 Schema
 */
@Schema()
export class KnowledgePointsBreakdown {
  @Prop({ type: [String] })
  core: string[]; // 核心知识点

  @Prop()
  combination: string; // 组合方式
}

/**
 * 拓展信息 Schema
 * 存储题目拓展信息
 */
@Schema({ timestamps: true })
export class QuestionExtension {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Exam', required: true })
  examId: MongooseSchema.Types.ObjectId;

  @Prop({ required: true })
  questionNumber: number;

  @Prop()
  questionType: QuestionTypeClass; // 题目类型

  @Prop()
  characteristics: QuestionCharacteristics; // 题目特征

  @Prop()
  solutionTemplate: SolutionTemplate; // 解题模板

  @Prop()
  knowledgePoints: KnowledgePointsBreakdown; // 知识点

  @Prop({ type: [String] })
  coreTechniques: string[]; // 核心技巧

  @Prop({ type: [String] })
  commonPitfalls: string[]; // 常见陷阱

  @Prop({ type: [String] })
  abilities: string[]; // 能力要求

  @Prop({ type: [String] })
  thinkingMethods: string[]; // 思维方法

  @Prop({ type: [String] })
  errorReasons: string[]; // 错误原因

  @Prop()
  aiAnalysis: AIAnalysis; // AI 分析
}

export const QuestionExtensionSchema =
  SchemaFactory.createForClass(QuestionExtension);
