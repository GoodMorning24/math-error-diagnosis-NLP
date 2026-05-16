import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema, Types } from 'mongoose';

export enum MistakeStatus {
  OPEN = 'OPEN', // 待处理
  ANALYZING = 'ANALYZING', // 分析中
  EXPLAINED = 'EXPLAINED', // 已讲解
  ATTEMPTED = 'ATTEMPTED', // 已尝试重做
  FIXED = 'FIXED', // 已修正
  MASTERED = 'MASTERED', // 已掌握
  RELAPSE = 'RELAPSE', // 复发
}

export enum SourceType {
  CAMERA_UPLOAD = 'CAMERA_UPLOAD',
  SYSTEM_EXAM = 'SYSTEM_EXAM',
}

export enum ErrorCategory {
  OBJECTIVE_WRONG = 'OBJECTIVE_WRONG',
  PROCESS_PARTIAL = 'PROCESS_PARTIAL',
  BLANK = 'BLANK',
}

export enum QuestionType {
  SINGLE = 'SINGLE',
  MULTI = 'MULTI',
  FILL = 'FILL',
  ESSAY = 'ESSAY',
}

export enum CauseType {
  KNOWLEDGE = 'KNOWLEDGE',
  NON_KNOWLEDGE = 'NON_KNOWLEDGE',
  UNCERTAIN = 'UNCERTAIN',
}

export enum ReviewMode {
  DIRECT = 'DIRECT',
  VARIANT = 'VARIANT',
}

@Schema({ _id: false })
export class SourceReference {
  @Prop({ type: MongooseSchema.Types.ObjectId })
  examId?: Types.ObjectId;

  @Prop()
  imageUrl?: string;

  @Prop()
  ocrText?: string;
}

@Schema({ _id: false })
export class MistakeAnalysis {
  @Prop({ type: String, enum: ErrorCategory })
  errorCategory: ErrorCategory;

  @Prop()
  difficultyLevel: number; // 1-5

  @Prop([String])
  knowledgePoints: string[];

  @Prop({ type: String, enum: QuestionType })
  questionType: QuestionType;

  @Prop([String])
  keyPoints: string[];

  @Prop([String])
  initialCauses: string[];

  @Prop()
  verifiedCause: string;

  @Prop({ type: String, enum: CauseType })
  causeType: CauseType;

  @Prop()
  confidence: number;

  @Prop()
  isKnowledgeBased: boolean;

  // ---- Python LangGraph 诊断结果字段 ----
  @Prop()
  gridLabel?: string;

  @Prop({ type: Object })
  diagnosisDetail?: Record<string, any>;

  @Prop()
  confidenceLevel?: string;

  @Prop()
  routingPath?: string;

  @Prop({ type: [Object] })
  diagnosticTrail?: Record<string, any>[];

  @Prop()
  needsConfirmation?: boolean;

  @Prop()
  pendingArbitration?: boolean;
}

@Schema({ _id: false })
export class ReflectionLog {
  @Prop()
  version: number;

  @Prop()
  content: string;

  @Prop()
  userConfirmed: boolean;

  @Prop()
  createdAt: Date;
}

@Schema({ timestamps: true })
export class StudentMistake extends Document {
  @Prop({ type: MongooseSchema.Types.ObjectId, required: true, index: true })
  studentId: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'BankQuestion' })
  questionId?: Types.ObjectId;

  @Prop({ type: String, enum: SourceType, required: true })
  sourceType: SourceType;

  @Prop({ type: SourceReference })
  sourceReference: SourceReference;

  @Prop({ type: MistakeAnalysis })
  analysis: MistakeAnalysis;

  @Prop([{ type: ReflectionLog }])
  reflectionLogs: ReflectionLog[];

  @Prop({ type: String, enum: MistakeStatus, default: MistakeStatus.OPEN })
  status: MistakeStatus;

  @Prop({ default: 0 })
  errorCount: number;

  @Prop()
  lastErrorAt: Date;

  @Prop()
  fixedAt?: Date;

  @Prop({ default: 0 })
  masteryLevel: number;
}

export const StudentMistakeSchema =
  SchemaFactory.createForClass(StudentMistake);

// Index for efficient mistake queries
StudentMistakeSchema.index({ studentId: 1, status: 1 });
StudentMistakeSchema.index({ studentId: 1, createdAt: -1 });
StudentMistakeSchema.index({ status: 1, createdAt: -1 });
