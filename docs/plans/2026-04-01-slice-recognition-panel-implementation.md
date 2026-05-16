# 切片识别面板实现计划

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 实现单个切片识别、流式输出、确认保存、以及切片的排序、编辑和删除功能

**Architecture:** 后端新增 4 个 API 接口（单切片识别/更新/删除/重排序），前端重构右侧面板为切片列表，每个切片卡片支持独立识别和编辑

**Tech Stack:** NestJS (后端), Vue 3 + Element Plus (前端), SSE (流式传输), MongoDB

---

## Task 1: 更新后端 Slice Schema

**Files:**
- Modify: `backend/src/modules/exam-review/schemas/exam-review-slice.schema.ts`

**Step 1: 添加新字段到 ExamReviewSlice Schema**

```typescript
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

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

  // 新增字段
  @Prop({ enum: ['pending', 'recognizing', 'recognized', 'confirmed'], default: 'pending' })
  status: string;

  @Prop()
  markdown?: string;

  @Prop()
  editedMarkdown?: string;

  @Prop()
  recognizedAt?: Date;

  @Prop({ default: 0 })
  order: number;
}

export const ExamReviewSliceSchema =
  SchemaFactory.createForClass(ExamReviewSlice);
```

**Step 2: 验证修改**

Run: `cd backend && pnpm build`

Expected: 编译成功，无错误

**Step 3: Commit**

```bash
git add backend/src/modules/exam-review/schemas/exam-review-slice.schema.ts
git commit -m "feat(exam-review): 添加 Slice status/markdown/order 字段

Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>"
```

---

## Task 2: 更新前端 Types

**Files:**
- Modify: `frontend/src/types/exam-review.ts`

**Step 1: 更新 ExamReviewSlice 接口**

```typescript
export type SliceStatus = 'pending' | 'recognizing' | 'recognized' | 'confirmed';

export interface ExamReviewSlice {
  id: string;
  imageUrl: string;
  sourceImageIds: string[];
  bbox?: BBoxPoints;
  isCrossPage: boolean;
  crossPageInfo?: CrossPageInfo;

  // 新增字段
  status: SliceStatus;
  markdown?: string;
  editedMarkdown?: string;
  recognizedAt?: string;
  order: number;
}
```

**Step 2: 验证修改**

Run: `cd frontend && pnpm type-check`

Expected: 类型检查通过

**Step 3: Commit**

```bash
git add frontend/src/types/exam-review.ts
git commit -m "feat(exam-review): 更新前端 Slice 类型定义

Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>"
```

---

## Task 3: 添加后端 API - 单切片识别

**Files:**
- Modify: `backend/src/modules/exam-review/exam-review.service.ts`
- Modify: `backend/src/modules/exam-review/exam-review.controller.ts`

**Step 1: 在 Service 中添加 recognizeSingleSlice 方法**

在 `exam-review.service.ts` 中添加：

