import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ _id: false })
export class BBoxPoints {
  @Prop({ required: true })
  x: number;

  @Prop({ required: true })
  y: number;
}

export const BBoxPointsSchema = SchemaFactory.createForClass(BBoxPoints);

@Schema({ _id: false })
export class CrossPageInfo {
  @Prop({ type: [Number], required: true })
  pageIndices: number[];

  @Prop({ type: [BBoxPointsSchema], required: true })
  regions: BBoxPoints[];
}

export const CrossPageInfoSchema = SchemaFactory.createForClass(CrossPageInfo);

export type SliceStatus = 'pending' | 'recognizing' | 'recognized' | 'confirmed';

@Schema({ _id: false })
export class ExamReviewSlice {
  @Prop({ required: true })
  id: string;

  @Prop({ required: true })
  imageUrl: string;

  @Prop({ type: [String], default: [] })
  sourceImageIds: string[];

  @Prop({ type: BBoxPointsSchema })
  bbox?: BBoxPoints;

  @Prop({ default: false })
  isCrossPage: boolean;

  @Prop({ type: CrossPageInfoSchema })
  crossPageInfo?: CrossPageInfo;

  @Prop({ default: false })
  isMerged?: boolean;

  @Prop({ default: 'pending', enum: ['pending', 'recognizing', 'recognized', 'confirmed'] })
  status: SliceStatus;

  @Prop()
  markdown?: string;

  @Prop()
  editedMarkdown?: string;

  @Prop()
  recognizedAt?: Date;

  @Prop({ default: 0 })
  order: number;
}

export const ExamReviewSliceSchema =
  SchemaFactory.createForClass(ExamReviewSlice);
