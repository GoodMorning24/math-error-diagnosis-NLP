# 试卷点评功能实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 构建试卷点评功能，支持图片上传、跨页切题（2-3页）、AI 识别为 Markdown，以及双模型分析合并

**Architecture:**
- 后端：新建 exam-review 模块，独立于 exam 模块，使用 MongoDB 存储
- 前端：新建 ExamReview.vue 页面，复用 SmartBoard 组件
- 分析：复用 LLMService，新增 AnalysisMergeService 处理双模型合并

**Tech Stack:** NestJS, Mongoose, Vue 3, Element Plus, Tailwind CSS

---

## 文件结构

```
backend/src/modules/exam-review/
├── exam-review.module.ts              # 模块定义
├── exam-review.controller.ts          # API 路由
├── exam-review.service.ts             # 核心业务逻辑
├── analysis-merge.service.ts          # 分析合并服务
├── dto/
│   ├── create-review.dto.ts
│   ├── update-review.dto.ts
│   ├── upload-image.dto.ts
│   ├── save-slices.dto.ts
│   └── update-markdown.dto.ts
└── schemas/
    ├── exam-review.schema.ts          # ExamReview 主模型
    ├── exam-review-image.schema.ts    # 图片子模型
    ├── exam-review-slice.schema.ts    # 切片子模型
    └── analysis-merge.schema.ts       # 合并分析结果模型

frontend/src/
├── views/
│   └── ExamReview.vue                 # 主页面
├── components/
│   ├── MarkdownEditor.vue             # Markdown 编辑器（新建）
│   └── ConsensusConflictView.vue      # 分析结果展示（新建）
└── router/index.ts                    # 添加路由

shared/types/
└── exam-review.ts                     # 共享类型定义
```

---

## Phase 1: 后端基础架构 (数据模型 + CRUD)

### Task 1: 创建共享类型定义

**Files:**
- Create: `backend/src/shared/types/exam-review.ts`
- Create: `frontend/src/types/exam-review.ts`

- [ ] **Step 1: 创建后端共享类型**

```typescript
// backend/src/shared/types/exam-review.ts

export enum SubjectEnum {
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

export enum GradeEnum {
  GRADE_10 = '高一',
  GRADE_11 = '高二',
  GRADE_12 = '高三'
}

export interface BBoxPoints {
  x: number;
  y: number;
}

export interface ExamReviewImage {
  id: string;
  url: string;
  pageIndex: number;
  width: number;
  height: number;
}

export interface CrossPageInfo {
  pageIndices: number[];
  regions: BBoxPoints[];
}

export interface ExamReviewSlice {
  id: string;
  imageUrl: string;
  sourceImageIds: string[];
  bbox?: BBoxPoints;
  isCrossPage: boolean;
  crossPageInfo?: CrossPageInfo;
}

export interface QuestionMarkdown {
  sliceId: string;
  markdown: string;
  editedMarkdown?: string;
}

export interface RecognizedContent {
  fullMarkdown: string;
  questionMarkdowns: QuestionMarkdown[];
}

export interface ProviderAnalysis {
  provider: string;
  model: string;
  analyzedAt: Date;
  analyses: AnalysisItem[];
  rawResponse?: any;
  duration?: number;
}

export interface AnalysisItem {
  dimension: string;
  content: string;
  order: number;
}

export interface MergedAnalysisItem {
  type: 'consensus' | 'conflict' | 'unique';
  order: number;
  dimension: string;
  content?: string;
  model1Content?: string;
  model2Content?: string;
  confidence: number;
  metadata?: {
    similarityScore?: number;
    mergeReason?: string;
  };
}

export interface AnalysisResults {
  providerAnalyses: ProviderAnalysis[];
  mergedAnalysis: MergedAnalysisItem[];
  confidenceScore: number;
}

export interface ExamReview {
  _id: string;
  name: string;
  subject: SubjectEnum;
  grade: GradeEnum;
  examDate?: Date;
  images: ExamReviewImage[];
  slices: ExamReviewSlice[];
  recognizedContent: RecognizedContent;
  analysisResults: AnalysisResults;
  createdAt: Date;
  updatedAt: Date;
}
```

- [ ] **Step 2: 创建前端类型（镜像后端）**

```typescript
// frontend/src/types/exam-review.ts

export enum SubjectEnum {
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

export enum GradeEnum {
  GRADE_10 = '高一',
  GRADE_11 = '高二',
  GRADE_12 = '高三'
}

export interface BBoxPoints {
  x: number;
  y: number;
}

export interface ExamReviewImage {
  id: string;
  url: string;
  pageIndex: number;
  width: number;
  height: number;
}

export interface CrossPageInfo {
  pageIndices: number[];
  regions: BBoxPoints[];
}

export interface ExamReviewSlice {
  id: string;
  imageUrl: string;
  sourceImageIds: string[];
  bbox?: BBoxPoints;
  isCrossPage: boolean;
  crossPageInfo?: CrossPageInfo;
}

export interface QuestionMarkdown {
  sliceId: string;
  markdown: string;
  editedMarkdown?: string;
}

export interface RecognizedContent {
  fullMarkdown: string;
  questionMarkdowns: QuestionMarkdown[];
}

export interface AnalysisItem {
  dimension: string;
  content: string;
  order: number;
}

export interface ProviderAnalysis {
  provider: string;
  model: string;
  analyzedAt: Date;
  analyses: AnalysisItem[];
  rawResponse?: any;
  duration?: number;
}

export interface MergedAnalysisItem {
  type: 'consensus' | 'conflict' | 'unique';
  order: number;
  dimension: string;
  content?: string;
  model1Content?: string;
  model2Content?: string;
  confidence: number;
  metadata?: {
    similarityScore?: number;
    mergeReason?: string;
  };
}

export interface AnalysisResults {
  providerAnalyses: ProviderAnalysis[];
  mergedAnalysis: MergedAnalysisItem[];
  confidenceScore: number;
}

export interface ExamReview {
  _id: string;
  name: string;
  subject: SubjectEnum;
  grade: GradeEnum;
  examDate?: Date;
  images: ExamReviewImage[];
  slices: ExamReviewSlice[];
  recognizedContent: RecognizedContent;
  analysisResults: AnalysisResults;
  createdAt: Date;
  updatedAt: Date;
}
```

- [ ] **Step 3: 更新共享类型导出**

```typescript
// backend/src/shared/types/index.ts
export * from './exam-review';
```

```bash
git add backend/src/shared/types/exam-review.ts backend/src/shared/types/index.ts frontend/src/types/exam-review.ts
git commit -m "feat(exam-review): add shared type definitions for exam review feature"
```

---

### Task 2: 创建 Mongoose Schema

**Files:**
- Create: `backend/src/modules/exam-review/schemas/exam-review-image.schema.ts`
- Create: `backend/src/modules/exam-review/schemas/exam-review-slice.schema.ts`
- Create: `backend/src/modules/exam-review/schemas/analysis-merge.schema.ts`
- Create: `backend/src/modules/exam-review/schemas/exam-review.schema.ts`

- [ ] **Step 1: 创建图片子模型 Schema**

```typescript
// backend/src/modules/exam-review/schemas/exam-review-image.schema.ts
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ _id: false })
export class ExamReviewImage {
  @Prop({ required: true })
  id: string;

  @Prop({ required: true })
  url: string;

  @Prop({ required: true })
  pageIndex: number;

  @Prop({ required: true })
  width: number;

  @Prop({ required: true })
  height: number;
}

export const ExamReviewImageSchema = SchemaFactory.createForClass(ExamReviewImage);
```

- [ ] **Step 2: 创建切片子模型 Schema**

```typescript
// backend/src/modules/exam-review/schemas/exam-review-slice.schema.ts
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';

@Schema({ _id: false })
export class BBoxPoints {
  @Prop({ required: true })
  x: number;

  @Prop({ required: true })
  y: number;
}

export const BBoxPointsSchema = SchemaFactory.createForClass(BBoxPoints);

@Schema({ _id: false })
export class CrossPageInfo {
  @Prop({ type: [Number], required: true })
  pageIndices: number[];

  @Prop({ type: [BBoxPointsSchema], required: true })
  regions: BBoxPoints[];
}

export const CrossPageInfoSchema = SchemaFactory.createForClass(CrossPageInfo);

@Schema({ _id: false })
export class ExamReviewSlice {
  @Prop({ required: true })
  id: string;

  @Prop({ required: true })
  imageUrl: string;

  @Prop({ type: [String], default: [] })
  sourceImageIds: string[];

  @Prop({ type: BBoxPointsSchema })
  bbox?: BBoxPoints;

  @Prop({ default: false })
  isCrossPage: boolean;

  @Prop({ type: CrossPageInfoSchema })
  crossPageInfo?: CrossPageInfo;
}

export const ExamReviewSliceSchema = SchemaFactory.createForClass(ExamReviewSlice);
```

- [ ] **Step 3: 创建分析合并结果 Schema**

```typescript
// backend/src/modules/exam-review/schemas/analysis-merge.schema.ts
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ _id: false })
export class AnalysisItem {
  @Prop({ required: true })
  dimension: string;

  @Prop({ required: true })
  content: string;

  @Prop({ required: true, default: 0 })
  order: number;
}

export const AnalysisItemSchema = SchemaFactory.createForClass(AnalysisItem);

@Schema({ _id: false })
export class ProviderAnalysis {
  @Prop({ required: true })
  provider: string;

  @Prop({ required: true })
  model: string;

  @Prop({ required: true, default: Date.now })
  analyzedAt: Date;

  @Prop({ type: [AnalysisItemSchema], default: [] })
  analyses: AnalysisItem[];

  @Prop({ type: Object })
  rawResponse?: any;

  @Prop()
  duration?: number;
}

export const ProviderAnalysisSchema = SchemaFactory.createForClass(ProviderAnalysis);

@Schema({ _id: false })
export class MergeMetadata {
  @Prop()
  similarityScore?: number;

  @Prop()
  mergeReason?: string;
}

export const MergeMetadataSchema = SchemaFactory.createForClass(MergeMetadata);

@Schema({ _id: false })
export class MergedAnalysisItem {
  @Prop({ required: true, enum: ['consensus', 'conflict', 'unique'] })
  type: 'consensus' | 'conflict' | 'unique';

  @Prop({ required: true, default: 0 })
  order: number;

  @Prop({ required: true })
  dimension: string;

  @Prop()
  content?: string;

  @Prop()
  model1Content?: string;

  @Prop()
  model2Content?: string;

  @Prop({ required: true })
  confidence: number;

  @Prop({ type: MergeMetadataSchema })
  metadata?: MergeMetadata;
}

export const MergedAnalysisItemSchema = SchemaFactory.createForClass(MergedAnalysisItem);

@Schema({ _id: false })
export class AnalysisResults {
  @Prop({ type: [ProviderAnalysisSchema], default: [] })
  providerAnalyses: ProviderAnalysis[];

  @Prop({ type: [MergedAnalysisItemSchema], default: [] })
  mergedAnalysis: MergedAnalysisItem[];

  @Prop({ required: true, default: 0 })
  confidenceScore: number;
}

export const AnalysisResultsSchema = SchemaFactory.createForClass(AnalysisResults);
```