```typescript
/**
 * 流式识别单个切片
 */
async recognizeSingleSlice(
  id: string,
  sliceId: string,
  onChunk: (chunk: string) => void,
): Promise<ExamReview> {
  const review = await this.findDocument(id);

  const slice = review.slices.find(s => s.id === sliceId);
  if (!slice) {
    throw new NotFoundException(`Slice ${sliceId} not found`);
  }

  // 更新状态为识别中
  slice.status = 'recognizing';
  await review.save();

  try {
    // 获取图片数据
    const imageBase64 = await this.getImageAsBase64(slice.imageUrl);

    // 根据科目选择模板
    const userTemplateId = this.getRecognizeTemplateId(review.subject);
    const userPrompt = await this.llmConfigService.getRenderedTemplate(
      userTemplateId,
      { imageCount: 1 },
    );
    const systemPrompt = await this.llmConfigService.getRenderedTemplate(
      'recognize_slices_system',
      {},
    );

    // 流式生成
    const stream = await this.llmService.generateStream(
      'doubao',
      {
        prompt: userPrompt,
        systemPrompt,
        images: [imageBase64],
        jsonMode: false,
        model: 'doubao-seed-1-8-251228',
      },
    );

    let fullContent = '';
    for await (const chunk of stream) {
      const content = chunk.choices?.[0]?.delta?.content || '';
      if (content) {
        fullContent += content;
        onChunk(content);
      }
    }

    // 更新切片内容
    slice.markdown = fullContent;
    slice.status = 'recognized';
    slice.recognizedAt = new Date();
    await review.save();

    return review;
  } catch (error) {
    this.logger.error('Single slice recognition failed:', error);
    slice.status = 'pending';
    slice.markdown = '# 识别失败\n\n请重试';
    await review.save();
    throw error;
  }
}

/**
 * 获取图片的 Base64 编码
 */
private async getImageAsBase64(imageUrl: string): Promise<string> {
  // 如果是 OSS URL，通过 ossService 获取
  if (imageUrl.includes('aliyuncs.com')) {
    const url = new URL(imageUrl);
    const objectPath = url.pathname.substring(1);
    const buffer = await this.ossService.getBuffer(objectPath);
    return `data:image/png;base64,${buffer.toString('base64')}`;
  }
  // 如果已经是 data URL，直接返回
  if (imageUrl.startsWith('data:')) {
    return imageUrl;
  }
  throw new BadRequestException('Unsupported image URL format');
}
```

**Step 2: 在 Controller 中添加路由**

在 `exam-review.controller.ts` 中添加：

```typescript
@Post(':id/slice/:sliceId/recognize')
async recognizeSlice(
  @Param('id') id: string,
  @Param('sliceId') sliceId: string,
  @Res() res: Response,
) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  try {
    const review = await this.examReviewService.recognizeSingleSlice(
      id,
      sliceId,
      (chunk) => {
        res.write(`data: ${JSON.stringify({ chunk })}\n\n`);
      },
    );

    res.write(`data: ${JSON.stringify({ done: true, sliceId })}\n\n`);
    res.end();
  } catch (error) {
    res.write(`data: ${JSON.stringify({ error: error.message })}\n\n`);
    res.end();
  }
}
```

**Step 3: 验证修改**

Run: `cd backend && pnpm build`

Expected: 编译成功

**Step 4: Commit**

```bash
git add backend/src/modules/exam-review/exam-review.service.ts backend/src/modules/exam-review/exam-review.controller.ts
git commit -m "feat(exam-review): 添加单切片流式识别 API

Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>"
```

---

## Task 4: 添加后端 API - 切片 CRUD

**Files:**
- Modify: `backend/src/modules/exam-review/exam-review.service.ts`
- Modify: `backend/src/modules/exam-review/exam-review.controller.ts`
- Create: `backend/src/modules/exam-review/dto/update-slice.dto.ts`

**Step 1: 创建 UpdateSliceDto**

```typescript
// backend/src/modules/exam-review/dto/update-slice.dto.ts
import { IsString, IsOptional, IsEnum, IsNumber } from 'class-validator';

export class UpdateSliceDto {
  @IsOptional()
  @IsString()
  markdown?: string;

  @IsOptional()
  @IsString()
  editedMarkdown?: string;

  @IsOptional()
  @IsEnum(['pending', 'recognizing', 'recognized', 'confirmed'])
  status?: string;

  @IsOptional()
  @IsNumber()
  order?: number;
}
```

**Step 2: 在 Service 中添加方法**

