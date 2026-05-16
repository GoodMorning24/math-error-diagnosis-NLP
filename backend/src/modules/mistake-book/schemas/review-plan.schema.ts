import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema, Types } from 'mongoose';
import { ReviewMode } from './student-mistake.schema';

@Schema({ timestamps: true })
export class DailyReviewTask extends Document {
  @Prop({ required: true, index: true })
  studentId: string;

  @Prop({ required: true, index: true })
  date: string; // YYYY-MM-DD

  // 任务队列
  @Prop([
    {
      mistakeId: { type: MongooseSchema.Types.ObjectId, ref: 'StudentMistake' },
      priority: Number, // 优先级：由遗忘曲线 + 知识点权重决定 (越高越前)
      reason: String, // 推荐理由 (e.g., "临界遗忘点", "前置知识点复习")
      mode: { type: String, enum: ReviewMode, default: ReviewMode.VARIANT }, // 默认推变式
      status: {
        type: String,
        enum: ['TODO', 'DONE', 'SKIPPED'],
        default: 'TODO',
      },
      variantQuestionId: {
        type: MongooseSchema.Types.ObjectId,
        ref: 'BankQuestion',
      }, // 实际推送的变式题ID
    },
  ])
  tasks: {
    mistakeId: string;
    priority: number;
    reason: string;
    mode: ReviewMode;
    status: 'TODO' | 'DONE' | 'SKIPPED';
    variantQuestionId?: string;
  }[];

  @Prop({ default: 0 })
  completionRate: number; // 当日完成率 (0-1)

  @Prop({ default: 0 })
  estimatedScoreImpact: number; // 预计提分值 (e.g. 5.2分)
}

export const DailyReviewTaskSchema =
  SchemaFactory.createForClass(DailyReviewTask);
