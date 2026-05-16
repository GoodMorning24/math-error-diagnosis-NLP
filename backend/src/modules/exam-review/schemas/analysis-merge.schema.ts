import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ _id: false })
export class ReviewAnalysisItem {
  @Prop({ required: true })
  dimension: string;

  @Prop({ required: true })
  content: string;

  @Prop({ required: true, default: 0 })
  order: number;
}

export const ReviewAnalysisItemSchema =
  SchemaFactory.createForClass(ReviewAnalysisItem);

@Schema({ _id: false })
export class ReviewProviderAnalysis {
  @Prop({ required: true })
  provider: string;

  @Prop({ required: true })
  model: string;

  @Prop({ required: true, default: () => new Date() })
  analyzedAt: Date;

  @Prop({ type: [ReviewAnalysisItemSchema], default: [] })
  analyses: ReviewAnalysisItem[];

  @Prop({ type: Object })
  rawResponse?: any;

  @Prop()
  duration?: number;
}

export const ReviewProviderAnalysisSchema = SchemaFactory.createForClass(
  ReviewProviderAnalysis,
);

@Schema({ _id: false })
export class MergeMetadata {
  @Prop()
  similarityScore?: number;

  @Prop()
  mergeReason?: string;
}

export const MergeMetadataSchema = SchemaFactory.createForClass(MergeMetadata);

@Schema({ _id: false })
export class MergedAnalysisItem {
  @Prop({ required: true, enum: ['consensus', 'conflict', 'unique'] })
  type: 'consensus' | 'conflict' | 'unique';

  @Prop({ required: true, default: 0 })
  order: number;

  @Prop({ required: true })
  dimension: string;

  @Prop()
  content?: string;

  @Prop()
  model1Content?: string;

  @Prop()
  model2Content?: string;

  @Prop({ required: true, min: 0, max: 1 })
  confidence: number;

  @Prop({ type: MergeMetadataSchema })
  metadata?: MergeMetadata;
}

export const MergedAnalysisItemSchema =
  SchemaFactory.createForClass(MergedAnalysisItem);

@Schema({ _id: false })
export class AnalysisResults {
  @Prop({ type: [ReviewProviderAnalysisSchema], default: [] })
  providerAnalyses: ReviewProviderAnalysis[];

  @Prop({ type: [MergedAnalysisItemSchema], default: [] })
  mergedAnalysis: MergedAnalysisItem[];

  @Prop({ default: 0, min: 0, max: 100 })
  confidenceScore: number;
}

export const AnalysisResultsSchema =
  SchemaFactory.createForClass(AnalysisResults);