```typescript
// 更新单个切片
async updateSlice(
  id: string,
  sliceId: string,
  updateSliceDto: UpdateSliceDto,
): Promise<ExamReview> {
  const review = await this.findDocument(id);
  const slice = review.slices.find(s => s.id === sliceId);
  if (!slice) {
    throw new NotFoundException(`Slice ${sliceId} not found`);
  }

  if (updateSliceDto.markdown !== undefined) {
    slice.markdown = updateSliceDto.markdown;
  }
  if (updateSliceDto.editedMarkdown !== undefined) {
    slice.editedMarkdown = updateSliceDto.editedMarkdown;
  }
  if (updateSliceDto.status !== undefined) {
    slice.status = updateSliceDto.status;
  }
  if (updateSliceDto.order !== undefined) {
    slice.order = updateSliceDto.order;
  }

  return review.save();
}

// 删除切片
async deleteSlice(id: string, sliceId: string): Promise<ExamReview> {
  const review = await this.findDocument(id);
  const index = review.slices.findIndex(s => s.id === sliceId);
  if (index === -1) {
    throw new NotFoundException(`Slice ${sliceId} not found`);
  }

  review.slices.splice(index, 1);

  // 重新排序
  review.slices.forEach((s, i) => {
    s.order = i;
  });

  return review.save();
}

// 重排序切片
async reorderSlices(id: string, sliceIds: string[]): Promise<ExamReview> {
  const review = await this.findDocument(id);

  const sliceMap = new Map(review.slices.map(s => [s.id, s]));

  review.slices = sliceIds.map((sliceId, index) => {
    const slice = sliceMap.get(sliceId);
    if (!slice) {
      throw new NotFoundException(`Slice ${sliceId} not found`);
    }
    slice.order = index;
    return slice;
  });

  return review.save();
}

// 确认保存切片
async confirmSlice(id: string, sliceId: string): Promise<ExamReview> {
  return this.updateSlice(id, sliceId, { status: 'confirmed' });
}

// 取消识别
async cancelRecognition(id: string, sliceId: string): Promise<ExamReview> {
  const review = await this.findDocument(id);
  const slice = review.slices.find(s => s.id === sliceId);
  if (!slice) {
    throw new NotFoundException(`Slice ${sliceId} not found`);
  }

  slice.status = 'pending';
  slice.markdown = undefined;

  return review.save();
}
```

**Step 3: 在 Controller 中添加路由**

```typescript
@Put(':id/slice/:sliceId')
async updateSlice(
  @Param('id') id: string,
  @Param('sliceId') sliceId: string,
  @Body() updateSliceDto: UpdateSliceDto,
) {
  return this.examReviewService.updateSlice(id, sliceId, updateSliceDto);
}

@Delete(':id/slice/:sliceId')
async deleteSlice(
  @Param('id') id: string,
  @Param('sliceId') sliceId: string,
) {
  const review = await this.examReviewService.deleteSlice(id, sliceId);
  return { success: true, slices: review.slices };
}

@Put(':id/slices/reorder')
async reorderSlices(
  @Param('id') id: string,
  @Body('sliceIds') sliceIds: string[],
) {
  const review = await this.examReviewService.reorderSlices(id, sliceIds);
  return { slices: review.slices };
}

@Post(':id/slice/:sliceId/confirm')
async confirmSlice(
  @Param('id') id: string,
  @Param('sliceId') sliceId: string,
) {
  return this.examReviewService.confirmSlice(id, sliceId);
}

@Post(':id/slice/:sliceId/cancel')
async cancelRecognition(
  @Param('id') id: string,
  @Param('sliceId') sliceId: string,
) {
  return this.examReviewService.cancelRecognition(id, sliceId);
}
```

**Step 4: 验证修改**

Run: `cd backend && pnpm build`

Expected: 编译成功

**Step 5: Commit**

```bash
git add backend/src/modules/exam-review/
git commit -m "feat(exam-review): 添加切片 CRUD API (更新/删除/重排序/确认/取消)

Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>"
```

---

## Task 5: 更新前端 API 模块

**Files:**
- Modify: `frontend/src/api/exam-review.ts`

**Step 1: 添加新的 API 方法**

