<template>
  <div class="edututor-preview">
    <!-- Title Bar -->
    <div class="flex items-center justify-between mb-4">
      <h3 class="text-lg font-semibold">识别结果 ({{ questions.length }}题)</h3>
      <el-button size="small" @click="toggleSelectAll">
        {{ allSelected ? '取消全选' : '全选' }}
      </el-button>
    </div>

    <!-- Question Thumbnails Grid -->
    <div class="grid grid-cols-4 gap-2 mb-4 max-h-64 overflow-y-auto">
      <div
        v-for="(q, i) in questions"
        :key="i"
        :class="[
          'p-2 rounded border cursor-pointer hover:shadow-md transition-all',
          { 'ring-2 ring-blue-500 bg-blue-50': selectedIndex === i },
          { 'border-blue-500': q.confirmed },
          { 'opacity-50': !q.confirmed }
        ]"
        @click="selectQuestion(i)"
      >
        <img
          :src="q.imageUrl"
          class="w-full h-16 object-cover rounded mb-1"
          crossorigin="anonymous"
        />
        <div class="flex justify-between items-center">
          <span class="text-sm font-medium">{{ i + 1 }}. {{ getTypeLabel(q.type) }}</span>
          <el-checkbox
            v-model="q.confirmed"
            @click.stop
            @change="onCheckboxChange(i)"
          />
        </div>
      </div>
    </div>

    <!-- Selected Question Details -->
    <div v-if="selectedQuestion" class="border rounded p-4 bg-gray-50">
      <div class="flex gap-4 mb-4">
        <img
          :src="selectedQuestion.imageUrl"
          class="w-24 h-24 object-cover rounded border"
          crossorigin="anonymous"
        />
        <div class="flex-1">
          <div class="flex items-center gap-2 mb-2">
            <span class="font-bold">第 {{ selectedIndex + 1 }} 题</span>
            <el-tag size="small" :type="getTypeTagType(selectedQuestion.type)">
              {{ getTypeLabel(selectedQuestion.type) }}
            </el-tag>
            <el-tag size="small" type="info">{{ selectedQuestion.maxScore }}分</el-tag>
          </div>
          <p class="text-sm text-gray-600 line-clamp-2">{{ selectedQuestion.content }}</p>
          <div v-if="selectedQuestion.options && selectedQuestion.options.length" class="mt-1">
            <span class="text-xs text-gray-500">选项: {{ selectedQuestion.options.join(' | ') }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- Action Buttons -->
    <div class="flex justify-between pt-4 border-t mt-4">
      <el-button @click="$emit('cancel')">取消</el-button>
      <el-button
        type="primary"
        @click="confirmSelected"
        :disabled="confirmedCount === 0"
      >
        确认选中的题目 ({{ confirmedCount }})
      </el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { ElMessage } from 'element-plus';
import type { BBoxPoints } from '../shared/types/image-schema';

export interface RecognizedQuestion {
  id?: string;  // Unique ID for tracking questions
  number: number;
  type: string;
  content: string;
  options?: string[];
  maxScore: number;
  imageUrl: string;
  originalImageUrl?: string;  // 原始图片 URL，用于区域编辑
  bbox?: [number, number, number, number];  // 兼容旧格式
  bboxPoints?: BBoxPoints[];  // 四点坐标格式
  confirmed?: boolean;
  isEdited?: boolean;  // 是否已编辑过
  editHistory?: EditHistoryEntry[];  // 编辑历史
}

export interface EditHistoryEntry {
  timestamp: number;
  bboxPoints?: BBoxPoints[];
  bbox?: [number, number, number, number];
}

const props = defineProps<{
  originalImageUrl: string;
  questions: RecognizedQuestion[];
}>();

const emit = defineEmits<{
  (e: 'confirm', questions: RecognizedQuestion[]): void;
  (e: 'cancel'): void;
}>();

const selectedIndex = ref(0);

const selectedQuestion = computed(() => props.questions[selectedIndex.value]);
const confirmedCount = computed(() => props.questions.filter(q => q.confirmed).length);
const allSelected = computed(() => props.questions.length > 0 && props.questions.every(q => q.confirmed));

const selectQuestion = (index: number) => {
  selectedIndex.value = index;
};

const onCheckboxChange = (index: number) => {
  // Auto-advance to next question
  if (props.questions[index]?.confirmed && index < props.questions.length - 1) {
    selectQuestion(index + 1);
  }
};

const toggleSelectAll = () => {
  const newState = !allSelected.value;
  props.questions.forEach(q => q.confirmed = newState);
};

const getTypeLabel = (type: string) => {
  const labels: Record<string, string> = {
    choice: '单选题',
    multiple_choice: '多选题',
    fill: '填空题',
    essay: '解答题',
  };
  return labels[type] || type;
};

const getTypeTagType = (type: string) => {
  const types: Record<string, any> = {
    choice: 'success',
    multiple_choice: 'warning',
    fill: 'info',
    essay: 'primary',
  };
  return types[type] || '';
};

const confirmSelected = () => {
  const confirmed = props.questions.filter(q => q.confirmed);
  if (confirmed.length === 0) {
    ElMessage.warning('请至少确认一道题目');
    return;
  }

  emit('confirm', confirmed);
};
</script>

<style scoped>
.edututor-preview {
  width: 100%;
}

.analysis-section {
  padding: 8px 0;
  border-bottom: 1px solid #f3f4f6;
}

.analysis-section:last-child {
  border-bottom: none;
}

.line-clamp-2 {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
