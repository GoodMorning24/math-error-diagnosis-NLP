import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';

export class SolvingStep {
  @Prop({ required: true })
  stepIndex: number; // 步骤序号 (1, 2, 3...)

  @Prop({ required: true })
  name: string; // 步骤名称 (e.g., "列出方程组")

  @Prop()
  description: string; // 详细动作描述 (AI 生成或人工提取)

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'KnowledgePoint' })
  linkedKnowledgePointId?: string; // 关联的原子知识点ID (用于回溯基础)

  @Prop([String])
  criticalPitfalls: string[]; // 该步骤的高频易错点描述 (e.g., "公差d的正负号容易搞错")
}

@Schema({ timestamps: true })
export class QuestionPattern extends Document {
  @Prop({ required: true, unique: true, index: true })
  name: string; // 【题型名称】 (e.g., "等差数列的基本量运算")

  @Prop([String])
  alias: string[]; // 别名 (e.g., "知三求二")

  @Prop()
  definition: string; // 【题型标准定义】

  @Prop({ type: Object })
  featureStructure: {
    // 【典型题干结构特征】
    requiredConditions: string[]; // 必须出现的条件 (e.g., "给出两项", "给出前n项和")
    targetUnknown: string[]; // 求解目标 (e.g., "通项公式", "特定项")
  };

  @Prop([{ type: MongooseSchema.Types.ObjectId, ref: 'KnowledgePoint' }])
  coreKnowledgePoints: string[]; // 【核心知识点】 (关联 KnowledgePoint 表)

  @Prop([SolvingStep])
  solvingStrategy: SolvingStep[]; // 【核心解题策略】 (步骤级分解)

  // --- ROI & 推荐相关 ---

  @Prop({ default: false })
  isRecommendationSource: boolean; // 【是否适合做推荐源】 (基础题型适合，怪题不适合)

  @Prop({ default: 3, min: 1, max: 5 })
  difficultyLevel: number; // 题型本身的固有难度系数 (1-5)

  @Prop({ default: 1 })
  examFrequencyWeight: number; // 高考考频权重 (1-10)，用于 ROI 计算

  @Prop({ default: 5 })
  averageScoreValue: number; // 该题型在试卷中的平均分值 (e.g., 5分)
}

export const QuestionPatternSchema =
  SchemaFactory.createForClass(QuestionPattern);