```typescript
// --- Single Slice Operations ---

/**
 * 流式识别单个切片
 */
async recognizeSliceStream(
  id: string,
  sliceId: string,
  onChunk: (chunk: string) => void,
): Promise<void> {
  const response = await fetch(
    `${BASE_URL}${API_PREFIX}/exam-review/${id}/slice/${sliceId}/recognize`,
    { method: 'POST' }
  );

  if (!response.ok) {
    throw new Error(`HTTP error! status: ${response.status}`);
  }

  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error('No response body');
  }

  const decoder = new TextDecoder();

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    const text = decoder.decode(value, { stream: true });
    const lines = text.split('\n');

    for (const line of lines) {
      if (line.startsWith('data: ')) {
        try {
          const json = JSON.parse(line.slice(6));
          if (json.chunk) {
            onChunk(json.chunk);
          }
          if (json.error) {
            throw new Error(json.error);
          }
        } catch (e) {
          // Ignore parse errors
        }
      }
    }
  }
},

/**
 * 更新单个切片
 */
async updateSlice(id: string, sliceId: string, data: {
  markdown?: string;
  editedMarkdown?: string;
  status?: SliceStatus;
}): Promise<ExamReview> {
  const res = await axios.put(
    `${BASE_URL}${API_PREFIX}/exam-review/${id}/slice/${sliceId}`,
    data
  );
  return res.data;
},

/**
 * 删除单个切片
 */
async deleteSlice(id: string, sliceId: string): Promise<{ success: boolean; slices: ExamReviewSlice[] }> {
  const res = await axios.delete(
    `${BASE_URL}${API_PREFIX}/exam-review/${id}/slice/${sliceId}`
  );
  return res.data;
},

/**
 * 重排序切片
 */
async reorderSlices(id: string, sliceIds: string[]): Promise<{ slices: ExamReviewSlice[] }> {
  const res = await axios.put(
    `${BASE_URL}${API_PREFIX}/exam-review/${id}/slices/reorder`,
    { sliceIds }
  );
  return res.data;
},

/**
 * 确认保存切片
 */
async confirmSlice(id: string, sliceId: string): Promise<ExamReview> {
  const res = await axios.post(
    `${BASE_URL}${API_PREFIX}/exam-review/${id}/slice/${sliceId}/confirm`
  );
  return res.data;
},

/**
 * 取消识别
 */
async cancelRecognition(id: string, sliceId: string): Promise<ExamReview> {
  const res = await axios.post(
    `${BASE_URL}${API_PREFIX}/exam-review/${id}/slice/${sliceId}/cancel`
  );
  return res.data;
},
```

**Step 2: 添加类型导入**

在文件顶部添加：

```typescript
import type { SliceStatus, ExamReviewSlice } from '@/types/exam-review';
```

**Step 3: 验证修改**

Run: `cd frontend && pnpm type-check`

Expected: 类型检查通过

**Step 4: Commit**

```bash
git add frontend/src/api/exam-review.ts
git commit -m "feat(exam-review): 添加单切片操作 API 方法

Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>"
```

---

## Task 6: 创建 SliceCard 组件

**Files:**
- Create: `frontend/src/components/exam-review/SliceCard.vue`

**Step 1: 创建组件**

