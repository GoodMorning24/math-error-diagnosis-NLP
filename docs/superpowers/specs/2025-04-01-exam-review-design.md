# 试卷点评功能设计文档

**创建日期**: 2025-04-01
**状态**: 已批准
**版本**: 1.0

---

## 一、功能概述

试卷点评是一个独立的功能模块，供教师上传试卷图片、进行跨页切题、AI 识别为 Markdown 格式，并基于双模型分析生成试卷点评报告。

### 核心功能范围（MVP）
1. **图片上传** - 支持多图拖拽上传，可重排
2. **跨页切题** - 支持 2-3 页跨页切题
3. **AI 识别** - 识别结果为 Markdown 格式（非结构化）
4. **手动修正** - 教师可编辑修正识别的 MD 内容
5. **双模型分析** - 两个 LLM 并行分析，合并相似内容，冲突内容并排展示

### 不包含
- 题目结构化数据存储
- 题库入库功能
- 逐题点评（仅整卷总体分析）

---

## 二、数据模型设计

### ExamReview 实体

```typescript
// backend/src/modules/exam-review/schemas/exam-review.schema.ts
@Schema({ timestamps: true })
export class ExamReview {
  @Prop({ required: true })
  name: string;                        // 试卷名称

  @Prop({ required: true, enum: SubjectEnum })
  subject: SubjectEnum;                // 科目

  @Prop({ required: true, enum: GradeEnum })
  grade: GradeEnum;                    // 年级

  @Prop({ type: Date })
  examDate?: Date;                     // 考试日期

  // 原始图片
  @Prop({ type: [ExamReviewImageSchema], default: [] })
  images: ExamReviewImage[];

  // 切片信息
  @Prop({ type: [ExamReviewSliceSchema], default: [] })
  slices: ExamReviewSlice[];

  // 识别结果（Markdown 格式）
  @Prop({ type: Object, default: {} })
  recognizedContent: {
    fullMarkdown: string;              // 完整试卷 MD
    questionMarkdowns: {
      sliceId: string;
      markdown: string;
      editedMarkdown?: string;         // 老师修正后的内容
    }[];
  };

  // 分析结果（双模型对比）
  @Prop({ type: Object, default: {} })
  analysisResults: {
    providerAnalyses: ProviderAnalysis[];
    mergedAnalysis: MergedAnalysisItem[];
    confidenceScore: number;           // 0-100
  };

  @Prop({ default: Date.now })
  createdAt: Date;

  @Prop({ default: Date.now })
  updatedAt: Date;
}
```

### ExamReviewImage

```typescript
@Schema({ _id: false })
export class ExamReviewImage {
  @Prop({ required: true })
  id: string;

  @Prop({ required: true })
  url: string;                         // 图片 URL

  @Prop({ required: true })
  pageIndex: number;                   // 页码

  @Prop({ required: true })
  width: number;

  @Prop({ required: true })
  height: number;
}
```

### ExamReviewSlice

```typescript
@Schema({ _id: false })
export class ExamReviewSlice {
  @Prop({ required: true })
  id: string;

  @Prop({ required: true })
  imageUrl: string;

  @Prop({ type: [String], default: [] })
  sourceImageIds: string[];            // 跨页时多个来源

  @Prop({ type: Object })
  bbox?: BBoxPoints;

  @Prop({ default: false })
  isCrossPage: boolean;

  @Prop({ type: Object })
  crossPageInfo?: {
    pageIndices: number[];
    regions: BBoxPoints[];
  };
}
```

### MergedAnalysisItem

```typescript
@Schema({ _id: false })
export class MergedAnalysisItem {
  @Prop({ required: true })
  type: 'consensus' | 'conflict' | 'unique';  // 共识/冲突/独有

  @Prop({ required: true, default: 0 })
  order: number;

  @Prop({ required: true })
  dimension: string;                   // 分析维度

  @Prop()
  content?: string;                    // 合并后的内容（consensus/unique）

  @Prop()
  model1Content?: string;              // 模型1观点（conflict）

  @Prop()
  model2Content?: string;              // 模型2观点（conflict）

  @Prop({ required: true })
  confidence: number;                  // 置信度 0-1

  @Prop({ type: Object })
  metadata?: {
    similarityScore?: number;          // 相似度分数
    mergeReason?: string;              // 合并原因说明
  };
}
```