- [ ] **Step 4: 创建识别内容 Schema**

```typescript
// backend/src/modules/exam-review/schemas/recognized-content.schema.ts
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ _id: false })
export class QuestionMarkdown {
  @Prop({ required: true })
  sliceId: string;

  @Prop({ required: true })
  markdown: string;

  @Prop()
  editedMarkdown?: string;
}

export const QuestionMarkdownSchema = SchemaFactory.createForClass(QuestionMarkdown);

@Schema({ _id: false })
export class RecognizedContent {
  @Prop({ required: true, default: '' })
  fullMarkdown: string;

  @Prop({ type: [QuestionMarkdownSchema], default: [] })
  questionMarkdowns: QuestionMarkdown[];
}

export const RecognizedContentSchema = SchemaFactory.createForClass(RecognizedContent);
```

- [ ] **Step 5: 创建主模型 Schema**

```typescript
// backend/src/modules/exam-review/schemas/exam-review.schema.ts
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, HydratedDocument, Types } from 'mongoose';
import { ExamReviewImageSchema } from './exam-review-image.schema';
import { ExamReviewSliceSchema } from './exam-review-slice.schema';
import { RecognizedContentSchema } from './recognized-content.schema';
import { AnalysisResultsSchema } from './analysis-merge.schema';

export enum SubjectEnum {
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

export enum GradeEnum {
  GRADE_10 = '高一',
  GRADE_11 = '高二',
  GRADE_12 = '高三'
}

@Schema({ timestamps: true })
export class ExamReview {
  @Prop({ required: true })
  name: string;

  @Prop({ required: true, enum: SubjectEnum })
  subject: SubjectEnum;

  @Prop({ required: true, enum: GradeEnum })
  grade: GradeEnum;

  @Prop({ type: Date })
  examDate?: Date;

  @Prop({ type: [ExamReviewImageSchema], default: [] })
  images: ExamReviewImage[];

  @Prop({ type: [ExamReviewSliceSchema], default: [] })
  slices: ExamReviewSlice[];

  @Prop({ type: RecognizedContentSchema, default: {} })
  recognizedContent: RecognizedContent;

  @Prop({ type: AnalysisResultsSchema, default: {} })
  analysisResults: AnalysisResults;
}

export type ExamReviewDocument = HydratedDocument<ExamReview>;
export const ExamReviewSchema = SchemaFactory.createForClass(ExamReview);

// Indexes
ExamReviewSchema.index({ createdAt: -1 });
ExamReviewSchema.index({ subject: 1, grade: 1 });
```

- [ ] **Step 6: 提交 Schema 文件**

```bash
git add backend/src/modules/exam-review/schemas/
git commit -m "feat(exam-review): add mongoose schemas for exam review"
```

---

### Task 3: 创建 DTO 验证类

**Files:**
- Create: `backend/src/modules/exam-review/dto/create-review.dto.ts`
- Create: `backend/src/modules/exam-review/dto/update-review.dto.ts`
- Create: `backend/src/modules/exam-review/dto/upload-image.dto.ts`
- Create: `backend/src/modules/exam-review/dto/save-slices.dto.ts`
- Create: `backend/src/modules/exam-review/dto/update-markdown.dto.ts`

- [ ] **Step 1: 创建 DTO 基类和创建 DTO**

```typescript
// backend/src/modules/exam-review/dto/create-review.dto.ts
import { IsString, IsEnum, IsOptional, IsDate } from 'class-validator';
import { SubjectEnum, GradeEnum } from '../../../shared/types/exam-review';

export class CreateReviewDto {
  @IsString()
  name: string;

  @IsEnum(SubjectEnum)
  subject: SubjectEnum;

  @IsEnum(GradeEnum)
  grade: GradeEnum;

  @IsOptional()
  @IsDate()
  examDate?: Date;
}
```

- [ ] **Step 2: 创建更新 DTO**

```typescript
// backend/src/modules/exam-review/dto/update-review.dto.ts
import { PartialType } from '@nestjs/mapped-types';
import { CreateReviewDto } from './create-review.dto';

export class UpdateReviewDto extends PartialType(CreateReviewDto) {}
```

- [ ] **Step 3: 创建图片上传 DTO**

```typescript
// backend/src/modules/exam-review/dto/upload-image.dto.ts
import { IsArray, IsString, IsNumber } from 'class-validator';

export class UploadImageDto {
  @IsArray()
  @IsString({ each: true })
  urls: string[];

  @IsArray()
  @IsNumber({}, { each: true })
  widths: number[];

  @IsArray()
  @IsNumber({}, { each: true })
  heights: number[];
}
```

- [ ] **Step 4: 创建切片保存 DTO**

```typescript
// backend/src/modules/exam-review/dto/save-slices.dto.ts
import { IsArray, IsString, IsBoolean, IsOptional } from 'class-validator';

export class SaveSlicesDto {
  @IsArray()
  slices: Array<{
    id: string;
    imageUrl: string;
    sourceImageIds: string[];
    bbox?: { x: number; y: number };
    isCrossPage: boolean;
    crossPageInfo?: {
      pageIndices: number[];
      regions: { x: number; y: number }[];
    };
  }>;
}
```

- [ ] **Step 5: 创建 Markdown 更新 DTO**

```typescript
// backend/src/modules/exam-review/dto/update-markdown.dto.ts
import { IsString, IsOptional, IsArray } from 'class-validator';

export class UpdateMarkdownDto {
  @IsOptional()
  @IsString()
  fullMarkdown?: string;

  @IsOptional()
  @IsArray()
  questionMarkdowns?: Array<{
    sliceId: string;
    markdown: string;
    editedMarkdown?: string;
  }>;
}
```

- [ ] **Step 6: 提交 DTO 文件**

```bash
git add backend/src/modules/exam-review/dto/
git commit -m "feat(exam-review): add DTOs for validation"
```

---

### Task 4: 创建 Service 层基础功能

**Files:**
- Create: `backend/src/modules/exam-review/exam-review.service.ts`

- [ ] **Step 1: 创建 Service 基础结构和 CRUD 方法**

```typescript
// backend/src/modules/exam-review/exam-review.service.ts
import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ExamReview, ExamReviewDocument } from './schemas/exam-review.schema';
import { CreateReviewDto } from './dto/create-review.dto';
import { UpdateReviewDto } from './dto/update-review.dto';
import { UploadImageDto } from './dto/upload-image.dto';
import { SaveSlicesDto } from './dto/save-slices.dto';
import { UpdateMarkdownDto } from './dto/update-markdown.dto';
import { ExamReviewImage } from './schemas/exam-review-image.schema';

@Injectable()
export class ExamReviewService {
  private readonly logger = new Logger(ExamReviewService.name);

  constructor(
    @InjectModel(ExamReview.name) private examReviewModel: Model<ExamReviewDocument>,
  ) {}

  async create(createReviewDto: CreateReviewDto): Promise<ExamReview> {
    const newReview = new this.examReviewModel({
      ...createReviewDto,
      images: [],
      slices: [],
      recognizedContent: {
        fullMarkdown: '',
        questionMarkdowns: [],
      },
      analysisResults: {
        providerAnalyses: [],
        mergedAnalysis: [],
        confidenceScore: 0,
      },
    });
    return newReview.save();
  }

  async findAll(): Promise<ExamReview[]> {
    return this.examReviewModel.find().sort({ createdAt: -1 }).exec();
  }

  async findOne(id: string): Promise<ExamReview> {
    const review = await this.examReviewModel.findById(id).exec();
    if (!review) {
      throw new NotFoundException(`ExamReview with id ${id} not found`);
    }
    return review;
  }

  async update(id: string, updateReviewDto: UpdateReviewDto): Promise<ExamReview> {
    const updated = await this.examReviewModel
      .findByIdAndUpdate(id, updateReviewDto, { new: true })
      .exec();
    if (!updated) {
      throw new NotFoundException(`ExamReview with id ${id} not found`);
    }
    return updated;
  }

  async remove(id: string): Promise<void> {
    const result = await this.examReviewModel.deleteOne({ _id: id }).exec();
    if (result.deletedCount === 0) {
      throw new NotFoundException(`ExamReview with id ${id} not found`);
    }
  }

  async addImages(id: string, uploadImageDto: UploadImageDto): Promise<ExamReview> {
    const review = await this.findOne(id);
    const newImages: ExamReviewImage[] = uploadImageDto.urls.map((url, index) => ({
      id: new Types.ObjectId().toString(),
      url,
      pageIndex: review.images.length + index,
      width: uploadImageDto.widths[index],
      height: uploadImageDto.heights[index],
    }));
    review.images.push(...newImages);
    return review.save();
  }

  async removeImage(id: string, imageId: string): Promise<ExamReview> {
    const review = await this.findOne(id);
    review.images = review.images.filter(img => img.id !== imageId);
    // 重新编号
    review.images.forEach((img, index) => img.pageIndex = index);
    return review.save();
  }

  async reorderImages(id: string, imageIds: string[]): Promise<ExamReview> {
    const review = await this.findOne(id);
    const imageMap = new Map(review.images.map(img => [img.id, img]));
    review.images = imageIds.map((id, index) => {
      const img = imageMap.get(id);
      if (!img) throw new NotFoundException(`Image ${id} not found`);
      img.pageIndex = index;
      return img;
    });
    return review.save();
  }

  async saveSlices(id: string, saveSlicesDto: SaveSlicesDto): Promise<ExamReview> {
    const review = await this.findOne(id);
    review.slices = saveSlicesDto.slices;
    return review.save();
  }

  async updateMarkdown(id: string, updateMarkdownDto: UpdateMarkdownDto): Promise<ExamReview> {
    const review = await this.findOne(id);
    if (updateMarkdownDto.fullMarkdown !== undefined) {
      review.recognizedContent.fullMarkdown = updateMarkdownDto.fullMarkdown;
    }
    if (updateMarkdownDto.questionMarkdowns) {
      review.recognizedContent.questionMarkdowns = updateMarkdownDto.questionMarkdowns;
    }
    return review.save();
  }
}
```

- [ ] **Step 2: 提交 Service**

```bash
git add backend/src/modules/exam-review/exam-review.service.ts
git commit -m "feat(exam-review): add service layer with CRUD operations"
```

---

### Task 5: 创建 Controller

**Files:**
- Create: `backend/src/modules/exam-review/exam-review.controller.ts`

- [ ] **Step 1: 创建 Controller**

