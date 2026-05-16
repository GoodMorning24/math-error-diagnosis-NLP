import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  Document,
  HydratedDocument,
  Schema as MongooseSchema,
  Types,
} from 'mongoose';
import { QuestionType } from '../../../shared/types';

export type BankQuestionDocument = HydratedDocument<BankQuestion>;

@Schema({ timestamps: true })
export class BankQuestion {
  @Prop({ required: true })
  content: string;

  @Prop({ required: true, enum: QuestionType })
  type: QuestionType;

  @Prop({ type: [String] })
  options?: string[];

  @Prop({ required: true })
  answer: string;

  @Prop()
  analysis?: string;

  @Prop()
  thought?: string;

  // --- 新增: 题型系统关联 ---

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'QuestionPattern',
    index: true,
  })
  patternId?: string; // 关联标准题型 (Question Pattern)

  // 试题特有的解题步骤映射 (如果该题步骤与标准题型有细微差异)
  @Prop([
    {
      stepIndex: Number,
      specificDetail: String,
    },
  ])
  stepVariations?: {
    stepIndex: number;
    specificDetail: string;
  }[];

  // --- End 新增 ---

  @Prop({ type: [String], default: [] })
  methods: string[];

  @Prop()
  origin?: string;

  @Prop({
    type: [{ type: Types.ObjectId, ref: 'KnowledgePoint' }],
    default: [],
  })
  knowledgePoints: Types.ObjectId[];

  @Prop({ default: 3 })
  difficulty: number;

  @Prop()
  categoryTag?: string; // 原始导入时的标签 (e.g. "题型1...")

  @Prop({ type: MongooseSchema.Types.Mixed })
  source?: {
    year?: number;
    region?: string;
    school?: string;
    examType?: string;
    provider?: string;
  };

  @Prop({ required: true, index: true })
  md5: string;
}

export const BankQuestionSchema = SchemaFactory.createForClass(BankQuestion);
