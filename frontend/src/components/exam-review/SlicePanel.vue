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
        :is-recognizing="recognizingSliceIds.has(slice.id)"
        @recognize="handleRecognize(slice)"
        @confirm="handleConfirm(slice)"
        @cancel="handleCancel(slice)"
        @abort="handleAbort(slice)"
        @restart="handleRestart(slice)"
        @edit="(content) => handleEdit(slice, content)"
        @delete="handleDelete(slice)"
        @move-up="handleMoveUp(index)"
        @move-down="handleMoveDown(index)"
      />
    </div>

    <!-- Footer -->
    <div v-if="slices.length > 0" class="px-4 py-3 border-t bg-white rounded-b-lg">
      <div class="flex items-center justify-between gap-2">
        <div v-if="isRecognizing" class="text-sm text-blue-600">
          <el-icon class="animate-spin mr-1"><Loading /></el-icon>
          正在识别 {{ recognizingSliceIds.size }} 个切片...
        </div>
        <div v-else class="text-sm text-gray-500">
          {{ hasUnrecognizedSlices ? `${unrecognizedCount} 个待识别` : '全部已识别' }}
        </div>
        <el-button type="primary" :disabled="!hasUnrecognizedSlices"
          @click="recognizeAllPending">
          批量识别全部
        </el-button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { ElMessage } from 'element-plus';
import { Loading } from '@element-plus/icons-vue';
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

// 改为支持多个切片同时识别
const recognizingSliceIds = ref<Set<string>>(new Set());
const abortControllers = ref<Map<string, AbortController>>(new Map());
const activeSliceId = ref<string | null>(null);

// 计算属性：是否有切片正在识别
const isRecognizing = computed(() => recognizingSliceIds.value.size > 0);

const sortedSlices = computed(() => {
  return [...props.slices].sort((a, b) => a.order - b.order);
});

const hasUnrecognizedSlices = computed(() => {
  return props.slices.some(s => s.status === 'pending');
});

const unrecognizedCount = computed(() => {
  return props.slices.filter(s => s.status === 'pending').length;
});

const updateSlice = (sliceId: string, updates: Partial<ExamReviewSlice>) => {
  const newSlices = props.slices.map(s =>
    s.id === sliceId ? { ...s, ...updates } : s
  );
  emit('update:slices', newSlices);
};

const handleRecognize = async (slice: ExamReviewSlice) => {
  // 检查该切片是否已在识别中
  if (recognizingSliceIds.value.has(slice.id)) {
    ElMessage.warning('该切片正在识别中');
    return;
  }

  // 标记该切片为识别中
  recognizingSliceIds.value.add(slice.id);
  activeSliceId.value = slice.id;

  // 创建 AbortController 用于中断请求
  const controller = new AbortController();
  abortControllers.value.set(slice.id, controller);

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
      },
      controller.signal,
    );

    // 识别完成， 状态变为 recognized
    updateSlice(slice.id, { status: 'recognized', markdown: fullContent });
    ElMessage.success(`切片 ${slice.order + 1} 识别完成`);
  } catch (error: any) {
    if (error.name === 'AbortError') {
      ElMessage.info(`切片 ${slice.order + 1} 识别已中断`);
      updateSlice(slice.id, { status: 'pending', markdown: '' });
    } else {
      console.error('Recognition error:', error);
      updateSlice(slice.id, { status: 'pending', markdown: '' });
      ElMessage.error(`切片 ${slice.order + 1} 识别失败`);
    }
  } finally {
    recognizingSliceIds.value.delete(slice.id);
    // 延迟清理 AbortController，确保中断操作可以完成
    setTimeout(() => {
      abortControllers.value.delete(slice.id);
    }, 1000);
  }
};

const handleAbort = async (slice: ExamReviewSlice) => {
  const controller = abortControllers.value.get(slice.id);
  console.log('handleAbort called', { sliceId: slice.id, hasAbortController: !!controller });
  if (controller) {
    console.log('Aborting recognition...');
    controller.abort();
    // 调用后端取消接口
    try {
      await examReviewApi.cancelRecognition(props.reviewId, slice.id);
      console.log('Backend cancel called');
    } catch (error) {
      console.error('Cancel recognition error:', error);
    }
  }
};

const handleRestart = async (slice: ExamReviewSlice) => {
  // 先中断当前识别
  await handleAbort(slice);
  // 等待状态更新
  await new Promise(resolve => setTimeout(resolve, 100));
  // 重新开始识别
  await handleRecognize(slice);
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
  const current = newSlices[index];
  const prev = newSlices[index - 1];
  if (!current || !prev) return;
  newSlices[index - 1] = current;
  newSlices[index] = prev;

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
  const current = newSlices[index];
  const next = newSlices[index + 1];
  if (!current || !next) return;
  newSlices[index] = next;
  newSlices[index + 1] = current;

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
  if (pendingSlices.length === 0) {
    ElMessage.info('没有待识别的切片');
    return;
  }

  ElMessage.info(`开始并行识别 ${pendingSlices.length} 个切片`);

  // 并行启动所有识别任务
  const promises = pendingSlices.map(slice => handleRecognize(slice));

  // 等待所有识别完成（不阻塞 UI）
  Promise.allSettled(promises).then(results => {
    const succeeded = results.filter(r => r.status === 'fulfilled').length;
    const failed = results.filter(r => r.status === 'rejected').length;
    if (failed > 0) {
      ElMessage.warning(`识别完成：${succeeded} 成功，${failed} 失败`);
    } else {
      ElMessage.success(`全部 ${succeeded} 个切片识别完成`);
    }
  });
};
</script>

<style scoped>
.slice-panel {
  min-height: 0;
}
</style>
