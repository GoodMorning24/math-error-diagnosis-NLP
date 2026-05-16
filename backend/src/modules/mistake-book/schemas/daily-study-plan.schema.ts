import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema, Types } from 'mongoose';

export enum TaskType {
  FIX_MISTAKE = 'FIX_MISTAKE',
  VARIANT_PRACTICE = 'VARIANT_PRACTICE',
  MEMORY_REVIEW = 'MEMORY_REVIEW',
}

export enum TaskStatus {
  PENDING = 'PENDING',
  COMPLETED = 'COMPLETED',
}

@Schema({ _id: false })
export class StudyTask {
  @Prop({ required: true })
  taskId: string;

  @Prop({ type: String, enum: TaskType, required: true })
  type: TaskType;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'BankQuestion' })
  questionId?: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'StudentMistake' })
  mistakeId?: Types.ObjectId; // Optional: Link back to specific mistake

  @Prop()
  difficulty: number;

  @Prop({ type: String, enum: TaskStatus, default: TaskStatus.PENDING })
  status: TaskStatus;
}

@Schema({ _id: false })
export class HabitTask {
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'StudentHabitIntervention',
    required: true,
  })
  interventionId: Types.ObjectId;

  @Prop({ required: true })
  title: string;

  @Prop({ default: false })
  completed: boolean;
}

@Schema({ timestamps: true })
export class DailyStudyPlan extends Document {
  @Prop({ type: MongooseSchema.Types.ObjectId, required: true, index: true })
  studentId: Types.ObjectId;

  @Prop({ required: true, index: true }) // Format: YYYY-MM-DD
  date: string;

  @Prop([{ type: StudyTask }])
  taskQueue: StudyTask[];

  @Prop([{ type: HabitTask }])
  habitTasks: HabitTask[];

  @Prop({ default: 0 })
  completionRate: number;
}

export const DailyStudyPlanSchema =
  SchemaFactory.createForClass(DailyStudyPlan);
DailyStudyPlanSchema.index({ studentId: 1, date: 1 }, { unique: true });
