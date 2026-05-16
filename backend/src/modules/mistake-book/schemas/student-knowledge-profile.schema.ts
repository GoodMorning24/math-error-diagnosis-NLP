import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema, Types } from 'mongoose';

@Schema({ _id: false })
export class KnowledgeStats {
  @Prop({ default: 0 })
  totalAttempted: number;

  @Prop({ default: 0 })
  correctCount: number;

  @Prop({ default: 0 })
  errorCount: number;

  @Prop({ default: 0 })
  accuracyRate: number; // 0-1

  @Prop({ type: Map, of: Number, default: {} })
  errorTypeDistribution: Map<string, number>;

  @Prop({ default: Date.now })
  lastUpdated: Date;
}

@Schema({ timestamps: true })
export class StudentKnowledgeProfile extends Document {
  @Prop({ type: MongooseSchema.Types.ObjectId, required: true, index: true })
  studentId: Types.ObjectId;

  @Prop({ required: true, index: true })
  knowledgePointId: string;

  @Prop({ type: KnowledgeStats, default: () => ({}) })
  stats: KnowledgeStats;
}

export const StudentKnowledgeProfileSchema = SchemaFactory.createForClass(
  StudentKnowledgeProfile,
);
StudentKnowledgeProfileSchema.index(
  { studentId: 1, knowledgePointId: 1 },
  { unique: true },
);