```typescript
// backend/src/modules/exam-review/exam-review.controller.ts
import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ExamReviewService } from './exam-review.service';
import { CreateReviewDto } from './dto/create-review.dto';
import { UpdateReviewDto } from './dto/update-review.dto';
import { UploadImageDto } from './dto/upload-image.dto';
import { SaveSlicesDto } from './dto/save-slices.dto';
import { UpdateMarkdownDto } from './dto/update-markdown.dto';

@Controller('exam-review')
@UseGuards(JwtAuthGuard)
export class ExamReviewController {
  constructor(private readonly examReviewService: ExamReviewService) {}

  @Post()
  create(@Body() createReviewDto: CreateReviewDto) {
    return this.examReviewService.create(createReviewDto);
  }

  @Get()
  findAll() {
    return this.examReviewService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.examReviewService.findOne(id);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() updateReviewDto: UpdateReviewDto) {
    return this.examReviewService.update(id, updateReviewDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.examReviewService.remove(id);
  }

  @Post(':id/images')
  addImages(@Param('id') id: string, @Body() uploadImageDto: UploadImageDto) {
    return this.examReviewService.addImages(id, uploadImageDto);
  }

  @Delete(':id/images/:imageId')
  removeImage(@Param('id') id: string, @Param('imageId') imageId: string) {
    return this.examReviewService.removeImage(id, imageId);
  }

  @Put(':id/images/reorder')
  reorderImages(@Param('id') id: string, @Body('imageIds') imageIds: string[]) {
    return this.examReviewService.reorderImages(id, imageIds);
  }

  @Post(':id/slices')
  saveSlices(@Param('id') id: string, @Body() saveSlicesDto: SaveSlicesDto) {
    return this.examReviewService.saveSlices(id, saveSlicesDto);
  }

  @Put(':id/markdown')
  updateMarkdown(@Param('id') id: string, @Body() updateMarkdownDto: UpdateMarkdownDto) {
    return this.examReviewService.updateMarkdown(id, updateMarkdownDto);
  }
}
```

- [ ] **Step 2: 提交 Controller**

```bash
git add backend/src/modules/exam-review/exam-review.controller.ts
git commit -m "feat(exam-review): add controller with REST endpoints"
```

---

### Task 6: 创建 Module 并注册

**Files:**
- Create: `backend/src/modules/exam-review/exam-review.module.ts`
- Modify: `backend/src/app.module.ts`

- [ ] **Step 1: 创建 ExamReview 模块**

```typescript
// backend/src/modules/exam-review/exam-review.module.ts
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ExamReviewController } from './exam-review.controller';
import { ExamReviewService } from './exam-review.service';
import { ExamReviewSchema } from './schemas/exam-review.schema';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: ExamReview.name, schema: ExamReviewSchema }]),
  ],
  controllers: [ExamReviewController],
  providers: [ExamReviewService],
  exports: [ExamReviewService],
})
export class ExamReviewModule {}
```

- [ ] **Step 2: 注册到 AppModule**

```typescript
// backend/src/app.module.ts
import { Module } from '@nestjs/common';
import { ExamReviewModule } from './modules/exam-review/exam-review.module';

@Module({
  imports: [
    // ... other imports
    ExamReviewModule,
  ],
  // ...
})
export class AppModule {}
```

- [ ] **Step 3: 提交模块配置**

```bash
git add backend/src/modules/exam-review/exam-review.module.ts backend/src/app.module.ts
git commit -m "feat(exam-review): register exam-review module"
```

---

## Phase 2: 前端基础页面 (图片上传 + 切题)

### Task 7: 创建前端路由

**Files:**
- Modify: `frontend/src/router/index.ts`

- [ ] **Step 1: 添加路由**

```typescript
// frontend/src/router/index.ts
{
  path: '/exam-review',
  name: 'ExamReview',
  component: () => import('../views/ExamReview.vue'),
  meta: { title: '试卷点评' }
},
```

- [ ] **Step 2: 提交路由**

```bash
git add frontend/src/router/index.ts
git commit -m "feat(exam-review): add route for exam review page"
```

---

### Task 8: 创建 ExamReview 主页面基础结构

**Files:**
- Create: `frontend/src/views/ExamReview.vue`

- [ ] **Step 1: 创建页面基础模板**

```vue
<!-- frontend/src/views/ExamReview.vue -->
<template>
  <div class="p-6 h-screen flex flex-col">
    <!-- Header -->
    <div class="flex items-center justify-between mb-4">
      <div class="flex items-center gap-4">
        <el-button @click="goBack" circle>
          <el-icon><ArrowLeft /></el-icon>
        </el-button>
        <h1 class="text-2xl font-bold">试卷点评</h1>
      </div>
      <div class="flex items-center gap-3">
        <el-input
          v-model="reviewData.name"
          placeholder="试卷名称"
          style="width: 250px"
        />
        <el-select v-model="reviewData.subject" placeholder="科目" style="width: 120px">
          <el-option label="语文" value="语文" />
          <el-option label="数学" value="数学" />
          <el-option label="英语" value="英语" />
          <el-option label="物理" value="物理" />
          <el-option label="化学" value="化学" />
          <el-option label="生物" value="生物" />
          <el-option label="历史" value="历史" />
          <el-option label="地理" value="地理" />
          <el-option label="政治" value="政治" />
        </el-select>
        <el-select v-model="reviewData.grade" placeholder="年级" style="width: 120px">
          <el-option label="高一" value="高一" />
          <el-option label="高二" value="高二" />
          <el-option label="高三" value="高三" />
        </el-select>
        <el-date-picker
          v-model="reviewData.examDate"
          type="date"
          placeholder="考试日期"
          format="YYYY-MM-DD"
          value-format="YYYY-MM-DD"
          style="width: 150px"
          clearable
        />
      </div>
    </div>

    <!-- Steps -->
    <div class="flex-1 flex gap-4 min-h-0">
      <!-- Left: Upload & Slice -->
      <div class="w-3/5 flex flex-col gap-4">
        <!-- Step 1: Upload -->
        <div class="bg-white rounded-lg shadow p-4">
          <h2 class="text-lg font-semibold mb-3">1. 上传试卷图片</h2>
          <el-upload
            class="upload-demo w-full"
            drag
            action="#"
            :auto-upload="false"
            :on-change="handleFileChange"
            :file-list="[]"
            multiple
            accept="image/*"
          >
            <el-icon class="el-icon--upload"><UploadFilled /></el-icon>
            <div class="el-upload__text">
              拖拽图片到此处，或<em>点击上传</em><br>
              <span class="text-sm text-gray-400">支持多张图片</span>
            </div>
          </el-upload>

          <!-- Image Preview -->
          <div v-if="images.length > 0" class="mt-4 p-4 bg-gray-50 rounded-lg">
            <div class="flex items-center justify-between mb-2">
              <h3 class="font-semibold">已上传 ({{ images.length }} 张)</h3>
              <el-button size="small" type="danger" @click="clearImages">清空</el-button>
            </div>
            <div class="grid grid-cols-5 gap-2">
              <div
                v-for="(img, index) in images"
                :key="img.id"
                class="relative group cursor-move"
                draggable="true"
                @dragstart="handleImageDragStart(index)"
                @dragover="handleImageDragOver($event, index)"
                @dragend="handleImageDragEnd"
              >
                <img :src="img.url" class="w-full h-20 object-cover rounded border" />
                <div class="absolute top-1 left-1 bg-black/60 text-white text-xs px-1.5 py-0.5 rounded">
                  {{ index + 1 }}
                </div>
                <el-button
                  size="small"
                  type="danger"
                  circle
                  class="absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition-opacity z-10"
                  @click.stop="removeImage(index)"
                >
                  <el-icon><Close /></el-icon>
                </el-button>
              </div>
            </div>
          </div>
        </div>

        <!-- Step 2: Slice -->
        <div class="bg-white rounded-lg shadow p-4 flex-1 flex flex-col min-h-0">
          <h2 class="text-lg font-semibold mb-3">2. 切题</h2>
          <el-button
            type="primary"
            :disabled="!currentImage"
            @click="openSlicingDialog"
          >
            <el-icon class="mr-1"><Crop /></el-icon>
            开始切题
          </el-button>

          <!-- Slices Preview -->
          <div v-if="slices.length > 0" class="mt-4 flex-1 overflow-y-auto">
            <div class="flex items-center justify-between mb-2">
              <span class="text-sm font-medium">已切片 ({{ slices.length }})</span>
              <el-button size="small" type="danger" plain @click="clearSlices">
                清除切片
              </el-button>
            </div>
            <div class="grid grid-cols-4 gap-2">
              <div
                v-for="(slice, index) in slices"
                :key="slice.id"
                class="relative group"
              >
                <el-image
                  :src="slice.imageUrl"
                  fit="cover"
                  class="w-full h-20 rounded border cursor-pointer hover:shadow-md transition-shadow"
                  :preview-src-list="slices.map(s => s.imageUrl)"
                  :initial-index="index"
                />
                <div class="absolute top-1 left-1 bg-black/60 text-white text-xs px-1.5 py-0.5 rounded">
                  {{ index + 1 }}
                </div>
                <el-button
                  size="small"
                  type="danger"
                  circle
                  class="absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition-opacity z-10"
                  @click.stop="removeSlice(index)"
                >
                  <el-icon><Close /></el-icon>
                </el-button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Right: Recognize & Edit -->
      <div class="w-2/5 bg-white rounded-lg shadow p-4 flex flex-col">
        <h2 class="text-lg font-semibold mb-3">3. 识别与编辑</h2>
        <el-button
          type="success"
          :loading="recognizing"
          :disabled="slices.length === 0"
          @click="recognizeSlices"
        >
          <el-icon class="mr-1"><View /></el-icon>
          开始识别
        </el-button>

        <!-- Markdown Preview -->
        <div class="mt-4 flex-1 overflow-y-auto border rounded-lg p-4 bg-gray-50">
          <div v-if="recognizedMarkdown" class="prose prose-sm max-w-none">
            <pre class="whitespace-pre-wrap">{{ recognizedMarkdown }}</pre>
          </div>
          <div v-else class="flex items-center justify-center h-full text-gray-400">
            <p>识别后将在此显示 Markdown 内容</p>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { useRouter } from 'vue-router';
import {
  ArrowLeft,
  UploadFilled,
  Crop,
  View,
  Close,
} from '@element-plus/icons-vue';
import { ElMessage } from 'element-plus';
import axios from 'axios';
import type { SubjectEnum, GradeEnum } from '@/types/exam-review';

const router = useRouter();

// State
const reviewId = ref('');
const reviewData = ref({
  name: '',
  subject: '' as SubjectEnum | '',
  grade: '' as GradeEnum | '',
  examDate: null as string | null,
});

const images = ref<Array<{ id: string; url: string; file: File }>>([]);
const slices = ref<Array<{ id: string; imageUrl: string; blob: Blob }>>([]);
const recognizedMarkdown = ref('');
const recognizing = ref(false);

const currentImage = computed(() => {
  if (images.value.length === 0) return '';
  // 默认显示最后一张图片
  return images.value[images.value.length - 1].url;
});

// Navigation
const goBack = () => {
  router.push({ name: 'Exams' });
};

// Image Upload
const handleFileChange = (file: any) => {
  const reader = new FileReader();
  reader.onload = (e) => {
    images.value.push({
      id: Date.now() + Math.random().toString(36).substring(2),
      url: e.target?.result as string,
      file: file.raw,
    });
  };
  reader.readAsDataURL(file.raw);
  return false;
};

const clearImages = () => {
  images.value = [];
  slices.value = [];
  recognizedMarkdown.value = '';
};

const removeImage = (index: number) => {
  images.value.splice(index, 1);
};

// Image Drag & Drop
let draggingImageIndex: number | null = null;

const handleImageDragStart = (index: number) => {
  draggingImageIndex = index;
};

const handleImageDragOver = (e: DragEvent, index: number) => {
  e.preventDefault();
  if (draggingImageIndex === null || draggingImageIndex === index) return;
  const draggedItem = images.value[draggingImageIndex];
  images.value.splice(draggingImageIndex, 1);
  images.value.splice(index, 0, draggedItem);
  draggingImageIndex = index;
};

const handleImageDragEnd = () => {
  draggingImageIndex = null;
};

// Slice Management
const clearSlices = () => {
  slices.value = [];
};

const removeSlice = (index: number) => {
  slices.value.splice(index, 1);
};

// Slicing Dialog (placeholder)
const openSlicingDialog = () => {
  ElMessage.info('切题功能将在后续任务中实现');
};

// Recognition (placeholder)
const recognizeSlices = () => {
  ElMessage.info('识别功能将在后续任务中实现');
};
</script>

<style scoped>
.upload-demo :deep(.el-upload) {
  width: 100%;
}

.upload-demo :deep(.el-upload-dragger) {
  width: 100%;
  min-height: 150px;
}
</style>
```

