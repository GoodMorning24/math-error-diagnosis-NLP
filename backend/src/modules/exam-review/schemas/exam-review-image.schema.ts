import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ _id: false })
export class ExamReviewImage {
  @Prop({ required: true })
  id: string;

  @Prop({ required: true })
  url: string;

  @Prop({ required: true })
  pageIndex: number;

  @Prop({ required: true })
  width: number;

  @Prop({ required: true })
  height: number;
}

export const ExamReviewImageSchema =
  SchemaFactory.createForClass(ExamReviewImage);
