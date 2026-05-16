import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema, HydratedDocument } from 'mongoose';
import { GradingStatus } from '../../../shared/types';

// Sub-schema for individual grading results from a single LLM
@Schema({ timestamps: true })
export class GradingResult {
  @Prop({ required: true })
  llmProvider: string;

  @Prop({ required: true })
  llmModel: string;

  @Prop({ required: true })
  score: number;

  @Prop()
  feedback: string;

  @Prop()
  reasoning?: string;

  @Prop({ default: false })
  isGroundTruth: boolean;
}
export const GradingResultSchema = SchemaFactory.createForClass(GradingResult);

// Sub-schema for a student's answer to a single question
@Schema()
export class Answer {
  @Prop({ required: true })
  questionId: string;

  @Prop({
    required: true,
    minlength: 1,
    trim: true,
    set: (v: string) => {
      // Ensure empty/whitespace strings are replaced at schema level too
      const trimmed = typeof v === 'string' ? v.trim() : String(v);
      return trimmed || '未作答';
    },
  })
  content: string; // The student's answer content

  @Prop()
  originalImageUrl?: string; // Image slice of the student's answer

  @Prop({ type: [GradingResultSchema], default: [] })
  gradingResults: GradingResult[];

  @Prop()
  score?: number; // Best score from grading results (for Python LangGraph)

  @Prop()
  maxScore?: number; // Max score for this question (for Python LangGraph)

  @Prop()
  selectedOption?: string; // Normalized student choice e.g. "A", "B" (for Python LangGraph)

  @Prop()
  manualScore?: number; // Score extracted from paper (teacher's mark) or manually verified

  @Prop({ enum: ['NONE', 'PENDING', 'ADDED', 'IGNORED'], default: 'NONE' })
  mistakeStatus: string;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'StudentMistake' })
  mistakeBookId?: MongooseSchema.Types.ObjectId; // Reference if added to mistake book
}
export const AnswerSchema = SchemaFactory.createForClass(Answer);

export type StudentAnswerDocument = HydratedDocument<StudentAnswer>;

@Schema({ timestamps: true })
export class StudentAnswer {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Exam', required: true })
  examId: MongooseSchema.Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Student', required: true })
  studentId: MongooseSchema.Types.ObjectId;

  @Prop({ required: true })
  studentName: string;

  @Prop({ type: [AnswerSchema], default: [] })
  answers: Answer[];

  @Prop({ default: 0 })
  score: number;

  @Prop({ default: 0 })
  totalScore: number;

  @Prop({ enum: GradingStatus, default: GradingStatus.PENDING })
  status: GradingStatus;

  createdAt: Date;
  updatedAt: Date;
}

export const StudentAnswerSchema = SchemaFactory.createForClass(StudentAnswer);

// Compound index for efficient student answer queries with sorting
StudentAnswerSchema.index({ studentId: 1, createdAt: -1 });
StudentAnswerSchema.index({ examId: 1, studentId: 1 });
StudentAnswerSchema.index({ examId: 1 }); // Single field index for exam-only queries
StudentAnswerSchema.index({ status: 1 }); // For status-based queries
