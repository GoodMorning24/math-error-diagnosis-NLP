import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, HydratedDocument, Schema as MongooseSchema } from 'mongoose';

export type BatchTaskDocument = HydratedDocument<BatchTask>;

@Schema({ timestamps: true })
export class BatchTask {
  @Prop({ required: true })
  type: 'word_parse' | 'bulk_import';

  @Prop({ default: 'pending' })
  status: 'pending' | 'processing' | 'completed' | 'failed';

  @Prop()
  progress: number; // 0-100

  @Prop({ type: MongooseSchema.Types.Mixed })
  result: any;

  @Prop()
  error?: string;

  @Prop()
  metadata?: string; // Additional info like KP ID
}

export const BatchTaskSchema = SchemaFactory.createForClass(BatchTask);
