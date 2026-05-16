import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, HydratedDocument, Schema as MongooseSchema } from 'mongoose';

export type StudentReportDocument = HydratedDocument<StudentReport>;

@Schema({ timestamps: true })
export class StudentReport {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Student', required: true })
  studentId: MongooseSchema.Types.ObjectId;

  @Prop({
    type: [{ type: MongooseSchema.Types.ObjectId, ref: 'StudentAnswer' }],
  })
  answerIds: MongooseSchema.Types.ObjectId[];

  @Prop({ required: true })
  type: 'single' | 'aggregate';

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Exam' })
  examId?: MongooseSchema.Types.ObjectId; // Only for 'single' type

  @Prop({ type: MongooseSchema.Types.Mixed })
  knowledgeMap: any; // { knowledgePointId: { score: number, total: number, name: string } }

  @Prop({ default: 0 })
  score: number;

  @Prop({ default: 0 })
  totalScore: number;

  @Prop({ type: [String] })
  weaknesses: string[];

  @Prop({ type: [String] })
  strengths: string[];

  @Prop()
  analysis: string; // AI generated overall analysis
}

export const StudentReportSchema = SchemaFactory.createForClass(StudentReport);
