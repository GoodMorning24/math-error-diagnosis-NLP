import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema, Types } from 'mongoose';

export enum TargetStatus {
  ACTIVE = 'ACTIVE',
  RISKY = 'RISKY',
  IMPOSSIBLE = 'IMPOSSIBLE',
}

export enum StrategyType {
  FOCUS = 'FOCUS',
  MAINTAIN = 'MAINTAIN',
  GIVE_UP = 'GIVE_UP',
}

@Schema({ _id: false })
export class TargetAssessment {
  @Prop({ required: true })
  score: number;

  @Prop({ required: true })
  deadline: Date;

  @Prop({ default: 0 })
  feasibilityScore: number;

  @Prop({ type: String, enum: TargetStatus, default: TargetStatus.ACTIVE })
  status: TargetStatus;

  @Prop({ default: 2 })
  dailyStudyHours: number;
}

@Schema({ _id: false })
export class KnowledgeStrategy {
  @Prop({ required: true })
  knowledgePointId: string;

  @Prop({ default: 0 })
  priority: number;

  @Prop({ type: String, enum: StrategyType, default: StrategyType.FOCUS })
  strategy: StrategyType;

  @Prop({ default: 0 })
  estimatedScoreGain: number;
}

@Schema({ timestamps: true })
export class StudentStrategy extends Document {
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    required: true,
    unique: true,
    index: true,
  })
  studentId: Types.ObjectId;

  @Prop({ type: TargetAssessment, required: true })
  target: TargetAssessment;

  @Prop([{ type: KnowledgeStrategy }])
  knowledgeStrategies: KnowledgeStrategy[];

  @Prop({ default: Date.now })
  lastStrategyUpdate: Date;
}

export const StudentStrategySchema =
  SchemaFactory.createForClass(StudentStrategy);
