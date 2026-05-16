import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';

export type LLMSceneRouteDocument = LLMSceneRoute & Document;

export enum LLMScene {
  OCR_HANDWRITING = 'ocr_handwriting', // 手写识别
  OCR_PRINT = 'ocr_print', // 印刷体识别
  REASONING_STRONG = 'reasoning_strong', // 强推理 (解题、画像)
  REASONING_FAST = 'reasoning_fast', // 快推理 (简单对话)
  PARSING_DOC = 'parsing_doc', // 文档解析
  GRADING_DEFAULT = 'grading_default', // 默认阅卷
}

@Schema({ timestamps: true })
export class LLMSceneRoute {
  @Prop({ required: true, unique: true, enum: LLMScene })
  scene: string;

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'LLMProviderConfig',
    required: true,
  })
  primaryProviderId: string; // 指向 LLMProviderConfig._id

  @Prop({
    type: [{ type: MongooseSchema.Types.ObjectId, ref: 'LLMProviderConfig' }],
    default: [],
  })
  fallbackProviderIds: string[]; // 备选模型 ID 列表 (顺序优先)

  @Prop({ default: 30000 })
  timeoutMs: number; // 场景特定超时时间

  @Prop()
  systemPromptTemplateId?: string; // 默认绑定的系统提示词 ID
}

export const LLMSceneRouteSchema = SchemaFactory.createForClass(LLMSceneRoute);
