import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema, Types } from 'mongoose';

export enum InterventionType {
  STRATEGY = 'STRATEGY',
  PSYCHOLOGY = 'PSYCHOLOGY',
}

export enum IssueTag {
  BUBBLING_ERROR = 'BUBBLING_ERROR',
  ANXIETY = 'ANXIETY',
  TIME_MANAGEMENT = 'TIME_MANAGEMENT',
}

export enum EvaluationStatus {
  IMPROVING = 'IMPROVING',
  STAGNANT = 'STAGNANT',
}

@Schema({ _id: false })
export class InterventionSolution {
  @Prop({ required: true })
  methodName: string;

  @Prop()
  affirmationQuote?: string;
}

@Schema({ _id: false })
export class CheckInLog {
  @Prop({ required: true })
  date: Date;

  @Prop({ type: String, enum: ['COMPLETED', 'SKIPPED'], required: true })
  status: 'COMPLETED' | 'SKIPPED';

  @Prop()
  duration?: number;
}

@Schema({ _id: false })
export class InterventionEvaluation {
  @Prop({ type: String, enum: EvaluationStatus })
  status: EvaluationStatus;

  @Prop()
  lastEvaluatedAt: Date;

  @Prop()
  aiFeedback?: string;
}

@Schema({ timestamps: true })
export class StudentHabitIntervention extends Document {
  @Prop({ type: MongooseSchema.Types.ObjectId, required: true, index: true })
  studentId: Types.ObjectId;

  @Prop({ type: String, enum: InterventionType, required: true })
  type: InterventionType;

  @Prop({ type: String, enum: IssueTag, required: true })
  issueTag: IssueTag;

  @Prop({ type: InterventionSolution, required: true })
  solution: InterventionSolution;

  @Prop([{ type: CheckInLog }])
  checkInLogs: CheckInLog[];

  @Prop({ type: InterventionEvaluation })
  evaluation: InterventionEvaluation;
}

export const StudentHabitInterventionSchema = SchemaFactory.createForClass(
  StudentHabitIntervention,
);
