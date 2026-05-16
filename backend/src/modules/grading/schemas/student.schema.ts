import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, HydratedDocument } from 'mongoose';

export type StudentDocument = HydratedDocument<Student>;

// 子文档：学生层级信息
@Schema({ _id: false })
export class StudentLevelInfo {
  @Prop({ required: true, enum: ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7'] })
  levelCode: string; // 层级代码

  @Prop({ required: true })
  levelName: string; // 层级名称 (如: 荣耀顶尖层)

  @Prop({ required: true })
  scoreBand: string; // 分数段 (如: 140-150)
}

// 子文档：能力与知识画像
@Schema({ _id: false })
export class StudentProfile {
  @Prop({ type: [String], default: [] })
  knowledgeWeaknesses: string[]; // 知识短板模块 (如: 解析几何运算)

  @Prop({ type: Map, of: String }) // Key: 能力维度(分析/推理/计算/迁移), Value: 评级(High/Medium/Low)
  abilityHierarchy: Map<string, string>;
}

// 子文档：初始化状态
@Schema({ _id: false })
export class InitialUploadStatus {
  @Prop({ default: true })
  isFirstTime: boolean;

  @Prop({ default: false })
  requirementMet: boolean; // 是否满足10套试卷约束

  @Prop({ default: 0 })
  uploadedCount: number; // 当前已上传历史试卷数
}

// 子文档：统计数据
@Schema({ _id: false })
export class StudentStatistics {
  // 错因频率 (Key: E01-E08, Value: count)
  @Prop({ type: Map, of: Number, default: {} })
  causeFrequency: Map<string, number>;

  // 趋势数据可以单独存或者作为复杂对象
  @Prop({ type: Object })
  trendData: any;
}

@Schema({ timestamps: true })
export class Student {
  @Prop({ required: true, unique: true })
  studentNumber: string;

  @Prop({ required: true })
  name: string;

  @Prop()
  grade: string;

  @Prop()
  class: string;

  @Prop()
  remark?: string;

  // --- 新增扩展字段 ---

  @Prop()
  school: string; // 学校 (新增，用于多校区管理)

  @Prop({ type: StudentLevelInfo })
  levelInfo: StudentLevelInfo;

  @Prop({ type: StudentProfile })
  profile: StudentProfile;

  @Prop({ type: InitialUploadStatus, default: () => ({}) })
  initialUploadStatus: InitialUploadStatus;

  @Prop({ type: StudentStatistics, default: () => ({}) })
  statistics: StudentStatistics;
}

export const StudentSchema = SchemaFactory.createForClass(Student);

// Index for efficient student queries
StudentSchema.index({ studentNumber: 1 });
StudentSchema.index({ school: 1, grade: 1, class: 1 });
StudentSchema.index({ name: 'text', studentNumber: 'text' });