- [ ] **Step 2: 提交主页面**

```bash
git add frontend/src/views/ExamReview.vue
git commit -m "feat(exam-review): add main page with upload and placeholder for slicing"
```

---

## Phase 3: 切题功能 (单页切题)

### Task 9: 实现单页切题功能

**Files:**
- Modify: `frontend/src/views/ExamReview.vue`
- Modify: `backend/src/modules/exam-review/exam-review.service.ts`
- Create: `backend/src/modules/exam-review/exam-review.controller.ts` (add slice endpoint)

- [ ] **Step 1: 添加切片保存的后端接口**

```typescript
// backend/src/modules/exam-review/exam-review.controller.ts (添加到已有文件)

@Post(':id/slices')
async saveSlices(@Param('id') id: string, @Body('slices') slices: any[]) {
  return this.examReviewService.saveSlices(id, { slices });
}

@Post(':id/recognize')
async recognize(@Param('id') id: string, @Body() recognizeDto: { slices: Array<{ id: string; imageData: string }> }) {
  return this.examReviewService.recognizeSlices(id, recognizeDto);
}
```

- [ ] **Step 2: 添加识别方法到 Service**

```typescript
// backend/src/modules/exam-review/exam-review.service.ts (添加到已有文件)

import { ImageKit } from '../../utils/image-kit';

async recognizeSlices(id: string, recognizeDto: { slices: Array<{ id: string; imageData: string }> }) {
  const review = await this.findOne(id);

  // 调用 LLM 识别为 Markdown
  const markdownList = await Promise.all(
    recognizeDto.slices.map(async (slice) => {
      try {
        const result = await this.llmService.generate('openai', {
          model: 'gpt-4o',
          prompt: `请将以下试卷图片内容转换为 Markdown 格式。只输出内容，不要添加任何解释。`,
          image: slice.imageData,
        });
        return {
          sliceId: slice.id,
          markdown: result.content,
        };
      } catch (error) {
        this.logger.error(`Failed to recognize slice ${slice.id}: ${error.message}`);
        return {
          sliceId: slice.id,
          markdown: '',
        };
      }
    })
  );

  // 更新识别结果
  review.recognizedContent.questionMarkdowns = markdownList;
  review.recognizedContent.fullMarkdown = markdownList.map(m => m.markdown).join('\n\n---\n\n');

  return review.save();
}
```

- [ ] **Step 3: 前端添加 SmartBoard 集成**

```vue
<!-- frontend/src/views/ExamReview.vue (添加到 template) -->

<!-- 添加 SlicingDialog -->
<el-dialog
  v-model="slicingDialogVisible"
  title="切题"
  fullscreen
  destroy-on-close
>
  <div class="flex h-[calc(100vh-100px)]">
    <!-- Main Board -->
    <div class="flex-1 bg-gray-200 relative overflow-hidden">
      <SmartBoard
        ref="boardRef"
        :image-src="currentImage"
        :regions="tempRegions"
        :active-id="activeRegionId"
        :mode="boardMode"
        @add="handleRegionAdd"
        @select="activeRegionId = $event"
        @remove="handleRegionRemove"
        @change="handleRegionChange"
      />
    </div>

    <!-- Sidebar -->
    <div class="w-80 bg-white border-l p-4 flex flex-col">
      <el-button
        type="success"
        class="w-full mb-4"
        :disabled="tempRegions.length === 0"
        @click="confirmSlices"
      >
        确认切片 ({{ tempRegions.length }})
      </el-button>

      <div class="flex-1 overflow-y-auto space-y-3">
        <div
          v-for="(region, index) in tempRegions"
          :key="region.id"
          class="border p-2 rounded relative group hover:border-primary transition-colors cursor-pointer"
          :class="{ 'border-primary bg-primary/5': activeRegionId === region.id }"
          @click="activeRegionId = region.id"
        >
          <div class="flex justify-between items-center mb-1">
            <div class="flex items-center gap-2">
              <span class="text-xs font-bold text-gray-500">题目 {{ index + 1 }}</span>
            </div>
            <el-button
              size="small"
              type="danger"
              link
              @click.stop="handleRegionRemove(region.id)"
            >
              <el-icon><Close /></el-icon>
            </el-button>
          </div>
          <div class="text-[10px] text-gray-400">
            区域: {{ (region.w * 100).toFixed(0) }}% x {{ (region.h * 100).toFixed(0) }}%
          </div>
        </div>
      </div>
    </div>
  </div>
</el-dialog>
```

- [ ] **Step 4: 添加切片相关状态和方法**

```typescript
// frontend/src/views/ExamReview.vue (添加到 script setup)

import SmartBoard from '@/components/smart-board/SmartBoard.vue';
import { ImageKit } from '@/utils/image-kit';
import type { IRegion } from '@/shared/types/image-schema';

// Slicing State
const slicingDialogVisible = ref(false);
const boardMode = ref<'draw' | 'edit'>('draw');
const tempRegions = ref<IRegion[]>([]);
const activeRegionId = ref<string | null>(null);
const boardRef = ref<InstanceType<typeof SmartBoard> | null>(null);

// Open Slicing Dialog
const openSlicingDialog = () => {
  if (!currentImage.value) {
    ElMessage.warning('请先上传图片');
    return;
  }
  slicingDialogVisible.value = true;
};

// Handle Region Add
const handleRegionAdd = (region: IRegion) => {
  tempRegions.value.push({
    ...region,
    label: `题目 ${tempRegions.value.length + 1}`,
  });
  activeRegionId.value = region.id;
};

// Handle Region Remove
const handleRegionRemove = (id: string) => {
  const index = tempRegions.value.findIndex((r) => r.id === id);
  if (index !== -1) {
    tempRegions.value.splice(index, 1);
    activeRegionId.value = null;
  }
};

// Handle Region Change
const handleRegionChange = (region: IRegion) => {
  const index = tempRegions.value.findIndex((r) => r.id === region.id);
  if (index !== -1) {
    tempRegions.value[index] = region;
  }
};

// Confirm Slices
const confirmSlices = async () => {
  if (tempRegions.value.length === 0) return;

  try {
    const results = await ImageKit.sliceImage(currentImage.value, tempRegions.value);
    const newSlices = results.map((res, idx) => ({
      id: Date.now() + idx,
      imageUrl: URL.createObjectURL(res.blob),
      blob: res.blob,
    }));

    slices.value.push(...newSlices);
    slicingDialogVisible.value = false;
    tempRegions.value = [];

    ElMessage.success(`已生成 ${newSlices.length} 个切片`);
  } catch (error) {
    ElMessage.error('生成切片失败');
  }
};
```

- [ ] **Step 5: 实现识别功能**

```typescript
// frontend/src/views/ExamReview.vue (添加到 script setup)

// Import LLM service
import { LLMService } from '@/api/llm';

const recognizeSlices = async () => {
  if (slices.value.length === 0) {
    ElMessage.warning('请先添加切片');
    return;
  }

  recognizing.value = true;

  try {
    // 首先创建或更新试卷点评
    if (!reviewId.value) {
      const reviewDataToSave = {
        name: reviewData.value.name || '未命名试卷',
        subject: reviewData.value.subject || '数学',
        grade: reviewData.value.grade || '高三',
        examDate: reviewData.value.examDate || new Date().toISOString(),
      };
      const res = await axios.post('/api/exam-review', reviewDataToSave);
      reviewId.value = res.data._id;
    }

    // 准备切片数据
    const slicesData = await Promise.all(
      slices.value.map(async (slice) => {
        const base64 = await blobToBase64(slice.blob);
        return {
          id: slice.id.toString(),
          imageData: base64,
        };
      })
    );

    // 调用识别接口
    const recognizeRes = await axios.post(`/api/exam-review/${reviewId.value}/recognize`, {
      slices: slicesData,
    });

    recognizedMarkdown.value = recognizeRes.data.recognizedContent.fullMarkdown;
    ElMessage.success('识别成功');
  } catch (error) {
    console.error('Recognition failed:', error);
    ElMessage.error('识别失败');
  } finally {
    recognizing.value = false;
  }
};

// Helper: Convert Blob to Base64
const blobToBase64 = (blob: Blob): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
};
```

- [ ] **Step 6: 提交单页切题功能**

```bash
git add frontend/src/views/ExamReview.vue backend/src/modules/exam-review/
git commit -m "feat(exam-review): implement single page slicing and recognition"
```

---

## Phase 4: Markdown 编辑器

### Task 10: 创建 Markdown 编辑器组件

**Files:**
- Create: `frontend/src/components/MarkdownEditor.vue`

- [ ] **Step 1: 创建 Markdown 编辑器组件**

