import { Prop, Schema, SchemaFactory, raw } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export enum ProgressStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  DONE = 'done',
  ERROR = 'error',
}

@Schema({ timestamps: true })
export class AnalysisProgress extends Document {
  @Prop({ required: true, unique: true, index: true })
  studentAnswerId: string;

  @Prop({ type: String, enum: ProgressStatus, default: ProgressStatus.PENDING })
  status: ProgressStatus;

  @Prop()
  totalQuestions: number;

  @Prop({ default: 0 })
  completedQuestions: number;

  @Prop()
  currentQuestion: number;

  @Prop({
    type: Map,
    of: raw({
      status: { type: String, enum: ['pending', 'analyzing', 'done'] },
      startedAt: Date,
      completedAt: Date,
    }),
    default: {},
  })
  questionStatus: Map<number, { status: string; startedAt?: Date; completedAt?: Date }>;

  @Prop()
  startedAt: Date;

  @Prop()
  completedAt: Date;

  @Prop()
  error: string;
}

export const AnalysisProgressSchema =
  SchemaFactory.createForClass(AnalysisProgress);

export type AnalysisProgressDocument = AnalysisProgress & Document;
