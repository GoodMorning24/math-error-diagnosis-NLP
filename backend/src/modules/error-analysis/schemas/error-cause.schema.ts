import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export enum ErrorCategory {
  CALCULATION = 'CALCULATION', // 计算失误 (低干预)
  CONCEPT = 'CONCEPT', // 概念不清 (高干预：回溯知识点)
  STRATEGY = 'STRATEGY', // 策略/方法错误 (中干预：同题型变式)
  READING = 'READING', // 审题错误 (中干预：易错点训练)
  LOGIC = 'LOGIC', // 逻辑推理中断 (高干预)
  OTHER = 'OTHER',
}

@Schema({ timestamps: true })
export class ErrorCause extends Document {
  @Prop({ required: true, unique: true })
  code: string; // 错误编码 (e.g., "ERR_CALC_01")

  @Prop({ required: true, enum: ErrorCategory })
  category: ErrorCategory;

  @Prop({ required: true })
  name: string; // 归因名称 (e.g., "公式符号记忆偏差")

  @Prop()
  description: string; // 详细描述

  @Prop()
  remediationAdvice: string; // 默认的补救建议 (AI 提示语)

  @Prop({ default: 1 })
  severity: number; // 严重程度 (1-5)，影响复习日程的优先级
}

export const ErrorCauseSchema = SchemaFactory.createForClass(ErrorCause);