```vue
<template>
  <div class="slice-card border rounded-lg bg-white overflow-hidden" :class="{ 'ring-2 ring-blue-500': isActive }">
    <!-- Header -->
    <div class="flex items-center justify-between px-3 py-2 bg-gray-50 border-b">
      <span class="font-medium text-sm">#{{ index + 1 }}</span>
      <div class="flex items-center gap-1">
        <el-button
          size="small"
          :icon="ArrowUp"
          circle
          :disabled="index === 0 || disabled"
          @click="$emit('moveUp')"
        />
        <el-button
          size="small"
          :icon="ArrowDown"
          circle
          :disabled="index === total - 1 || disabled"
          @click="$emit('moveDown')"
        />
        <el-button
          size="small"
          :icon="Delete"
          circle
          type="danger"
          :disabled="disabled"
          @click="handleDelete"
        />
      </div>
    </div>

    <!-- Image Preview -->
    <div class="p-2 cursor-pointer hover:bg-gray-50" @click="showImagePreview = true">
      <el-image
        :src="slice.imageUrl"
        fit="contain"
        class="w-full h-32 rounded border"
        :preview-src-list="[slice.imageUrl]"
        :hide-on-click-modal="true"
      />
    </div>

    <!-- Status -->
    <div class="px-3 py-2 border-t">
      <el-tag :type="statusTagType" size="small">
        {{ statusText }}
      </el-tag>
    </div>

    <!-- Content -->
    <div class="px-3 py-2 border-t max-h-40 overflow-y-auto">
      <template v-if="isEditing">
        <el-input
          v-model="editContent"
          type="textarea"
          :rows="5"
          placeholder="识别内容..."
        />
        <div class="flex gap-2 mt-2">
          <el-button size="small" @click="cancelEdit">取消</el-button>
          <el-button size="small" type="primary" @click="saveEdit">保存</el-button>
        </div>
      </template>
      <template v-else>
        <div v-if="displayContent" class="prose prose-sm text-gray-700 whitespace-pre-wrap">
          {{ displayContent }}
        </div>
        <div v-else class="text-gray-400 text-sm">
          暂无识别内容
        </div>
      </template>
    </div>

    <!-- Actions -->
    <div class="px-3 py-2 border-t bg-gray-50">
      <template v-if="slice.status === 'pending'">
        <el-button
          type="primary"
          size="small"
          :loading="isRecognizing"
          :disabled="disabled"
          @click="$emit('recognize')"
        >
          {{ isRecognizing ? '识别中...' : '识别' }}
        </el-button>
      </template>
      <template v-else-if="slice.status === 'recognizing'">
        <el-button type="primary" size="small" disabled>
          识别中...
        </el-button>
      </template>
      <template v-else-if="slice.status === 'recognized'">
        <el-button size="small" @click="$emit('cancel')">取消</el-button>
        <el-button type="success" size="small" @click="$emit('confirm')">确认保存</el-button>
      </template>
      <template v-else-if="slice.status === 'confirmed'">
        <el-button size="small" @click="startEdit">编辑</el-button>
        <el-button size="small" @click="$emit('recognize')">重新识别</el-button>
      </template>
    </div>

    <!-- Image Preview Dialog -->
    <el-dialog
      v-model="showImagePreview"
      title="切片预览"
      width="80%"
      center
    >
      <div class="flex justify-center">
        <el-image :src="slice.imageUrl" fit="contain" class="max-h-[70vh]" />
      </div>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { ArrowUp, ArrowDown, Delete } from '@element-plus/icons-vue';
import { ElMessageBox } from 'element-plus';
import type { ExamReviewSlice } from '@/types/exam-review';

const props = defineProps<{
  slice: ExamReviewSlice;
  index: number;
  total: number;
  isActive?: boolean;
  disabled?: boolean;
  isRecognizing?: boolean;
}>();

const emit = defineEmits<{
  recognize: [];
  confirm: [];
  cancel: [];
  edit: [content: string];
  delete: [];
  moveUp: [];
  moveDown: [];
}>();

const showImagePreview = ref(false);
const isEditing = ref(false);
const editContent = ref('');

const statusTagType = computed(() => {
  switch (props.slice.status) {
    case 'pending': return 'info';
    case 'recognizing': return 'warning';
    case 'recognized': return 'warning';
    case 'confirmed': return 'success';
    default: return 'info';
  }
});

const statusText = computed(() => {
  switch (props.slice.status) {
    case 'pending': return '待识别';
    case 'recognizing': return '识别中...';
    case 'recognized': return '已识别(待确认)';
    case 'confirmed': return '已确认';
    default: return '未知';
  }
});

const displayContent = computed(() => {
  return props.slice.editedMarkdown || props.slice.markdown || '';
});

const handleDelete = async () => {
  try {
    await ElMessageBox.confirm(
      `确定要删除切片 #${props.index + 1} 吗？此操作不可撤销。`,
      '确认删除',
      {
        confirmButtonText: '确认删除',
        cancelButtonText: '取消',
        type: 'warning',
      }
    );
    emit('delete');
  } catch {
    // User cancelled
  }
};