---

## 三、前端组件设计

### 页面结构

```
frontend/src/views/ExamReview.vue
├── Header: 试卷信息表单
├── Step 1: 图片上传
│   ├── UploadArea (拖拽上传)
│   └── ImagePreview (缩略图网格，支持重排)
├── Step 2: 跨页切题
│   ├── ModeSelector (单页/双页/三页)
│   ├── StartPageSelector
│   ├── SlicingDialog (全屏 SmartBoard)
│   └── SlicePreview (切片网格)
├── Step 3: 识别结果
│   ├── MarkdownEditor (支持实时预览)
│   └── SliceMDView (切片与MD对照)
└── Step 4: 分析报告
    ├── GenerateButton (触发双模型分析)
    ├── ConsensusView (共识观点)
    ├── ConflictView (冲突观点并排)
    └── ConfidenceScore (置信度展示)
```

### 复用组件

| 组件 | 用途 |
|------|------|
| `SmartBoard.vue` | 切题画板（支持跨页扩展模式） |
| `QuestionRegionEditorDialog.vue` | 区域编辑对话框 |
| `ImageKit` | 跨页图片合并工具 |
| `MathRenderer.vue` | 数学公式渲染 |

### 新增组件

| 组件 | 说明 |
|------|------|
| `MarkdownEditor.vue` | MD 编辑器，支持分屏预览 |
| `ConsensusConflictView.vue` | 共识/冲突观点展示 |

---

## 四、后端模块设计

### 目录结构

```
backend/src/modules/exam-review/
├── exam-review.controller.ts    # API 路由
├── exam-review.service.ts       # 核心业务逻辑
├── exam-review.module.ts        # 模块定义
├── analysis-merge.service.ts    # 分析合并服务
├── schemas/
│   ├── exam-review.schema.ts
│   └── analysis-merge.schema.ts
└── dto/
    ├── create-review.dto.ts
    ├── update-markdown.dto.ts
    └── analysis-result.dto.ts
```

### API 设计

```
POST   /api/exam-review                    # 创建试卷点评
PUT    /api/exam-review/:id                # 更新基本信息
DELETE /api/exam-review/:id                # 删除

POST   /api/exam-review/:id/images         # 上传图片
DELETE /api/exam-review/:id/images/:imgId  # 删除图片
PUT    /api/exam-review/:id/images/reorder # 图片重排

POST   /api/exam-review/:id/slices         # 保存切片
DELETE /api/exam-review/:id/slices/:sliceId

POST   /api/exam-review/:id/recognize      # AI 识别为 MD
PUT    /api/exam-review/:id/markdown       # 修正 MD 内容

POST   /api/exam-review/:id/analyze        # 双模型分析
GET    /api/exam-review/:id/analysis       # 获取分析结果
POST   /api/exam-review/:id/analyze/regenerate # 重新生成
```

---

## 五、双模型分析合并策略

### 分析模型配置

```typescript
const REVIEW_ANALYSIS_PROVIDERS = [
  { provider: 'deepseek', model: 'deepseek-chat' },
  { provider: 'doubao', model: 'doubao-seed-1-8-251228' },
] as const;
```

### 合并算法流程