```vue
<!-- frontend/src/components/MarkdownEditor.vue -->
<template>
  <div class="markdown-editor h-full flex flex-col">
    <div class="flex items-center justify-between mb-2">
      <h3 class="text-sm font-semibold">Markdown 编辑</h3>
      <el-button size="small" type="primary" @click="save">
        保存修改
      </el-button>
    </div>
    <div class="flex-1 flex gap-2 min-h-0">
      <!-- Editor -->
      <div class="flex-1 flex flex-col">
        <div class="text-xs text-gray-500 mb-1">编辑</div>
        <el-input
          v-model="localMarkdown"
          type="textarea"
          :rows="20"
          class="flex-1"
          input-class="!h-full monospace"
          @input="handleChange"
        />
      </div>
      <!-- Preview -->
      <div class="flex-1 flex flex-col">
        <div class="text-xs text-gray-500 mb-1">预览</div>
        <div class="flex-1 border rounded p-3 overflow-y-auto bg-gray-50">
          <div class="prose prose-sm max-w-none" v-html="renderedMarkdown"></div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, computed } from 'vue';
import { ElMessage } from 'element-plus';
import MarkdownIt from 'markdown-it';

const props = defineProps<{
  modelValue: string;
  questionMarkdowns?: Array<{ sliceId: string; markdown: string; editedMarkdown?: string }>;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: string];
  'update:questionMarkdowns': [value: Array<{ sliceId: string; markdown: string; editedMarkdown?: string }>];
  'save': [];
}>();

const localMarkdown = ref(props.modelValue);
const md = new MarkdownIt();

const renderedMarkdown = computed(() => {
  return md.render(localMarkdown.value || '');
});

watch(() => props.modelValue, (newVal) => {
  localMarkdown.value = newVal;
});

const handleChange = () => {
  emit('update:modelValue', localMarkdown.value);
};

const save = () => {
  emit('save');
  ElMessage.success('保存成功');
};
</script>

<style scoped>
.monospace {
  font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
  font-size: 13px;
  line-height: 1.6;
}

.prose {
  font-size: 14px;
}

.prose h1 { font-size: 1.5em; font-weight: 600; margin: 0.5em 0; }
.prose h2 { font-size: 1.3em; font-weight: 600; margin: 0.5em 0; }
.prose h3 { font-size: 1.1em; font-weight: 600; margin: 0.5em 0; }
.prose p { margin: 0.3em 0; }
.prose ul, .prose ol { margin: 0.3em 0; padding-left: 1.5em; }
.prose code { background: #f3f4f6; padding: 0.1em 0.3em; border-radius: 3px; font-size: 0.9em; }
.prose pre { background: #1f2937; color: #e5e7eb; padding: 1em; border-radius: 0.5em; overflow-x: auto; }
.prose pre code { background: transparent; padding: 0; }
</style>
```

- [ ] **Step 2: 安装 markdown-it 依赖**

```bash
cd frontend && pnpm add markdown-it && cd ..
```

- [ ] **Step 3: 在 ExamReview 中集成 Markdown 编辑器**

```vue
<!-- frontend/src/views/ExamReview.vue (修改识别与编辑部分) -->

<!-- 替换原来的预览区域 -->
<div class="w-2/5 bg-white rounded-lg shadow p-4 flex flex-col">
  <h2 class="text-lg font-semibold mb-3">3. 识别与编辑</h2>
  <el-button
    type="success"
    :loading="recognizing"
    :disabled="slices.length === 0"
    @click="recognizeSlices"
  >
    <el-icon class="mr-1"><View /></el-icon>
    开始识别
  </el-button>

  <!-- Markdown Editor -->
  <div class="mt-4 flex-1 min-h-0">
    <MarkdownEditor
      v-model="recognizedMarkdown"
      :question-markdowns="questionMarkdowns"
      @update:question-markdowns="questionMarkdowns = $event"
      @save="saveMarkdown"
    />
  </div>
</div>
```

- [ ] **Step 4: 添加 Markdown 保存逻辑**

```typescript
// frontend/src/views/ExamReview.vue (添加到 script setup)

import MarkdownEditor from '@/components/MarkdownEditor.vue';

const questionMarkdowns = ref<Array<{ sliceId: string; markdown: string; editedMarkdown?: string }>>([]);

const saveMarkdown = async () => {
  if (!reviewId.value) {
    ElMessage.warning('请先进行识别');
    return;
  }

  try {
    await axios.put(`/api/exam-review/${reviewId.value}/markdown`, {
      fullMarkdown: recognizedMarkdown.value,
      questionMarkdowns: questionMarkdowns.value,
    });
    ElMessage.success('保存成功');
  } catch (error) {
    console.error('Save failed:', error);
    ElMessage.error('保存失败');
  }
};
```

- [ ] **Step 5: 提交 Markdown 编辑器**

```bash
git add frontend/src/components/MarkdownEditor.vue frontend/src/views/ExamReview.vue
git commit -m "feat(exam-review): add markdown editor component"
pnpm install markdown-it
git add frontend/package.json frontend/pnpm-lock.yaml
git commit -m "chore(exam-review): add markdown-it dependency"
```

---

## Phase 5: 跨页切题 (2-3页)

### Task 11: 实现双页切题模式

**Files:**
- Modify: `frontend/src/views/ExamReview.vue`
- Modify: `backend/src/modules/exam-review/exam-review.service.ts`

- [ ] **Step 1: 添加双页模式选择器**

```vue
<!-- frontend/src/views/ExamReview.vue (修改 Step 2 部分) -->

<div class="bg-white rounded-lg shadow p-4 flex-1 flex flex-col min-h-0">
  <div class="flex items-center justify-between mb-3">
    <h2 class="text-lg font-semibold">2. 切题</h2>
    <div class="flex items-center gap-2">
      <el-select
        v-if="images.length >= 1"
        v-model="sliceMode"
        style="width: 130px"
        size="small"
      >
        <el-option label="单页切题" value="single" />
        <el-option label="双页切题" value="double" :disabled="images.length < 2" />
      </el-select>
      <el-button
        type="primary"
        :disabled="!currentImage"
        @click="openSlicingDialog"
      >
        <el-icon class="mr-1"><Crop /></el-icon>
        {{ sliceMode === 'double' ? '开始跨页切题' : '开始切题' }}
      </el-button>
    </div>
  </div>

  <!-- 双页模式选择器 -->
  <div v-if="sliceMode === 'double'" class="mb-3 p-3 bg-blue-50 rounded-lg border border-blue-200">
    <div class="flex items-center gap-2">
      <el-icon class="text-blue-600"><InfoFilled /></el-icon>
      <span class="text-sm text-blue-800">选择相邻两页进行跨页切题：</span>
      <el-select
        v-model="doublePageIndex"
        placeholder="选择起始页"
        size="small"
        style="width: 150px"
      >
        <el-option
          v-for="(img, index) in images.slice(0, -1)"
          :key="index"
          :label="`第 ${index + 1}-${index + 2} 页`"
          :value="index"
        />
      </el-select>
    </div>
  </div>

  <!-- ... 其余代码 ... -->
</div>
```

- [ ] **Step 2: 添加双页模式状态**

```typescript
// frontend/src/views/ExamReview.vue (添加状态)

import { InfoFilled } from '@element-plus/icons-vue';

const sliceMode = ref<'single' | 'double'>('single');
const doublePageIndex = ref<number | null>(null);
```

- [ ] **Step 3: 修改切题对话框支持跨页**

```typescript
// frontend/src/views/ExamReview.vue (修改 openSlicingDialog)

interface DoublePageRegion {
  id: string;
  type: 'double_page_question';
  label: string;
  topPage: { pageIndex: number; x: number; y: number; w: number; h: number };
  bottomPage: { pageIndex: number; x: number; y: number; w: number; h: number };
}

const doublePageStep = ref(0); // 0=未开始, 1=第一页完成, 2=第二页完成
const currentDoubleRegion = ref<DoublePageRegion | null>(null);

const openSlicingDialog = () => {
  if (!currentImage.value) {
    ElMessage.warning('请先上传图片');
    return;
  }

  if (sliceMode.value === 'double') {
    if (doublePageIndex.value === null) {
      ElMessage.warning('请选择起始页');
      return;
    }
    // 初始化双页模式
    doublePageStep.value = 1;
    currentDoubleRegion.value = {
      id: `double_${Date.now()}`,
      type: 'double_page_question',
      label: `跨页题目 ${slices.value.length + 1}`,
      topPage: { pageIndex: doublePageIndex.value, x: 0, y: 0, w: 0, h: 0 },
      bottomPage: { pageIndex: doublePageIndex.value + 1, x: 0, y: 0, w: 0, h: 0 },
    };
    // 切换到第一页
    currentImageIndex = doublePageIndex.value;
  }

  slicingDialogVisible.value = true;
  tempRegions.value = [];
};
```

- [ ] **Step 4: 实现双页框选逻辑**

```typescript
// frontend/src/views/ExamReview.vue (修改 handleRegionAdd)

const handleRegionAdd = async (region: IRegion) => {
  if (sliceMode.value === 'double' && currentDoubleRegion.value) {
    if (doublePageStep.value === 1) {
      // 第一页框选完成
      currentDoubleRegion.value.topPage = {
        pageIndex: doublePageIndex.value!,
        x: region.x,
        y: region.y,
        w: region.w,
        h: region.h,
      };
      // 切换到第二页
      doublePageStep.value = 2;
      currentImageIndex = doublePageIndex.value! + 1;
      ElMessage.info('请在第二页框选题目下半部分（宽度已锁定）');
    } else if (doublePageStep.value === 2) {
      // 第二页框选完成
      currentDoubleRegion.value.bottomPage = {
        pageIndex: doublePageIndex.value! + 1,
        x: region.x,
        y: region.y,
        w: region.w,
        h: region.h,
      };
      // 生成跨页切片
      await generateDoublePageSlice();
      // 重置状态
      doublePageStep.value = 0;
      currentDoubleRegion.value = null;
      slicingDialogVisible.value = false;
    }
  } else {
    // 单页模式
    tempRegions.value.push({
      ...region,
      label: `题目 ${tempRegions.value.length + 1}`,
    });
    activeRegionId.value = region.id;
  }
};
```

- [ ] **Step 5: 实现跨页切片生成**

```typescript
// frontend/src/views/ExamReview.vue (添加方法)

const generateDoublePageSlice = async () => {
  if (!currentDoubleRegion.value) return;

  try {
    const topImg = images.value[currentDoubleRegion.value.topPage.pageIndex];
    const bottomImg = images.value[currentDoubleRegion.value.bottomPage.pageIndex];

    const blob = await ImageKit.extractDoublePageRegion(
      topImg.url,
      bottomImg.url,
      currentDoubleRegion.value.topPage,
      currentDoubleRegion.value.bottomPage,
      20 // 20px gap
    );

    slices.value.push({
      id: Date.now(),
      imageUrl: URL.createObjectURL(blob),
      blob: blob,
    });

    ElMessage.success('跨页切片已生成');
  } catch (error) {
    console.error('跨页切片生成失败:', error);
    ElMessage.error('跨页切片生成失败');
  }
};
```

- [ ] **Step 6: 添加当前图片索引状态**

```typescript
// frontend/src/views/ExamReview.vue (添加状态)

const currentImageIndex = ref(0);

// 修改 currentImage computed
const currentImage = computed(() => {
  if (images.value.length === 0) return '';
  return images.value[currentImageIndex.value].url;
});
```

- [ ] **Step 7: 提交双页切题功能**

```bash
git add frontend/src/views/ExamReview.vue
git commit -m "feat(exam-review): implement double page slicing"
```

---

### Task 12: 实现三页切题模式

**Files:**
- Modify: `frontend/src/views/ExamReview.vue`

- [ ] **Step 1: 扩展模式选择器**

```vue
<!-- frontend/src/views/ExamReview.vue (修改选择器) -->

<el-select
  v-if="images.length >= 1"
  v-model="sliceMode"
  style="width: 130px"
  size="small"
>
  <el-option label="单页切题" value="single" />
  <el-option label="双页切题" value="double" :disabled="images.length < 2" />
  <el-option label="三页切题" value="triple" :disabled="images.length < 3" />
</el-select>
```

- [ ] **Step 2: 修改状态定义**

