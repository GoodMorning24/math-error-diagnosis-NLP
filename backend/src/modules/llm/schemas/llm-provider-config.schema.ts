import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type LLMProviderConfigDocument = LLMProviderConfig & Document;

export enum LLMProviderType {
  DEEPSEEK = 'deepseek',
  OPENAI = 'openai',
  DOUBAO = 'doubao',
  QWEN = 'qwen',
  GEMINI = 'gemini',
  BIGMODEL = 'bigmodel',
}

@Schema({ timestamps: true })
export class LLMProviderConfig {
  @Prop({ required: true, unique: true })
  name: string; // 显示名称，如 "DeepSeek V3 (Main)"

  @Prop({ required: true, enum: LLMProviderType })
  provider: string; // 供应商代码

  @Prop({ required: true })
  model: string; // 模型代码 (API参数)，如 "deepseek-chat"

  @Prop()
  apiKey: string; // (加密存储) - In real app, consider encrypting this field

  @Prop()
  baseUrl?: string; // 可选，用于代理

  @Prop({ type: Object, default: {} })
  parameters: {
    temperature?: number;
    maxTokens?: number;
    topP?: number;
  };

  @Prop({ default: true })
  isActive: boolean;

  @Prop({ default: 0 })
  costPer1kInput: number; // 成本估算

  @Prop({ default: 0 })
  costPer1kOutput: number;

  @Prop({ default: false })
  isVisionCapable: boolean; // Whether the provider supports image input
}

export const LLMProviderConfigSchema =
  SchemaFactory.createForClass(LLMProviderConfig);
