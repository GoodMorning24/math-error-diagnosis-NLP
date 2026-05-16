import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type PromptTemplateDocument = PromptTemplate & Document;

export enum PromptCategory {
  EXTRACTION = 'extraction', // OCR, text extraction, student answer recognition
  ANALYSIS = 'analysis', // Grading, student profiling, problem solving
}

@Schema({ timestamps: true })
export class PromptTemplate {
  @Prop({ required: true, unique: true, index: true })
  templateId: string; // Unique ID like "recognize_slices_user" (maps to old PROMPTS key)

  @Prop({ required: true })
  name: string; // Display name like "切片OCR识别"

  @Prop({ required: true, enum: PromptCategory })
  category: PromptCategory;

  @Prop({ required: true })
  template: string; // The prompt content with {{variable}} placeholders

  @Prop({ type: [String], default: [] })
  variables: string[]; // List of variable names used in template

  @Prop()
  defaultProvider?: string; // Default provider name (optional)

  @Prop({ default: true })
  isActive: boolean; // Whether this template is active

  @Prop()
  description?: string; // Template description for UI
}

export const PromptTemplateSchema =
  SchemaFactory.createForClass(PromptTemplate);