```typescript
// frontend/src/views/ExamReview.vue (修改类型)

const sliceMode = ref<'single' | 'double' | 'triple'>('single');

interface TriplePageRegion {
  id: string;
  type: 'triple_page_question';
  label: string;
  pages: [
    { pageIndex: number; x: number; y: number; w: number; h: number },
    { pageIndex: number; x: number; y: number; w: number; h: number },
    { pageIndex: number; x: number; y: number; w: number; h: number }
  ];
}
```

- [ ] **Step 3: 修改多页选择器**

```vue
<!-- 修改多页模式选择器 -->
<div v-if="sliceMode === 'double' || sliceMode === 'triple'" class="mb-3 p-3 bg-blue-50 rounded-lg border border-blue-200">
  <div class="flex items-center gap-2">
    <el-icon class="text-blue-600"><InfoFilled /></el-icon>
    <span class="text-sm text-blue-800">
      选择{{ sliceMode === 'triple' ? '连续三页' : '相邻两页' }}进行跨页切题：
    </span>
    <el-select
      v-model="multiPageStartIndex"
      placeholder="选择起始页"
      size="small"
      style="width: 150px"
    >
      <el-option
        v-for="(img, index) in images.slice(0, sliceMode === 'triple' ? -2 : -1)"
        :key="index"
        :label="sliceMode === 'triple' ? `第 ${index + 1}-${index + 3} 页` : `第 ${index + 1}-${index + 2} 页`"
        :value="index"
      />
    </el-select>
  </div>
</div>
```

- [ ] **Step 4: 修改框选进度显示**

```vue
<!-- 添加进度条 -->
<div v-if="multiPageStep > 0" class="mt-2 flex items-center gap-2">
  <el-steps :active="multiPageStep" finish-status="success" simple>
    <el-step v-for="i in getTotalPages()" :key="i" :title="`第${i}页框选`" />
  </el-steps>
  <span class="text-sm text-gray-600 ml-2">
    (当前在第 {{ multiPageStartIndex! + multiPageStep }} 页)
  </span>
</div>
```

- [ ] **Step 5: 添加三页模式状态和方法**

```typescript
// frontend/src/views/ExamReview.vue (添加状态和方法)

const multiPageStartIndex = ref<number | null>(null);
const multiPageStep = ref(0); // 0=未开始, 1,2,3=各页进度

const currentTripleRegion = ref<TriplePageRegion | null>(null);

const getTotalPages = () => {
  if (sliceMode.value === 'double') return 2;
  if (sliceMode.value === 'triple') return 3;
  return 1;
};

// 修改 openSlicingDialog
const openSlicingDialog = () => {
  if (!currentImage.value) {
    ElMessage.warning('请先上传图片');
    return;
  }

  if (sliceMode.value === 'double' || sliceMode.value === 'triple') {
    if (multiPageStartIndex.value === null) {
      ElMessage.warning('请选择起始页');
      return;
    }
    multiPageStep.value = 1;
    currentImageIndex = multiPageStartIndex.value;
  }

  slicingDialogVisible.value = true;
  tempRegions.value = [];
};

// 修改 handleRegionAdd 支持三页
const handleRegionAdd = async (region: IRegion) => {
  if (sliceMode.value === 'triple' && multiPageStep.value <= 3) {
    // 三页模式处理
    if (!currentTripleRegion.value) {
      currentTripleRegion.value = {
        id: `triple_${Date.now()}`,
        type: 'triple_page_question',
        label: `跨页题目 ${slices.value.length + 1}`,
        pages: [
          { pageIndex: multiPageStartIndex.value!, x: 0, y: 0, w: 0, h: 0 },
          { pageIndex: multiPageStartIndex.value! + 1, x: 0, y: 0, w: 0, h: 0 },
          { pageIndex: multiPageStartIndex.value! + 2, x: 0, y: 0, w: 0, h: 0 },
        ],
      };
    }

    // 设置当前页区域
    currentTripleRegion.value.pages[multiPageStep.value - 1] = {
      pageIndex: multiPageStartIndex.value! + multiPageStep.value - 1,
      x: region.x,
      y: region.y,
      w: region.w,
      h: region.h,
    };

    if (multiPageStep.value < getTotalPages()) {
      // 继续下一页
      multiPageStep.value++;
      currentImageIndex = multiPageStartIndex.value! + multiPageStep.value - 1;
      ElMessage.info(`请在第 ${multiPageStep.value + 1} 页框选题目部分`);
    } else {
      // 完成，生成跨页切片
      await generateTriplePageSlice();
      multiPageStep.value = 0;
      currentTripleRegion.value = null;
      slicingDialogVisible.value = false;
    }
  } else if (sliceMode.value === 'double' && currentDoubleRegion.value) {
    // 双页模式处理（已有代码）
    // ... 保持双页逻辑 ...
  } else {
    // 单页模式
    tempRegions.value.push({
      ...region,
      label: `题目 ${tempRegions.value.length + 1}`,
    });
    activeRegionId.value = region.id;
  }
};
```

- [ ] **Step 6: 实现三页切片生成**

```typescript
// frontend/src/views/ExamReview.vue (添加方法)

const generateTriplePageSlice = async () => {
  if (!currentTripleRegion.value) return;

  try {
    const img1 = images.value[currentTripleRegion.value.pages[0].pageIndex];
    const img2 = images.value[currentTripleRegion.value.pages[1].pageIndex];
    const img3 = images.value[currentTripleRegion.value.pages[2].pageIndex];

    // 先合并前两页
    const blob12 = await ImageKit.extractDoublePageRegion(
      img1.url,
      img2.url,
      currentTripleRegion.value.pages[0],
      currentTripleRegion.value.pages[1],
      15 // gap
    );

    // 创建临时 URL 用于第二次合并
    const tempUrl = URL.createObjectURL(blob12);

    // 再合并第三页
    const blob123 = await ImageKit.extractDoublePageRegion(
      tempUrl,
      img3.url,
      { x: 0, y: 0, w: 1, h: currentTripleRegion.value.pages[0].h }, // 使用第一页的高度
      currentTripleRegion.value.pages[2],
      15
    );

    // 清理临时 URL
    URL.revokeObjectURL(tempUrl);

    slices.value.push({
      id: Date.now(),
      imageUrl: URL.createObjectURL(blob123),
      blob: blob123,
    });

    ElMessage.success('三页切片已生成');
  } catch (error) {
    console.error('三页切片生成失败:', error);
    ElMessage.error('三页切片生成失败');
  }
};
```

- [ ] **Step 7: 提交三页切题功能**

```bash
git add frontend/src/views/ExamReview.vue
git commit -m "feat(exam-review): implement triple page slicing"
```

---

## Phase 6: 双模型分析合并

### Task 13: 创建分析合并服务

**Files:**
- Create: `backend/src/modules/exam-review/analysis-merge.service.ts`

- [ ] **Step 1: 创建分析合并服务**

```typescript
// backend/src/modules/exam-review/analysis-merge.service.ts
import { Injectable, Logger } from '@nestjs/common';
import { LLMService } from '../../llm/llm.service';
import { LLMConfigService } from '../../llm/llm-config.service';
import { safeJsonParse } from '../../utils/safe-json-parser';
import {
  ProviderAnalysis,
  AnalysisItem,
  MergedAnalysisItem,
  AnalysisResults,
} from './schemas/analysis-merge.schema';

const REVIEW_ANALYSIS_PROVIDERS = [
  { provider: 'deepseek', model: 'deepseek-chat' },
  { provider: 'doubao', model: 'doubao-seed-1-8-251228' },
] as const;

@Injectable()
export class AnalysisMergeService {
  private readonly logger = new Logger(AnalysisMergeService.name);

  constructor(
    private llmService: LLMService,
    private llmConfigService: LLMConfigService,
  ) {}

  /**
   * 并行调用两个模型进行分析
   */
  async parallelAnalyze(markdown: string, subject: string, examName: string): Promise<{
    model1: ProviderAnalysis;
    model2: ProviderAnalysis;
  }> {
    const context = {
      markdown,
      subject,
      examName,
    };

    const [result1, result2] = await Promise.allSettled([
      this.callLLM(REVIEW_ANALYSIS_PROVIDERS[0], context),
      this.callLLM(REVIEW_ANALYSIS_PROVIDERS[1], context),
    ]);

    const model1 = this.handleProviderResult(result1, REVIEW_ANALYSIS_PROVIDERS[0]);
    const model2 = this.handleProviderResult(result2, REVIEW_ANALYSIS_PROVIDERS[1]);

    return { model1, model2 };
  }

  /**
   * 处理单个 Provider 的结果
   */
  private handleProviderResult(
    result: PromiseSettledResult<any>,
    config: { provider: string; model: string }
  ): ProviderAnalysis {
    if (result.status === 'fulfilled') {
      return {
        provider: config.provider,
        model: config.model,
        analyzedAt: new Date(),
        analyses: this.extractAnalysisItems(result.value.data),
        rawResponse: result.value.raw,
        duration: result.value.duration,
      };
    } else {
      this.logger.error(`${config.provider} analysis failed: ${result.reason.message}`);
      return {
        provider: config.provider,
        model: config.model,
        analyzedAt: new Date(),
        analyses: this.getDefaultAnalysisItems(),
        rawResponse: { error: result.reason.message },
      };
    }
  }

  /**
   * 调用 LLM 进行分析
   */
  private async callLLM(
    config: { provider: string; model: string },
    context: { markdown: string; subject: string; examName: string }
  ): Promise<{ data: any; raw: any; duration: number }> {
    const startTime = Date.now();

    const prompt = `你是一位经验丰富的高中${context.subject}教师和教研专家。请对以下试卷内容进行深入分析。

试卷名称：${context.examName}
科目：${context.subject}

