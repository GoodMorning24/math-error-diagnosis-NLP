<template>
  <el-dialog
    v-model="visible"
    title="重新识别预览"
    width="80%"
    :close-on-click-modal="false"
    :close-on-press-escape="false"
    destroy-on-close
  >
    <div v-if="previewData" class="preview-container">
      <!-- Header -->
      <div class="mb-4 p-3 bg-blue-50 rounded border border-blue-200">
        <div class="flex items-center text-sm text-blue-700">
          <el-icon class="mr-2"><InfoFilled /></el-icon>
          <span>请对比原始内容和识别结果，确认后点击"更新题目内容"</span>
        </div>
      </div>

      <!-- Comparison View -->
      <div class="grid grid-cols-2 gap-4">
        <!-- Original Content -->
        <div class="original-content">
          <div class="flex items-center justify-between mb-2">
            <h3 class="text-sm font-semibold text-gray-700 flex items-center">
              <el-icon class="mr-1 text-orange-500"><Document /></el-icon>
              原始内容
            </h3>
            <el-tag size="small" type="info">当前</el-tag>
          </div>
          <div class="content-box bg-gray-50 rounded border border-gray-200 p-4">
            <div class="mb-3">
              <div class="text-xs text-gray-500 mb-1">题目类型</div>
              <el-tag size="small" type="info">{{ getTypeLabel(previewData.originalQuestion.type) }}</el-tag>
            </div>
            <div class="mb-3">
              <div class="text-xs text-gray-500 mb-1">分值</div>
              <span class="text-sm font-medium text-gray-700">{{ previewData.originalQuestion.maxScore }} 分</span>
            </div>
            <div>
              <div class="text-xs text-gray-500 mb-1">题目内容</div>
              <div class="text-sm text-gray-800 whitespace-pre-wrap break-words max-h-[400px] overflow-y-auto">
                <MathRenderer :formula="previewData.originalQuestion.content" />
              </div>
            </div>
          </div>
        </div>

        <!-- Recognized Content -->
        <div class="recognized-content">
          <div class="flex items-center justify-between mb-2">
            <h3 class="text-sm font-semibold text-gray-700 flex items-center">
              <el-icon class="mr-1 text-green-500"><DocumentChecked /></el-icon>
              识别结果
            </h3>
            <el-tag size="small" type="success">新识别</el-tag>
          </div>
          <div class="content-box bg-green-50 rounded border border-green-200 p-4">
            <div class="mb-3">
              <div class="text-xs text-gray-500 mb-1">题目类型</div>
              <el-tag size="small" :type="previewData.recognizedQuestion.type !== previewData.originalQuestion.type ? 'success' : 'info'">
                {{ getTypeLabel(previewData.recognizedQuestion.type!) }}
                <span v-if="previewData.recognizedQuestion.type !== previewData.originalQuestion.type" class="ml-1 text-xs">
                  (已变更)
                </span>
              </el-tag>
            </div>
            <div class="mb-3">
              <div class="text-xs text-gray-500 mb-1">分值</div>
              <span class="text-sm font-medium text-gray-700">
                {{ previewData.recognizedQuestion.maxScore ?? previewData.originalQuestion.maxScore }} 分
              </span>
            </div>
            <div>
              <div class="text-xs text-gray-500 mb-1">题目内容</div>
              <div class="text-sm text-gray-800 whitespace-pre-wrap break-words max-h-[400px] overflow-y-auto">
                <MathRenderer :formula="previewData.recognizedQuestion.content ?? previewData.originalQuestion.content" />
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Changes Summary -->
      <div v-if="hasChanges" class="mt-4 p-3 bg-yellow-50 rounded border border-yellow-200">
        <div class="text-sm font-semibold text-yellow-800 mb-2 flex items-center">
          <el-icon class="mr-1"><Warning /></el-icon>
          变更摘要
        </div>
        <ul class="text-xs text-yellow-700 space-y-1">
          <li v-if="previewData.recognizedQuestion.type !== previewData.originalQuestion.type">
            • 题目类型: {{ getTypeLabel(previewData.originalQuestion.type) }} → {{ getTypeLabel(previewData.recognizedQuestion.type!) }}
          </li>
          <li v-if="previewData.recognizedQuestion.maxScore !== previewData.originalQuestion.maxScore">
            • 分值: {{ previewData.originalQuestion.maxScore }} 分 → {{ previewData.recognizedQuestion.maxScore }} 分
          </li>
          <li v-if="previewData.recognizedQuestion.content !== previewData.originalQuestion.content">
            • 题目内容已更新
          </li>
        </ul>
      </div>
    </div>

    <!-- Error Display -->
    <el-alert
      v-if="error"
      type="error"
      :title="error"
      :closable="false"
      show-icon
      class="mb-4"
    />

    <!-- Footer Actions -->
    <template #footer>
      <div class="flex justify-end gap-2">
        <el-button @click="handleCancel" :disabled="isSaving">
          取消 (保留原内容)
        </el-button>
        <el-button
          type="primary"
          @click="handleConfirm"
          :loading="isSaving"
        >
          确认 (更新题目内容)
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  InfoFilled,
  Document,
  DocumentChecked,
  Warning,
} from '@element-plus/icons-vue';
import MathRenderer from '@/components/MathRenderer.vue';
import type { RecognitionPreview } from '@/composables/useQuestionRecognition';

interface Props {
  modelValue: boolean;
  previewData: RecognitionPreview | null;
  error: string | null;
  isSaving?: boolean;
}

interface Emits {
  (e: 'update:modelValue', value: boolean): void;
  (e: 'confirm'): void;
  (e: 'cancel'): void;
}

const props = withDefaults(defineProps<Props>(), {
  isSaving: false,
});

const emit = defineEmits<Emits>();

const visible = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value),
});

/**
 * Check if there are any changes
 */
const hasChanges = computed(() => {
  if (!props.previewData) return false;
  const { originalQuestion, recognizedQuestion } = props.previewData;
  return (
    recognizedQuestion.type !== originalQuestion.type ||
    recognizedQuestion.maxScore !== originalQuestion.maxScore ||
    recognizedQuestion.content !== originalQuestion.content
  );
});

/**
 * Get question type label
 */
function getTypeLabel(type: string): string {
  const labels: Record<string, string> = {
    choice: '单选题',
    multiple_choice: '多选题',
    fill: '填空题',
    short_answer: '简答题',
    essay: '解答题',
    calculation: '计算题',
  };
  return labels[type] || type;
}

/**
 * Handle confirm button click
 */
function handleConfirm() {
  emit('confirm');
}

/**
 * Handle cancel button click
 */
function handleCancel() {
  emit('cancel');
}
</script>

<style scoped>
.preview-container {
  max-height: 70vh;
  overflow-y: auto;
}

.content-box {
  min-height: 300px;
}

.content-box::-webkit-scrollbar {
  width: 6px;
}

.content-box::-webkit-scrollbar-track {
  background: #f1f1f1;
  border-radius: 3px;
}

.content-box::-webkit-scrollbar-thumb {
  background: #c1c1c1;
  border-radius: 3px;
}

.content-box::-webkit-scrollbar-thumb:hover {
  background: #a1a1a1;
}
</style>