const startEdit = () => {
  editContent.value = displayContent.value;
  isEditing.value = true;
};

const cancelEdit = () => {
  isEditing.value = false;
  editContent.value = '';
};

const saveEdit = () => {
  emit('edit', editContent.value);
  isEditing.value = false;
};
</script>

<style scoped>
.slice-card {
  transition: all 0.2s ease;
}

.slice-card:hover {
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

.prose {
  font-size: 13px;
  line-height: 1.5;
}
</style>
```

**Step 2: Commit**

```bash
git add frontend/src/components/exam-review/SliceCard.vue
git commit -m "feat(exam-review): 创建 SliceCard 组件

Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>"
```

---

## Task 7: 创建 SlicePanel 组件

**Files:**
- Create: `frontend/src/components/exam-review/SlicePanel.vue`

**Step 1: 创建组件**

```vue
<template>
  <div class="slice-panel h-full flex flex-col bg-gray-50 rounded-lg">
    <!-- Header -->
    <div class="px-4 py-3 border-b bg-white rounded-t-lg">
      <div class="flex items-center justify-between">
        <h3 class="font-semibold">切片列表</h3>
        <el-tag size="small" type="info">{{ slices.length }} 个</el-tag>
      </div>
    </div>

    <!-- Slice List -->
    <div class="flex-1 overflow-y-auto p-3 space-y-3">
      <div v-if="slices.length === 0" class="text-center text-gray-400 py-8">
        <p>暂无切片</p>
        <p class="text-sm mt-1">请在左侧上传图片并切题</p>
      </div>

      <SliceCard
        v-for="(slice, index) in sortedSlices"
        :key="slice.id"
        :slice="slice"
        :index="index"
        :total="slices.length"
        :is-active="activeSliceId === slice.id"
        :disabled="isRecognizing && recognizingSliceId !== slice.id"
        :is-recognizing="recognizingSliceId === slice.id"
        @recognize="handleRecognize(slice)"
        @confirm="handleConfirm(slice)"
        @cancel="handleCancel(slice)"
        @edit="(content) => handleEdit(slice, content)"
        @delete="handleDelete(slice)"
        @move-up="handleMoveUp(index)"
        @move-down="handleMoveDown(index)"
      />
    </div>

    <!-- Footer -->
    <div v-if="slices.length > 0" class="px-4 py-3 border-t bg-white rounded-b-lg">
      <el-button
        type="primary"
        :disabled="!hasUnrecognizedSlices || isRecognizing"
        @click="recognizeAllPending"
      >
        批量识别全部
      </el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { ElMessage } from 'element-plus';
import SliceCard from './SliceCard.vue';
import type { ExamReviewSlice } from '@/types/exam-review';
import { examReviewApi } from '@/api/exam-review';

const props = defineProps<{
  reviewId: string;
  slices: ExamReviewSlice[];
}>();

const emit = defineEmits<{
  'update:slices': [slices: ExamReviewSlice[]];
}>();

const isRecognizing = ref(false);
const recognizingSliceId = ref<string | null>(null);
const activeSliceId = ref<string | null>(null);

const sortedSlices = computed(() => {
  return [...props.slices].sort((a, b) => a.order - b.order);
});

const hasUnrecognizedSlices = computed(() => {
  return props.slices.some(s => s.status === 'pending');
});

const updateSlice = (sliceId: string, updates: Partial<ExamReviewSlice>) => {
  const newSlices = props.slices.map(s =>
    s.id === sliceId ? { ...s, ...updates } : s
  );
  emit('update:slices', newSlices);
};

const handleRecognize = async (slice: ExamReviewSlice) => {
  if (isRecognizing.value) {
    ElMessage.warning('请等待当前识别完成');
    return;
  }

  isRecognizing.value = true;
  recognizingSliceId.value = slice.id;
  activeSliceId.value = slice.id;

  // 更新状态为识别中
  updateSlice(slice.id, { status: 'recognizing', markdown: '' });

  try {
    let fullContent = '';
    await examReviewApi.recognizeSliceStream(
      props.reviewId,
      slice.id,
      (chunk) => {
        fullContent += chunk;
        updateSlice(slice.id, { markdown: fullContent });
      }
    );

    // 识别完成，状态变为 recognized
    updateSlice(slice.id, { status: 'recognized', markdown: fullContent });
    ElMessage.success('识别完成，请确认保存');
  } catch (error) {
    console.error('Recognition error:', error);
    updateSlice(slice.id, { status: 'pending', markdown: '' });
    ElMessage.error('识别失败');
  } finally {
    isRecognizing.value = false;
    recognizingSliceId.value = null;
  }
};

const handleConfirm = async (slice: ExamReviewSlice) => {
  try {
    await examReviewApi.confirmSlice(props.reviewId, slice.id);
    updateSlice(slice.id, { status: 'confirmed' });
    ElMessage.success('已保存');
  } catch (error) {
    console.error('Confirm error:', error);
    ElMessage.error('保存失败');
  }
};

const handleCancel = async (slice: ExamReviewSlice) => {
  try {
    await examReviewApi.cancelRecognition(props.reviewId, slice.id);
    updateSlice(slice.id, { status: 'pending', markdown: '' });
    ElMessage.info('已取消');
  } catch (error) {
    console.error('Cancel error:', error);
    ElMessage.error('取消失败');
  }
};

const handleEdit = async (slice: ExamReviewSlice, content: string) => {
  try {
    await examReviewApi.updateSlice(props.reviewId, slice.id, {
      editedMarkdown: content,
    });
    updateSlice(slice.id, { editedMarkdown: content });
    ElMessage.success('已保存');
  } catch (error) {
    console.error('Edit error:', error);
    ElMessage.error('保存失败');
  }
};

const handleDelete = async (slice: ExamReviewSlice) => {
  try {
    const result = await examReviewApi.deleteSlice(props.reviewId, slice.id);
    emit('update:slices', result.slices);
    ElMessage.success('已删除');
  } catch (error) {
    console.error('Delete error:', error);
    ElMessage.error('删除失败');
  }
};

const handleMoveUp = async (index: number) => {
  if (index === 0) return;
  const newSlices = [...sortedSlices.value];
  [newSlices[index - 1], newSlices[index]] = [newSlices[index], newSlices[index - 1]];

  const sliceIds = newSlices.map(s => s.id);
  try {
    const result = await examReviewApi.reorderSlices(props.reviewId, sliceIds);
    emit('update:slices', result.slices);
  } catch (error) {
    console.error('Reorder error:', error);
    ElMessage.error('排序失败');
  }
};

const handleMoveDown = async (index: number) => {
  if (index === sortedSlices.value.length - 1) return;
  const newSlices = [...sortedSlices.value];
  [newSlices[index], newSlices[index + 1]] = [newSlices[index + 1], newSlices[index]];

  const sliceIds = newSlices.map(s => s.id);
  try {
    const result = await examReviewApi.reorderSlices(props.reviewId, sliceIds);
    emit('update:slices', result.slices);
  } catch (error) {
    console.error('Reorder error:', error);
    ElMessage.error('排序失败');
  }
};

const recognizeAllPending = async () => {
  const pendingSlices = sortedSlices.value.filter(s => s.status === 'pending');
  for (const slice of pendingSlices) {
    await handleRecognize(slice);
    // 等待用户确认后再继续下一个
    if (props.slices.find(s => s.id === slice.id)?.status !== 'confirmed') {
      break;
    }
  }
};
</script>

<style scoped>
.slice-panel {
  min-height: 0;
}
</style>
```

**Step 2: Commit**

```bash
git add frontend/src/components/exam-review/SlicePanel.vue
git commit -m "feat(exam-review): 创建 SlicePanel 组件

Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>"
```

---

## Task 8: 重构 ExamReview.vue 布局

**Files:**
- Modify: `frontend/src/views/ExamReview.vue`

**Step 1: 更新模板布局**

主要修改：
1. 移除右侧原有的 "3. 识别与编辑" 区块
2. 右侧改为 SlicePanel 组件
3. 左侧保持上传和切题功能

关键修改部分：

```vue
<!-- Main Content -->
<div class="flex-1 flex gap-4 min-h-0">
  <!-- Left: Upload & Slice (3/5) -->
  <div class="w-3/5 flex flex-col gap-4">
    <!-- 保持原有的 Step 1: Upload 和 Step 2: Slice -->
    <!-- ... -->
  </div>

  <!-- Right: Slice Panel (2/5) -->
  <div class="w-2/5">
    <SlicePanel
      :review-id="reviewId"
      :slices="slices"
      @update:slices="slices = $event"
    />
  </div>
</div>
```

**Step 2: 更新脚本部分**

移除不再需要的：
- `recognizeSlices` 方法（批量识别）
- `recognizedMarkdown` 相关状态
- 旧的识别按钮

添加：
- 导入 SlicePanel 组件

**Step 3: Commit**

```bash
git add frontend/src/views/ExamReview.vue
git commit -m "refactor(exam-review): 重构布局，集成 SlicePanel 组件

Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>"
```

---

## Task 9: 更新 saveSlices 逻辑

**Files:**
- Modify: `frontend/src/views/ExamReview.vue`
- Modify: `backend/src/modules/exam-review/exam-review.service.ts`

**Step 1: 前端切题后初始化切片状态**

修改 `confirmSlices` 和 `confirmMultiPageSlices` 方法，为每个切片添加初始状态：

```typescript
slices.value.push({
  id: result.regionId,
  imageUrl: dataUrl,
  blob: result.blob,
  status: 'pending',
  order: slices.value.length,
});
```

**Step 2: 后端 saveSlices 初始化状态**

修改 `saveSlices` 方法：

```typescript
async saveSlices(id: string, saveSlicesDto: SaveSlicesDto): Promise<ExamReview> {
  const review = await this.findDocument(id);

  const slicesWithStatus = saveSlicesDto.slices.map((slice, index) => ({
    ...slice,
    status: slice.status || 'pending',
    order: slice.order ?? index,
  }));

  review.slices = slicesWithStatus;
  return review.save();
}
```

**Step 3: Commit**

```bash
git add frontend/src/views/ExamReview.vue backend/src/modules/exam-review/exam-review.service.ts
git commit -m "fix(exam-review): 切片保存时添加初始状态和顺序

Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>"
```

---

## Task 10: 测试与修复

**Step 1: 启动后端服务**

Run: `cd backend && pnpm dev`

**Step 2: 启动前端服务**

Run: `cd frontend && pnpm dev`

**Step 3: 功能测试清单**

- [ ] 上传图片
- [ ] 切题（单页）
- [ ] 切题（双页）
- [ ] 切片列表显示
- [ ] 单切片识别（流式）
- [ ] 确认保存
- [ ] 取消识别
- [ ] 编辑内容
- [ ] 排序（上移/下移）
- [ ] 删除切片

**Step 4: 修复发现的问题**

根据测试结果修复问题

**Step 5: Final Commit**

```bash
git add .
git commit -m "fix(exam-review): 修复测试发现的问题

Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>"
```

---

## 任务总结

| Task | 描述 | 文件数 |
|------|------|--------|
| 1 | 更新后端 Slice Schema | 1 |
| 2 | 更新前端 Types | 1 |
| 3 | 添加单切片识别 API | 2 |
| 4 | 添加切片 CRUD API | 3 |
| 5 | 更新前端 API 模块 | 1 |
| 6 | 创建 SliceCard 组件 | 1 |
| 7 | 创建 SlicePanel 组件 | 1 |
| 8 | 重构 ExamReview 布局 | 1 |
| 9 | 更新 saveSlices 逻辑 | 2 |
| 10 | 测试与修复 | - |
