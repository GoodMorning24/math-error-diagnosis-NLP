import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ _id: false })
export class QuestionMarkdown {
  @Prop({ required: true })
  sliceId: string;

  @Prop({ required: true })
  markdown: string;

  @Prop()
  editedMarkdown?: string;
}

export const QuestionMarkdownSchema =
  SchemaFactory.createForClass(QuestionMarkdown);

@Schema({ _id: false })
export class RecognizedContent {
  @Prop({ default: '' })
  fullMarkdown: string;

  @Prop({ type: [QuestionMarkdownSchema], default: [] })
  questionMarkdowns: QuestionMarkdown[];
}

export const RecognizedContentSchema =
  SchemaFactory.createForClass(RecognizedContent);
