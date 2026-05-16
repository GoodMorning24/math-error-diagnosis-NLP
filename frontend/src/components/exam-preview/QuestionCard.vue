<template>
  <div
    class="question-item mb-8 pb-6 border-b border-gray-100 last:border-0"
    :class="{ 'has-annotation': hasAnnotation }"
    :id="`question-${question.number}`"
  >
    <div class="flex items-start gap-2">
      <div class="flex-1 text-left min-w-0">
        <!-- Question Header -->
        <div class="flex items-center mb-3 flex-wrap gap-2">
          <span class="inline-block bg-indigo-600 text-white font-semibold rounded px-2 py-0.5 text-xs shadow-sm">
            {{ question.number }}
          </span>
          <span class="text-xs font-semibold text-indigo-500 uppercase tracking-wide bg-indigo-50 px-2 py-0.5 rounded">
            {{ questionTypeLabel }}
          </span>

          <el-divider direction="vertical" />

          <!-- Difficulty Rating -->
          <div class="flex items-center gap-1 bg-orange-50 px-2 py-0.5 rounded" v-if="question.difficulty">
            <span class="text-[10px] text-orange-400 font-bold uppercase">难度</span>
            <el-rate
              :model-value="question.difficulty"
              disabled
              :max="5"
              size="small"
            />
          </div>

          <!-- Knowledge Points -->
          <div class="flex flex-wrap gap-1" v-if="question.knowledgePoints?.length">
            <el-tag
              v-for="kp in question.knowledgePoints"
              :key="typeof kp === 'string' ? kp : (kp._id || kp.id || kp.name)"
              size="small"
              type="info"
              effect="plain"
              class="!text-[10px] !px-1.5"
            >
              {{ typeof kp === 'string' ? kp : kp.name }}
            </el-tag>
          </div>

          <!-- Score Input & Actions -->
          <div class="flex items-center ml-auto gap-1">
            <el-tooltip content="设置分值" placement="top">
              <el-input
                :model-value="question.maxScore"
                @input="$emit('update:score', question, $event)"
                type="number"
                size="small"
                class="score-input"
                style="min-width: 120px; width: 120px;"
              >
                <template #append>分</template>
              </el-input>
            </el-tooltip>
            <el-button
              type="warning"
              link
              size="small"
              @click="$emit('edit', question)"
              title="编辑题目"
            >
              <el-icon><Edit /></el-icon>
            </el-button>
            <el-tooltip content="批改历史" placement="top">
              <el-button
                type="primary"
                link
                size="small"
                @click="$emit('toggle-annotation', question)"
                :class="{ 'active-annotation': hasAnnotation }"
                class="annotation-btn"
              >
                <el-icon><Monitor /></el-icon>
                <div
                  v-if="historyCount > 0"
                  class="ml-1.5 flex items-center gap-1"
                >
                  <span
                    class="inline-flex items-center justify-center px-1.5 py-0.5 rounded-full text-[10px] font-bold min-w-[18px]"
                    :class="hasAnnotation ? 'bg-indigo-100 text-indigo-700' : 'bg-gray-100 text-gray-600'"
                  >
                    {{ historyCount }}
                  </span>
                  <span
                    v-if="question.standardAnswer"
                    class="inline-flex items-center justify-center px-1.5 py-0.5 rounded-full text-[10px] font-bold min-w-[22px]"
                    :class="correctnessBadgeClass"
                  >
                    {{ correctnessRate }}%
                  </span>
                </div>
              </el-button>
            </el-tooltip>
            <el-tooltip content="刷新AI解析" placement="top">
              <el-button
                type="primary"
                link
                size="small"
                @click="$emit('refresh-ai', question)"
                :loading="isLoadingAI"
              >
                <el-icon><Refresh /></el-icon>
              </el-button>
            </el-tooltip>
            <el-tooltip content="重新识别" placement="top">
              <el-button
                type="info"
                link
                size="small"
                @click="handleReRecognize"
                :loading="isRecognizing"
              >
                <el-icon><Crop /></el-icon>
              </el-button>
            </el-tooltip>
            <el-tooltip content="难度分析" placement="top">
              <el-button
                type="success"
                link
                size="small"
                @click="$emit('analyze-difficulty', question)"
              >
                <el-icon><TrendCharts /></el-icon>
              </el-button>
            </el-tooltip>
            <el-tooltip content="拓展信息" placement="top">
              <el-button
                type="warning"
                link
                size="small"
                @click="$emit('analyze-extension', question)"
              >
                <el-icon><InfoFilled /></el-icon>
              </el-button>
            </el-tooltip>
            <el-tooltip content="同步到题库" placement="top">
              <el-button
                type="info"
                link
                size="small"
                @click="$emit('sync-to-bank', question)"
              >
                <el-icon><FolderChecked /></el-icon>
              </el-button>
            </el-tooltip>
          </div>
        </div>

        <!-- Question Content -->
        <div class="question-content text-base text-gray-800 leading-relaxed max-w-full overflow-hidden">
          <div v-if="question.imageUrl" class="mb-4">
            <div class="text-[10px] font-semibold text-gray-400 uppercase mb-1.5 flex items-center tracking-tight">
              <el-icon class="mr-0.5 text-xs"><Picture /></el-icon> 扫描原图
            </div>
            <el-image
              :src="question.imageUrl"
              :preview-src-list="[question.imageUrl]"
              class="max-w-full rounded border border-gray-200 cursor-zoom-in hover:shadow-md transition-all max-h-[300px]"
              fit="contain"
            />
          </div>
          <div class="whitespace-pre-wrap break-words max-w-full overflow-hidden">
            <MathRenderer :formula="question.content" />
          </div>
        </div>

        <!-- Standard Answer -->
        <div
          v-if="question.standardAnswer !== undefined"
          class="mt-4 p-3 bg-emerald-50 rounded border border-emerald-200 max-w-full group"
        >
          <div class="flex justify-between items-center mb-1">
            <div class="text-xs font-semibold text-emerald-700 uppercase flex items-center tracking-wide">
              <el-icon class="mr-1 text-xs"><CircleCheck /></el-icon> 标准答案
            </div>
            <el-button
              type="primary"
              link
              size="small"
              @click="$emit('edit-answer', question)"
              class="opacity-0 group-hover:opacity-100 transition-opacity"
            >
              <el-icon class="text-sm"><Edit /></el-icon>
            </el-button>
          </div>
          <div class="text-emerald-900 text-sm break-words">
            <MathRenderer :formula="question.standardAnswer" inline />
          </div>
        </div>
        <div v-else class="mt-3">
          <el-button
            type="success"
            plain
            size="small"
            @click="$emit('edit-answer', question)"
          >
            <el-icon class="mr-1 text-sm"><Plus /></el-icon> 添加标准答案
          </el-button>
        </div>
      </div>
    </div>

    <!-- Re-Recognition Preview Dialog -->
    <ReRecognitionPreviewDialog
      v-model="showPreviewDialog"
      :preview-data="previewData"
      :error="recognitionError"
      :is-saving="isSaving"
      @confirm="handleConfirmUpdate"
      @cancel="handleCancelUpdate"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  Monitor,
  Edit,
  Refresh,
  Crop,
  TrendCharts,
  InfoFilled,
  FolderChecked,
  Picture,
  CircleCheck,
  Plus,
} from '@element-plus/icons-vue';
import MathRenderer from '@/components/MathRenderer.vue';
import ReRecognitionPreviewDialog from './ReRecognitionPreviewDialog.vue';
import { useQuestionRecognition } from '@/composables/useQuestionRecognition';
import type { Question } from '@/shared/types';