```typescript
// 1. 并行调用两个模型
const [result1, result2] = await Promise.allSettled([
  callLLM(provider1, markdown, subject),
  callLLM(provider2, markdown, subject),
]);

// 2. 提取分析项
const items1 = extractAnalysisItems(result1);
const items2 = extractAnalysisItems(result2);

// 3. 计算相似度矩阵
const similarityMatrix = computeSimilarity(items1, items2);

// 4. 合并策略
const merged = [];
const used1 = new Set();
const used2 = new Set();

for (const [i, j] of findBestMatches(similarityMatrix)) {
  if (similarityMatrix[i][j] > 0.7) {
    // 高相似度 → 合并为共识
    merged.push({
      type: 'consensus',
      dimension: mergeDimension(items1[i], items2[j]),
      content: mergeContent(items1[i], items2[j]),
      confidence: 0.8 + similarityMatrix[i][j] * 0.2,
    });
    used1.add(i);
    used2.add(j);
  } else if (similarityMatrix[i][j] > 0.3) {
    // 中等相似度 → 冲突并排
    merged.push({
      type: 'conflict',
      dimension: items1[i].dimension,
      model1Content: items1[i].content,
      model2Content: items2[j].content,
      confidence: 0.4,
    });
    used1.add(i);
    used2.add(j);
  }
}

// 添加独有内容
addUniqueItems(merged, items1, used1, 'model1');
addUniqueItems(merged, items2, used2, 'model2');

// 5. 计算整体置信度
const confidenceScore = calculateOverallConfidence(merged);
```

### 相似度计算

```typescript
// 使用文本相似度（余弦相似度或编辑距离）
function calculateSimilarity(item1: AnalysisItem, item2: AnalysisItem): number {
  const dimSim = textSimilarity(item1.dimension, item2.dimension);
  const contentSim = textSimilarity(item1.content, item2.content);
  return dimSim * 0.3 + contentSim * 0.7;
}

function textSimilarity(s1: string, s2: string): number {
  // 简化实现：使用编辑距离或词向量余弦相似度
  // 实际可考虑调用 embedding API
}
```

---

## 六、支持的高中科目

```typescript
enum SubjectEnum {
  CHINESE = '语文',
  MATH = '数学',
  ENGLISH = '英语',
  PHYSICS = '物理',
  CHEMISTRY = '化学',
  BIOLOGY = '生物',
  HISTORY = '历史',
  GEOGRAPHY = '地理',
  POLITICS = '政治'
}

enum GradeEnum {
  GRADE_10 = '高一',
  GRADE_11 = '高二',
  GRADE_12 = '高三'
}
```

识别和分析时将科目作为上下文传递给 LLM。

---

## 七、与现有功能对比

| 功能 | 图片创建题目 | 试卷点评 |
|------|-------------|----------|
| 目的 | 题库入库 | 试卷点评 |
| 数据格式 | 结构化 Question | Markdown |
| 存储 | Question, BankQuestion | ExamReview |
| 跨页切题 | 支持（复用 SmartBoard） | 支持（复用 SmartBoard） |
| 分析 | 无 | 双模型合并 |
| 用户 | 题库管理员 | 教师 |

---

## 八、实现优先级

### Phase 1 (MVP)
- [ ] 创建 ExamReview 数据模型
- [ ] 图片上传 + 预览
- [ ] 单页切题
- [ ] AI 识别为 Markdown
- [ ] 基础 MD 编辑器

### Phase 2 (跨页支持)
- [ ] 双页切题模式
- [ ] 三页切题模式
- [ ] 跨页切片合并

### Phase 3 (分析合并)
- [ ] 双模型并行调用
- [ ] 相似度计算
- [ ] 合并算法实现
- [ ] 共识/冲突视图

---

## 九、技术栈

- **前端**: Vue 3 + Element Plus + Tailwind CSS
- **后端**: NestJS + Mongoose
- **LLM**: DeepSeek + Doubao (复用现有 LLMService)
- **Markdown**: `markdown-it` + `highlight.js`
- **图片处理**: 复用 ImageKit 工具类

---

## 十、风险与备注

1. **Markdown 质量依赖 LLM** - 不同科目识别效果可能差异较大
2. **相似度算法精度** - 初期可用简单算法，后续可升级为 embedding
3. **图片存储成本** - 需考虑 OSS 集成
4. **跨页切题复杂度** - 三页切题的用户交互需要仔细设计
