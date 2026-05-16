import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema } from 'mongoose';

export type QuestionSolutionDocument = HydratedDocument<QuestionSolution>;

@Schema({ timestamps: true })
export class QuestionSolution {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Exam', required: true })
  examId: MongooseSchema.Types.ObjectId;

  @Prop({ required: true })
  questionNumber: number;

  @Prop({ required: true })
  provider: string;

  @Prop({ required: true })
  model: string;

  @Prop()
  reasoning?: string;

  @Prop()
  answer?: string;

  @Prop()
  latex?: string;

  @Prop({ default: true })
  success: boolean;

  @Prop()
  error?: string;

  @Prop({ type: Object })
  trapAnalysis?: any[];
}

export const QuestionSolutionSchema =
  SchemaFactory.createForClass(QuestionSolution);
