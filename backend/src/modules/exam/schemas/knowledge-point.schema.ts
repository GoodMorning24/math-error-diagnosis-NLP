import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, HydratedDocument, Schema as MongooseSchema } from 'mongoose';

export type KnowledgePointDocument = HydratedDocument<KnowledgePoint>;

@Schema({ timestamps: true })
export class KnowledgePoint {
  @Prop({ required: true })
  name: string;

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'KnowledgePoint',
    default: null,
  })
  parentId: MongooseSchema.Types.ObjectId | null;

  @Prop({ default: 1 })
  level: number; // 1, 2, 3...

  @Prop()
  description?: string;

  @Prop({ type: [String], default: [] })
  keywords: string[];

  @Prop()
  coreConcepts?: string;

  @Prop()
  solvingTips?: string;

  @Prop({ default: 0 })
  order: number;
}

export const KnowledgePointSchema =
  SchemaFactory.createForClass(KnowledgePoint);

// Index for efficient queries
KnowledgePointSchema.index({ name: 1 });
KnowledgePointSchema.index({ level: 1 });
KnowledgePointSchema.index({ parentId: 1 });
