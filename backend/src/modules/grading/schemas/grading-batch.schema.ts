import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import { GradingStatus } from '../../../shared/types';

export type GradingBatchDocument = GradingBatch & Document;

@Schema({ timestamps: true })
export class GradingBatch {
  @Prop({ required: true, type: Types.ObjectId, ref: 'Exam' })
  examId: Types.ObjectId;

  @Prop({ type: [{ type: Types.ObjectId, ref: 'StudentAnswer' }], default: [] })
  studentAnswerIds: Types.ObjectId[];

  @Prop({ type: [{ name: String, model: String }], default: [] })
  providers: { name: string; model: string }[];

  @Prop({ required: true })
  totalJobs: number;

  @Prop({ default: 0 })
  completedJobs: number;

  @Prop({ default: 0 })
  failedJobs: number;

  @Prop({
    type: String,
    enum: GradingStatus,
    default: GradingStatus.PENDING,
  })
  status: GradingStatus;

  @Prop()
  error?: string;
}

export const GradingBatchSchema = SchemaFactory.createForClass(GradingBatch);

// Index for efficient batch queries
GradingBatchSchema.index({ examId: 1, status: 1 });
GradingBatchSchema.index({ status: 1, createdAt: -1 });
GradingBatchSchema.index({ createdAt: -1 });