interface Props {
  question: Question;
  allQuestions: any; // Ref<Question[]>
  examId: string;
  isCurrent?: boolean;
  hasAnnotation?: boolean;
  historyCount?: number;
  correctnessRate?: number;
  isLoadingAI?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  isCurrent: false,
  hasAnnotation: false,
  historyCount: 0,
  correctnessRate: 0,
  isLoadingAI: false,
});

const emit = defineEmits<{
  'update:score': [question: Question, score: number];
  'edit': [question: Question];
  'toggle-annotation': [question: Question];
  'refresh-ai': [question: Question];
  'analyze-difficulty': [question: Question];
  'analyze-extension': [question: Question];
  'sync-to-bank': [question: Question];
  'edit-answer': [question: Question];
}>();

// Use question recognition composable
const {
  reRecognizeQuestion,
  confirmRecognition,
  cancelRecognition,
  isRecognizing,
  isSaving,
  recognitionError,
  showPreview,
  previewData,
} = useQuestionRecognition(computed(() => props.examId));

// Local state for dialog
const showPreviewDialog = computed({
  get: () => showPreview.value,
  set: (value) => {
    if (!value) {
      cancelRecognition();
    }
  },
});

/**
 * Handle re-recognize button click
 */
async function handleReRecognize() {
  await reRecognizeQuestion(props.question, props.allQuestions);
}

/**
 * Handle confirm update
 */
async function handleConfirmUpdate() {
  await confirmRecognition(props.allQuestions);
}

/**
 * Handle cancel update
 */
function handleCancelUpdate() {
  cancelRecognition();
}

/**
 * Get question type label
 */
const questionTypeLabel = computed(() => {
  const labels: Record<string, string> = {
    choice: '单选题',
    multiple_choice: '多选题',
    fill: '填空题',
    short_answer: '简答题',
    essay: '解答题',
    calculation: '计算题',
  };
  return labels[props.question.type] || props.question.type;
});

/**
 * Get correctness badge class
 */
const correctnessBadgeClass = computed(() => {
  if (!props.correctnessRate) return 'bg-gray-100 text-gray-600';
  if (props.correctnessRate >= 80) return 'bg-emerald-100 text-emerald-700';
  if (props.correctnessRate >= 50) return 'bg-yellow-100 text-yellow-700';
  return 'bg-red-100 text-red-700';
});
</script>

<style scoped>
.question-item {
  transition: all 0.2s;
}

.annotation-btn {
  position: relative;
}

.annotation-btn.active-annotation {
  color: var(--el-color-primary);
}

.question-content :deep(.el-image) {
  display: block;
}

.score-input :deep(.el-input__inner) {
  text-align: center;
}
</style>
