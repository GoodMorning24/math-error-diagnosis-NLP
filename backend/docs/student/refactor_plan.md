# 学生管理系统重构计划书 (Student Management System Refactor Plan)

## 1. 背景与目标

基于高中数学顶尖教研员的教学逻辑与错因诊断系统需求，现有学生管理功能需要从基础的信息记录转向**深度错因画像与智能诊断导向**。

### 核心目标：
- **高准确性分析**：基于学生历史多套试卷（至少10套）进行交叉比对，构建精准的错因模型。
- **低交互负担**：通过前置的大量历史数据分析，减少用户后续的手动输入，实现系统主动诊断。
- **闭环管理**：形成“多卷录入 -> AI画像 -> 错因库建立 -> 精准纠错 -> 动态更新”的完整闭环。

---

## 2. 数据结构设计 (Data Structure Design)

### 2.1 核心学生实体 (Student Entity)
基于现有 `backend/src/modules/grading/schemas/student.schema.ts` 扩展。

```typescript
// backend/src/modules/student/schemas/student.schema.ts

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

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
export class Student extends Document {
  // --- 现有字段保持不变 ---
  @Prop({ required: true, unique: true })
  studentNumber: string; // 学号

  @Prop({ required: true })
  name: string;

  @Prop()
  grade: string;

  @Prop()
  class: string; // 班级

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

  // 关联字段 (不直接嵌入大数组，使用引用或在子表中存 studentId)
  // mistakeBook: 关联 MistakeRecord 集合
  // examHistory: 关联 Exam/StudentAnswer 集合
}

export const StudentSchema = SchemaFactory.createForClass(Student);
```

### 2.2 关联数据结构 (Related Structures)

需要在 `MistakeRecord` 等其他 Schema 中明确关联逻辑。

```typescript
// 错题记录 (示意)
export interface MistakeRecord {
  studentId: string; // 关联 Student
  examId: string;
  questionId: string;
  mistakeType: string; // E01-E10
  aiAnalysis: string; // 具体分析
  status: 'PENDING' | 'RESOLVED';
}
```

---

## 3. LLM 管理与协作机制 (LLM Management)

为支持“高准确性分析”和“主动诊断”，需要构建独立的 LLM 服务层。

### 3.1 模块职责
创建一个 `LLMService` (或独立 Module)，负责统一管理所有 AI 调用。

### 3.2 功能规划

#### A. 模型与供应商管理 (Model Provider Manager)
- **多模型支持**：配置 DeepSeek, GPT-4, Claude 等不同模型的 API Key 和 Base URL。
- **自动降级/故障转移**：主模型超时或报错时，自动切换备用模型。
- **配置化**：通过 `llm.config.ts` 管理参数 (Temperature, MaxTokens)。

#### B. 提示词工程管理 (Prompt Engineering System)
- **提示词模板库 (Prompt Registry)**：
  - 将 Prompt 这里的硬编码改为模板文件或数据库存储。
  - 示例模板 ID: `DIAGNOSIS_LEVEL_ASSESSMENT`, `MISTAKE_CAUSE_ANALYSIS`, `STUDY_PLAN_GENERATION`.
- **动态参数注入**：运行时注入 `StudentProfile`, `ExamData`, `MistakeHistory` 等上下文。
- **版本控制**：记录 Prompt 版本，便于 A/B 测试效果 (如 v1.0 vs v1.1)。

#### C. 上下文窗口管理 (Context Management)
- **历史截断**：在分析“多套试卷”时，智能筛选关键信息（如只取最近5次考试的错题摘要），避免 Token 溢出。
- **Token 估算**：调用前预估消耗。

### 3.3 LLM 接口定义示例

```typescript
interface LLMRequest {
  templateId: string; // 调用的提示词模板ID
  variables: Record<string, any>; // 模板变量
  model?: string; // 指定模型 (可选)
}

interface LLMResponse {
  content: string; // AI 返回的文本
  usage: { promptTokens: number; completionTokens: number };
  raw: any; // 原始响应
}

// Service 方法
async function analyzeMistakeCause(question: string, studentAnswer: string): Promise<string> {
    return llmService.execute({
        templateId: 'MISTAKE_CAUSE_ANALYSIS_V1',
        variables: { question, studentAnswer }
    });
}
```

---

## 4. 业务流程与 LLM 配合

### 4.1 初始化画像生成
1. **触发**：学生上传第 10 套试卷。
2. **数据准备**：聚合前 10 套试卷的 `OCR识别结果` + `老师评分` + `错题列表`。
3. **LLM 调用**：
   - 模板：`INITIAL_PROFILE_GENERATION`
   - 输入：10套卷的得分分布、错题类型的统计分布。
   - 输出：JSON 格式的 `levelInfo`, `knowledgeWeaknesses`, `abilityHierarchy`。
4. **持久化**：更新 `Student` 实体。

### 4.2 错因智能归因
1. **触发**：新错题入库。
2. **LLM 调用**：
   - 模板：`MISTAKE_REASONING_CHAIN` (CoT)
   - 输入：题目内容 + 学生错误步骤。
   - 任务：从 E01-E10 中选择最匹配的错误类型，并生成一句话“推断原因”。
3. **反馈闭环**：若老师手动修改了 AI 的归因，将此 Case 存入 `FewShotExamples` 库，用于优化后续 Prompt。

---

## 5. 阶段性开发计划 (Updated)

1. **Phase 1: 实体与数据层重构**
   - 迁移/重构 `Student` Schema，添加新字段。
   - 编写 Migration 脚本处理旧数据（如果有）。

2. **Phase 2: LLM 基础服务搭建**
   - 建立 `LLMModule`。
   - 实现 Prompt 模板加载器。
   - 对接 DeepSeek/OpenAI API。

3. **Phase 3: 业务逻辑实现**
   - 实现 10 套卷上传检查逻辑。
   - 开发“初始化画像生成”的 Job/Service。
   - 开发“错题归因”流程。

4. **Phase 4: 接口层与前端对接**
   - 更新 `StudentController`。
   - 输出 Swagger 文档供前端调用。

---

## 6. 审核与确认
- [x] 字段 `school` 仅作为 String 存储
- [√] LLM 管理需要独立的数据库表存储 Prompt 版本？