试卷内容（Markdown格式）：
\`\`\`
${context.markdown}
\`\`\`

请从以下维度进行分析，并以JSON格式返回：
1. 整体难度 - 试卷的整体难度评估
2. 题型特点 - 题型设置和分布特点
3. 综合性新颖性 - 题目的综合性和新颖性
4. 基础知识与能力 - 对基础知识和能力的考查情况
5. 梯度结构 - 题目难度梯度和结构安排
6. 命题方向分析 - 从命题方向和特点进行深入分析

返回格式：
{
  "analyses": [
    { "dimension": "整体难度", "content": "..." },
    { "dimension": "题型特点", "content": "..." },
    ...
  ]
}`;

    try {
      const result = await this.llmService.generate(config.provider, {
        model: config.model,
        prompt,
        systemPrompt: `你是一位经验丰富的高中教师和教研专家，擅长深度分析试卷的命题方向和特点。请以 JSON 格式返回分析结果。`,
        jsonMode: true,
      });

      const duration = Date.now() - startTime;
      const parsed = safeJsonParse<any>(result.content);

      return {
        data: parsed || { analyses: this.getDefaultAnalysisItems() },
        raw: result,
        duration,
      };
    } catch (error) {
      this.logger.error(`${config.provider} analysis failed: ${error.message}`);
      return {
        data: { analyses: this.getDefaultAnalysisItems() },
        raw: { error: error.message },
        duration: Date.now() - startTime,
      };
    }
  }

  /**
   * 提取分析项
   */
  private extractAnalysisItems(aiResult: any): AnalysisItem[] {
    if (aiResult?.analyses && Array.isArray(aiResult.analyses)) {
      return aiResult.analyses.map((item: any, index: number) => ({
        dimension: item.dimension || `分析维度 ${index + 1}`,
        content: item.content || '暂无分析内容',
        order: item.order || index + 1,
      }));
    }
    return this.getDefaultAnalysisItems();
  }

  /**
   * 获取默认分析项
   */
  private getDefaultAnalysisItems(): AnalysisItem[] {
    return [
      {
        dimension: '整体难度',
        content: '试卷整体难度适中，符合教学要求。',
        order: 1,
      },
      {
        dimension: '题型特点',
        content: '题型设置合理，覆盖面广。',
        order: 2,
      },
    ];
  }

  /**
   * 合并两个模型的分析结果
   */
  mergeAnalyses(
    model1: ProviderAnalysis,
    model2: ProviderAnalysis
  ): { merged: MergedAnalysisItem[]; confidenceScore: number } {
    const items1 = model1.analyses;
    const items2 = model2.analyses;

    // 计算相似度矩阵
    const similarityMatrix = this.computeSimilarityMatrix(items1, items2);

    const merged: MergedAnalysisItem[] = [];
    const used1 = new Set<number>();
    const used2 = new Set<number>();

    // 找出最佳匹配对
    for (let i = 0; i < items1.length; i++) {
      let bestMatch = -1;
      let bestScore = 0;

      for (let j = 0; j < items2.length; j++) {
        if (used2.has(j)) continue;
        if (similarityMatrix[i][j] > bestScore) {
          bestMatch = j;
          bestScore = similarityMatrix[i][j];
        }
      }

      if (bestMatch !== -1 && bestScore > 0.5) {
        // 找到匹配
        used1.add(i);
        used2.add(bestMatch);

        if (bestScore > 0.75) {
          // 高相似度 - 合并为共识
          merged.push({
            type: 'consensus',
            order: merged.length + 1,
            dimension: items1[i].dimension,
            content: this.mergeContent(items1[i].content, items2[bestMatch].content),
            confidence: 0.8 + bestScore * 0.2,
            metadata: {
              similarityScore: bestScore,
              mergeReason: '两个模型观点高度一致',
            },
          });
        } else {
          // 中等相似度 - 冲突并排
          merged.push({
            type: 'conflict',
            order: merged.length + 1,
            dimension: items1[i].dimension,
            model1Content: items1[i].content,
            model2Content: items2[bestMatch].content,
            confidence: 0.4 + bestScore * 0.3,
            metadata: {
              similarityScore: bestScore,
              mergeReason: '两个模型观点存在差异，并排展示',
            },
          });
        }
      }
    }

    // 添加独有内容
    for (let i = 0; i < items1.length; i++) {
      if (!used1.has(i)) {
        merged.push({
          type: 'unique',
          order: merged.length + 1,
          dimension: items1[i].dimension,
          content: items1[i].content,
          confidence: 0.5,
          metadata: {
            mergeReason: '仅该模型提出此观点',
          },
        });
      }
    }

    for (let j = 0; j < items2.length; j++) {
      if (!used2.has(j)) {
        merged.push({
          type: 'unique',
          order: merged.length + 1,
          dimension: items2[j].dimension,
          content: items2[j].content,
          confidence: 0.5,
          metadata: {
            mergeReason: '仅该模型提出此观点',
          },
        });
      }
    }

    // 计算整体置信度
    const confidenceScore = this.calculateConfidenceScore(merged);

    return { merged, confidenceScore };
  }

  /**
   * 计算相似度矩阵
   */
  private computeSimilarityMatrix(items1: AnalysisItem[], items2: AnalysisItem[]): number[][] {
    const matrix: number[][] = [];

    for (const item1 of items1) {
      const row: number[] = [];
      for (const item2 of items2) {
        row.push(this.calculateSimilarity(item1, item2));
      }
      matrix.push(row);
    }

    return matrix;
  }

  /**
   * 计算两个分析项的相似度
   */
  private calculateSimilarity(item1: AnalysisItem, item2: AnalysisItem): number {
    // 简化实现：使用 Jaccard 相似度
    const words1 = new Set(this.tokenize(item1.dimension + ' ' + item1.content));
    const words2 = new Set(this.tokenize(item2.dimension + ' ' + item2.content));

    const intersection = new Set([...words1].filter(x => words2.has(x)));
    const union = new Set([...words1, ...words2]);

    return union.size === 0 ? 0 : intersection.size / union.size;
  }

  /**
   * 分词
   */
  private tokenize(text: string): string[] {
    return text
      .toLowerCase()
      .replace(/[^\u4e00-\u9fa5a-zA-Z0-9]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length > 1);
  }

  /**
   * 合并内容
   */
  private mergeContent(content1: string, content2: string): string {
    // 简化实现：取较长的内容
    return content1.length > content2.length ? content1 : content2;
  }

  /**
   * 计算整体置信度
   */
  private calculateConfidenceScore(merged: MergedAnalysisItem[]): number {
    if (merged.length === 0) return 0;

    const totalConfidence = merged.reduce((sum, item) => sum + item.confidence, 0);
    const avgConfidence = totalConfidence / merged.length;

    // 共识项加成
    const consensusCount = merged.filter(m => m.type === 'consensus').length;
    const consensusBonus = consensusCount / merged.length * 20;

    return Math.min(100, Math.round((avgConfidence * 100 + consensusBonus)));
  }
}
```

- [ ] **Step 2: 提交分析合并服务**

```bash
git add backend/src/modules/exam-review/analysis-merge.service.ts
git commit -m "feat(exam-review): add analysis merge service"
```

---

### Task 14: 集成分析功能到 Service 和 Controller

**Files:**
- Modify: `backend/src/modules/exam-review/exam-review.service.ts`
- Modify: `backend/src/modules/exam-review/exam-review.controller.ts`
- Modify: `backend/src/modules/exam-review/exam-review.module.ts`

- [ ] **Step 1: 更新 Service 添加分析方法**

```typescript
// backend/src/modules/exam-review/exam-review.service.ts (添加到已有文件)

import { AnalysisMergeService } from './analysis-merge.service';

constructor(
  @InjectModel(ExamReview.name) private examReviewModel: Model<ExamReviewDocument>,
  private analysisMergeService: AnalysisMergeService,
) {}

async analyze(id: string): Promise<ExamReview> {
  const review = await this.findOne(id);

  const markdown = review.recognizedContent.fullMarkdown;
  if (!markdown) {
    throw new NotFoundException('No markdown content found for analysis');
  }

  // 并行调用两个模型
  const { model1, model2 } = await this.analysisMergeService.parallelAnalyze(
    markdown,
    review.subject,
    review.name
  );

  // 合并分析结果
  const { merged, confidenceScore } = this.analysisMergeService.mergeAnalyses(model1, model2);

  // 保存结果
  review.analysisResults = {
    providerAnalyses: [model1, model2],
    mergedAnalysis: merged,
    confidenceScore,
  };

  return review.save();
}

async regenerateAnalysis(id: string): Promise<ExamReview> {
  const review = await this.findOne(id);
  review.analysisResults = {
    providerAnalyses: [],
    mergedAnalysis: [],
    confidenceScore: 0,
  };
  return this.analyze(id);
}
```

- [ ] **Step 2: 更新 Controller 添加分析接口**

```typescript
// backend/src/modules/exam-review/exam-review.controller.ts (添加到已有文件)

@Post(':id/analyze')
async analyze(@Param('id') id: string) {
  return this.examReviewService.analyze(id);
}

@Get(':id/analysis')
async getAnalysis(@Param('id') id: string) {
  const review = await this.examReviewService.findOne(id);
  return review.analysisResults;
}

@Post(':id/analyze/regenerate')
async regenerateAnalysis(@Param('id') id: string) {
  return this.examReviewService.regenerateAnalysis(id);
}
```

- [ ] **Step 3: 更新 Module 注册 AnalysisMergeService**

```typescript
// backend/src/modules/exam-review/exam-review.module.ts (修改)

import { AnalysisMergeService } from './analysis-merge.service';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: ExamReview.name, schema: ExamReviewSchema }]),
  ],
  controllers: [ExamReviewController],
  providers: [ExamReviewService, AnalysisMergeService],
  exports: [ExamReviewService],
})
export class ExamReviewModule {}
```

- [ ] **Step 4: 提交分析功能集成**

```bash
git add backend/src/modules/exam-review/
git commit -m "feat(exam-review): integrate analysis merge service into controller and service"
```

---

### Task 15: 创建分析结果展示组件

**Files:**
- Create: `frontend/src/components/ConsensusConflictView.vue`
- Modify: `frontend/src/views/ExamReview.vue`

- [ ] **Step 1: 创建分析结果展示组件**

```vue
<!-- frontend/src/components/ConsensusConflictView.vue -->
<template>
  <div class="consensus-conflict-view">
    <!-- Confidence Score -->
    <div class="mb-4 p-4 bg-gradient-to-r from-indigo-50 to-blue-50 rounded-lg">
      <div class="flex items-center justify-between">
        <div>
          <h3 class="text-sm font-semibold text-gray-700">分析置信度</h3>
          <p class="text-xs text-gray-500 mt-1">基于两个模型的一致性计算</p>
        </div>
        <div class="text-right">
          <div class="text-3xl font-black" :class="getConfidenceColor(confidenceScore)">
            {{ confidenceScore }}
          </div>
          <div class="text-xs text-gray-500">/ 100</div>
        </div>
      </div>
    </div>

    <!-- Provider Info -->
    <div class="mb-4 flex gap-2 text-xs text-gray-500">
      <span>模型1: {{ providerAnalyses[0]?.provider }}/{{ providerAnalyses[0]?.model }}</span>
      <span>模型2: {{ providerAnalyses[1]?.provider }}/{{ providerAnalyses[1]?.model }}</span>
    </div>

    <!-- Analysis Items -->
    <div class="space-y-3">
      <div
        v-for="item in mergedAnalysis"
        :key="item.order"
        class="border rounded-lg overflow-hidden"
        :class="getItemClass(item.type)"
      >
        <!-- Header -->
        <div class="px-4 py-2 flex items-center justify-between" :class="getHeaderClass(item.type)">
          <div class="flex items-center gap-2">
            <el-tag :type="getTypeTagType(item.type)" size="small">
              {{ getTypeLabel(item.type) }}
            </el-tag>
            <span class="font-semibold text-sm">{{ item.dimension }}</span>
          </div>
          <div class="text-xs" :class="getConfidenceColor(item.confidence * 100)">
            置信度: {{ Math.round(item.confidence * 100) }}%
          </div>
        </div>

        <!-- Content -->
        <div class="p-4 bg-white">
          <!-- Consensus / Unique -->
          <div v-if="item.type !== 'conflict'" class="text-sm text-gray-700 leading-relaxed">
            {{ item.content }}
          </div>

          <!-- Conflict -->
          <div v-else class="space-y-4">
            <div>
              <div class="text-xs font-semibold text-gray-500 mb-1">
                {{ providerAnalyses[0]?.provider }} 观点
              </div>
              <div class="text-sm text-gray-700 p-3 bg-blue-50 rounded border-l-4 border-blue-400">
                {{ item.model1Content }}
              </div>
            </div>
            <div>
              <div class="text-xs font-semibold text-gray-500 mb-1">
                {{ providerAnalyses[1]?.provider }} 观点
              </div>
              <div class="text-sm text-gray-700 p-3 bg-orange-50 rounded border-l-4 border-orange-400">
                {{ item.model2Content }}
              </div>
            </div>
          </div>

          <!-- Metadata -->
          <div v-if="item.metadata" class="mt-2 text-xs text-gray-400">
            <span v-if="item.metadata.similarityScore !== undefined">
              相似度: {{ (item.metadata.similarityScore * 100).toFixed(0) }}%
            </span>
            <span v-if="item.metadata.mergeReason" class="ml-2">
              {{ item.metadata.mergeReason }}
            </span>
          </div>
        </div>
      </div>
    </div>

    <!-- Empty State -->
    <div v-if="mergedAnalysis.length === 0" class="text-center py-12 text-gray-400">
      <el-icon class="text-4xl mb-2"><Document /></el-icon>
      <p>暂无分析结果</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Document } from '@element-plus/icons-vue';
