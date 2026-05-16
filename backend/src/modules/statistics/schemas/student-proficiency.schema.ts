import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';

@Schema({ timestamps: true })
export class StudentProficiency extends Document {
  @Prop({ required: true, unique: true, index: true })
  studentId: string;

  // 知识点能力值 (扁平化存储，Key为 KnowledgePoint ID)
  @Prop({ type: Object, default: {} })
  knowledgePoints: {
    [kpId: string]: {
      score: number; // 0-100 能力值
      mistakeCount: number; // 累计错题数
      lastUpdate: Date;
      trend: 'UP' | 'DOWN' | 'STABLE';
    };
  };

  // 题型掌握度 (Key为 QuestionPattern ID)
  @Prop({ type: Object, default: {} })
  questionPatterns: {
    [patternId: string]: {
      masteryLevel: string; // 'S', 'A', 'B', 'C', 'D'
      consecutiveCorrect: number; // 连续做对次数
      lastMistakeDate?: Date;
    };
  };

  // 总体预估分
  @Prop({ default: 0 })
  predictedScore: number;
}

export const StudentProficiencySchema =
  SchemaFactory.createForClass(StudentProficiency);