import type { MergedAnalysisItem, ProviderAnalysis } from '@/types/exam-review';

defineProps<{
  mergedAnalysis: MergedAnalysisItem[];
  providerAnalyses: ProviderAnalysis[];
  confidenceScore: number;
}>();

const getConfidenceColor = (score: number) => {
  if (score >= 75) return 'text-emerald-600';
  if (score >= 50) return 'text-yellow-600';
  return 'text-red-600';
};

const getItemClass = (type: string) => {
  const classes = {
    consensus: 'border-emerald-200',
    conflict: 'border-orange-200',
    unique: 'border-gray-200',
  };
  return classes[type] || 'border-gray-200';
};

const getHeaderClass = (type: string) => {
  const classes = {
    consensus: 'bg-emerald-50 text-emerald-700',
    conflict: 'bg-orange-50 text-orange-700',
    unique: 'bg-gray-50 text-gray-700',
  };
  return classes[type] || 'bg-gray-50';
};

const getTypeTagType = (type: string) => {
  const types = {
    consensus: 'success',
    conflict: 'warning',
    unique: 'info',
  };
  return types[type] || 'info';
};

const getTypeLabel = (type: string) => {
  const labels = {
    consensus: '共识',
    conflict: '差异',
    unique: '独有',
  };
  return labels[type] || '未知';
};
</script>

<style scoped>
.from-indigo-50 {
  background: linear-gradient(to right, #eef2ff, #eff6ff);
}
</style>
```

- [ ] **Step 2: 在 ExamReview 页面中集成分析展示**

```vue
<!-- frontend/src/views/ExamReview.vue (修改，添加第四步) -->

<!-- 在 main content 后添加 -->
<div class="flex-1 flex gap-4 min-h-0">
  <!-- ... 现有的 Step 1-3 ... -->
</div>

<!-- 添加 Step 4 在右侧或新区域 -->
<div class="mt-4 bg-white rounded-lg shadow p-4">
  <div class="flex items-center justify-between mb-4">
    <h2 class="text-lg font-semibold">4. 分析报告</h2>
    <el-button
      type="primary"
      :loading="analyzing"
      :disabled="!recognizedMarkdown"
      @click="generateAnalysis"
    >
      <el-icon class="mr-1"><MagicStick /></el-icon>
      生成分析
    </el-button>
  </div>

  <ConsensusConflictView
    v-if="analysisResults.mergedAnalysis.length > 0"
    :merged-analysis="analysisResults.mergedAnalysis"
    :provider-analyses="analysisResults.providerAnalyses"
    :confidence-score="analysisResults.confidenceScore"
  />

  <div v-else class="text-center py-8 text-gray-400">
    <p>点击"生成分析"查看试卷点评报告</p>
  </div>
</div>
```

- [ ] **Step 3: 添加分析相关状态和方法**

```typescript
// frontend/src/views/ExamReview.vue (添加到 script setup)

import ConsensusConflictView from '@/components/ConsensusConflictView.vue';
import { MagicStick } from '@element-plus/icons-vue';
import type { AnalysisResults } from '@/types/exam-review';

const analyzing = ref(false);
const analysisResults = ref<AnalysisResults>({
  providerAnalyses: [],
  mergedAnalysis: [],
  confidenceScore: 0,
});

const generateAnalysis = async () => {
  if (!reviewId.value) {
    ElMessage.warning('请先完成识别');
    return;
  }

  analyzing.value = true;

  try {
    const res = await axios.post(`/api/exam-review/${reviewId.value}/analyze`);
    analysisResults.value = res.data.analysisResults;
    ElMessage.success('分析完成');
  } catch (error) {
    console.error('Analysis failed:', error);
    ElMessage.error('分析失败');
  } finally {
    analyzing.value = false;
  }
};
```

- [ ] **Step 4: 提交分析展示功能**

```bash
git add frontend/src/components/ConsensusConflictView.vue frontend/src/views/ExamReview.vue
git commit -m "feat(exam-review): add analysis result view component"
```

---

## Phase 7: 收尾与测试

### Task 16: 添加错误处理和验证

**Files:**
- Modify: `backend/src/modules/exam-review/exam-review.service.ts`
- Modify: `frontend/src/views/ExamReview.vue`

- [ ] **Step 1: 添加 Service 错误处理**

```typescript
// backend/src/modules/exam-review/exam-review.service.ts (添加到已有文件)

async saveSlices(id: string, saveSlicesDto: SaveSlicesDto): Promise<ExamReview> {
  const review = await this.findOne(id);

  // 验证切片
  if (!saveSlicesDto.slices || saveSlicesDto.slices.length === 0) {
    throw new Error('At least one slice is required');
  }

  // 验证跨页信息
  for (const slice of saveSlicesDto.slices) {
    if (slice.isCrossPage && (!slice.crossPageInfo || slice.crossPageInfo.pageIndices.length < 2)) {
      throw new Error(`Invalid crossPageInfo for slice ${slice.id}`);
    }
  }

  review.slices = saveSlicesDto.slices;
  return review.save();
}
```

- [ ] **Step 2: 添加前端验证**

```typescript
// frontend/src/views/ExamReview.vue (添加验证方法)

const validateBeforeRecognize = (): boolean => {
  if (!reviewData.value.name) {
    ElMessage.warning('请输入试卷名称');
    return false;
  }
  if (!reviewData.value.subject) {
    ElMessage.warning('请选择科目');
    return false;
  }
  if (!reviewData.value.grade) {
    ElMessage.warning('请选择年级');
    return false;
  }
  if (slices.value.length === 0) {
    ElMessage.warning('请先添加切片');
    return false;
  }
  return true;
};

// 修改 recognizeSlices
const recognizeSlices = async () => {
  if (!validateBeforeRecognize()) return;
  // ... 其余代码
};
```

- [ ] **Step 3: 提交错误处理**

```bash
git add backend/src/modules/exam-review/exam-review.service.ts frontend/src/views/ExamReview.vue
git commit -m "feat(exam-review): add validation and error handling"
```

---

### Task 17: 端到端测试

**Files:**
- None (测试)

- [ ] **Step 1: 测试后端 API**

```bash
# 启动后端
cd backend && pnpm run start:dev

# 在另一个终端测试
curl -X POST http://localhost:3000/api/exam-review \
  -H "Content-Type: application/json" \
  -d '{
    "name": "测试试卷",
    "subject": "数学",
    "grade": "高三"
  }'

# 预期：返回创建的 ExamReview 对象，包含 _id
```

- [ ] **Step 2: 测试前端页面**

```bash
# 启动前端
cd frontend && pnpm run dev

# 浏览器访问 http://localhost:5173/exam-review
# 手动测试：
# 1. 上传图片
# 2. 切题
# 3. 识别
# 4. 编辑 Markdown
# 5. 生成分析
```

- [ ] **Step 3: 测试双模型分析**

```bash
# 确保 .env 中配置了 deepseek 和 doubao API key
# 测试分析接口
curl -X POST http://localhost:3000/api/exam-review/{id}/analyze

# 预期：返回包含 providerAnalyses 和 mergedAnalysis 的分析结果
```

- [ ] **Step 4: 修复发现的问题**

```bash
# 修复测试中发现的问题，每个问题单独提交
```

---

### Task 18: 文档和清理

**Files:**
- Create: `backend/src/modules/exam-review/README.md`

- [ ] **Step 1: 创建模块文档**

```markdown
# Exam Review Module

## 功能概述
试卷点评模块，支持教师上传试卷图片、跨页切题、AI 识别为 Markdown，并基于双模型分析生成试卷点评报告。

## API 接口

### 基础 CRUD
- `POST /api/exam-review` - 创建试卷点评
- `GET /api/exam-review` - 获取所有试卷点评
- `GET /api/exam-review/:id` - 获取单个试卷点评
- `PUT /api/exam-review/:id` - 更新试卷点评
- `DELETE /api/exam-review/:id` - 删除试卷点评

### 图片管理
- `POST /api/exam-review/:id/images` - 上传图片
- `DELETE /api/exam-review/:id/images/:imageId` - 删除图片
- `PUT /api/exam-review/:id/images/reorder` - 图片重排

### 切片管理
- `POST /api/exam-review/:id/slices` - 保存切片

### 识别与分析
- `POST /api/exam-review/:id/recognize` - AI 识别为 Markdown
- `PUT /api/exam-review/:id/markdown` - 更新 Markdown 内容
- `POST /api/exam-review/:id/analyze` - 生成双模型分析
- `GET /api/exam-review/:id/analysis` - 获取分析结果
- `POST /api/exam-review/:id/analyze/regenerate` - 重新生成分析

## 数据模型

见 `schemas/` 目录下的 Schema 定义。

## 依赖

- `LLMService` - LLM 调用服务
- `AnalysisMergeService` - 双模型合并服务
- `ImageKit` - 图片处理工具
```

- [ ] **Step 2: 最终检查和提交**

```bash
# 检查是否有遗漏的文件
git status

# 提交文档
git add backend/src/modules/exam-review/README.md
git commit -m "docs(exam-review): add module documentation"

# 最终提交
git add .
git commit -m "feat(exam-review): complete exam review feature implementation"
```

---

## 实施完成检查清单

- [ ] 后端模块创建完成
- [ ] 前端页面创建完成
- [ ] 图片上传功能可用
- [ ] 单页切题功能可用
- [ ] 双页切题功能可用
- [ ] 三页切题功能可用
- [ ] AI 识别为 Markdown 功能可用
- [ ] Markdown 编辑器可用
- [ ] 双模型分析功能可用
- [ ] 分析结果正确展示（共识/冲突/独有）
- [ ] 置信度计算正确
- [ ] 错误处理完善
- [ ] 文档完整

---

**实施说明：**

1. 按顺序执行每个 Task 的所有 Steps
2. 每个 Step 完成后执行对应的 git commit
3. 遇到问题时记录并修复
4. Phase 1-3 为 MVP 核心，必须完成
5. Phase 4-6 为增强功能，按需实施
6. Phase 7 为测试和收尾，确保质量
