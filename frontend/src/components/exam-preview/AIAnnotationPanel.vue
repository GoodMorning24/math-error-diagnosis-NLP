<template>
  <div
    class="annotation-panel w-[380px] bg-white shadow-lg rounded-lg sticky top-6 h-fit max-h-[calc(100vh-3rem)] overflow-hidden flex flex-col"
    :class="{ 'panel-empty': !currentQuestion }"
  >
    <!-- Navigator Section -->
    <div class="p-4 border-b border-gray-100 bg-gray-50/50 flex-shrink-0">
      <QuestionNavigator
        :questions="allQuestions"
        :annotations="annotations"
        :current-number="currentQuestion?.number"
        @select="emit('select-question', $event)"
      />
    </div>

    <div v-if="currentQuestion" class="panel-content flex flex-col h-full overflow-hidden">
      <!-- Panel Header -->
      <div class="panel-header bg-white border-b border-gray-200 px-4 py-3 z-10 flex-shrink-0">
        <div class="flex justify-between items-center mb-2">
          <div class="min-w-0 flex-1">
            <h3 class="text-base font-bold text-gray-900 truncate">AI 批注</h3>
            <p class="text-xs text-gray-500">第 {{ currentQuestion.number }} 题</p>
          </div>
          <el-button
            circle
            size="small"
            @click="emit('close')"
            class="ml-2 flex-shrink-0"
          >
            <el-icon><Close /></el-icon>
          </el-button>
        </div>
        <el-tabs v-model="activeTab" class="compact-tabs">
          <el-tab-pane label="AI 解答" name="answer" />
          <el-tab-pane label="历史" name="history" />
        </el-tabs>
      </div>

      <!-- Panel Body -->
      <div class="panel-body flex-1 overflow-y-auto">
        <!-- Answer Tab -->
        <div v-if="activeTab === 'answer'" class="p-3 space-y-3">
          <!-- Loading State -->
          <div
            v-if="currentAnnotation?.loading"
            class="py-8 flex flex-col items-center"
          >
            <el-skeleton :rows="3" animated />
            <div class="mt-3 text-gray-400 animate-pulse text-xs">AI 正在思考中...</div>
          </div>

          <!-- Results -->
          <div
            v-else-if="currentAnnotation?.results?.length"
            class="space-y-3"
          >
            <AIResultCard
              v-for="res in currentAnnotation.results"
              :key="res.provider"
              :result="res"
              :standard-answer="currentQuestion.standardAnswer"
              :is-retrying="currentAnnotation.retryingProviders?.includes(res.provider)"
              :expanded="expandedProviders[res.provider]"
              @apply-answer="emit('apply-answer', currentQuestion, $event)"
              @retry="emit('retry', res.provider)"
              @delete="emit('delete', res.provider)"
              @toggle-expand="toggleExpand(res.provider)"
            />

            <!-- Standard Answer Reference -->
            <div
              v-if="currentQuestion.standardAnswer"
              class="bg-emerald-50 p-2.5 rounded-lg border border-emerald-200"
            >
              <h4 class="text-xs font-bold text-emerald-900 mb-1 flex items-center">
                <el-icon class="mr-1 text-xs"><CircleCheck /></el-icon> 标准答案
              </h4>
              <div class="text-sm font-semibold text-emerald-700 break-words">
                <MathRenderer :formula="currentQuestion.standardAnswer" inline />
              </div>
            </div>

            <!-- Add More Models Section -->
            <div class="border-t pt-3 mt-3">
              <div v-if="!showAddModel">
                <el-button
                  size="small"
                  type="primary"
                  plain
                  class="w-full"
                  @click="showAddModel = true"
                  :loading="currentAnnotation.singleModelLoading"
                >
                  <el-icon class="mr-1"><Plus /></el-icon>
                  添加其他模型解答
                </el-button>
              </div>

              <div v-else class="bg-gray-50 p-3 rounded border border-gray-200" @click.stop>
                <div class="flex justify-between items-center mb-2">
                  <span class="text-xs font-bold text-gray-700">选择模型</span>
                  <el-button link size="small" @click="showAddModel = false">
                    <el-icon><Close /></el-icon>
                  </el-button>
                </div>
                <el-select
                  v-model="selectedModel"
                  placeholder="请选择模型"
                  size="small"
                  class="w-full mb-2"
                >
                  <el-option
                    v-for="model in availableModels"
                    :key="model.provider"
                    :label="model.name"
                    :value="model.provider"
                  />
                </el-select>
                <el-button
                  type="primary"
                  size="small"
                  class="w-full"
                  @click="handleSolve"
                  :disabled="!selectedModel"
                >
                  生成解答
                </el-button>
              </div>
            </div>
          </div>

          <!-- Empty State -->
          <div v-else class="py-6 text-center text-gray-400">
            <el-icon class="text-3xl mb-2"><Monitor /></el-icon>
            <p class="text-xs">暂无 AI 解答</p>

            <div class="mt-3 flex items-center justify-center gap-2">
              <el-select
                v-model="selectedModel"
                placeholder="选择模型"
                size="small"
                style="width: 140px"
              >
                <el-option
                  v-for="model in availableModels"
                  :key="model.provider"
                  :label="model.name"
                  :value="model.provider"
                />
              </el-select>
              <el-button
                type="primary"
                size="small"
                @click="handleSolve"
                :disabled="!selectedModel"
                :loading="currentAnnotation?.singleModelLoading"
              >
                生成解答
              </el-button>
            </div>
          </div>
        </div>

        <!-- History Tab -->
        <div v-else-if="activeTab === 'history'" class="p-3">
          <div v-if="historyLoading" class="py-8 text-center">
            <el-skeleton :rows="3" animated />
          </div>
          <div v-else-if="historyResults?.length" class="space-y-3">
            <AIResultCard
              v-for="res in historyResults"
              :key="res.provider + (res as any).timestamp"
              :result="res"
              :standard-answer="currentQuestion.standardAnswer"
              :expanded="expandedProviders[res.provider]"
              @apply-answer="emit('apply-answer', currentQuestion, $event)"
              @delete="emit('delete-history', res.provider, (res as any).timestamp)"
              @toggle-expand="toggleExpand(res.provider)"
            />
          </div>
          <div v-else class="py-12 text-center text-gray-400">
            <el-icon class="text-4xl mb-2"><Clock /></el-icon>
            <p class="text-sm">暂无历史记录</p>
          </div>
        </div>
      </div>
    </div>

    <!-- Empty State -->
    <div v-else class="flex-1 flex items-center justify-center text-gray-400">
      <div class="text-center p-6">
        <el-icon class="text-5xl mb-3"><Monitor /></el-icon>
        <p class="text-sm">请选择题目查看 AI 批注</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import {
  Close,
  Plus,
  Monitor,
  CircleCheck,
  Clock,
} from '@element-plus/icons-vue';
import QuestionNavigator from '@/components/shared/QuestionNavigator.vue';
import AIResultCard from './AIResultCard.vue';
import MathRenderer from '@/components/MathRenderer.vue';
import type { Question } from '@/shared/types';
import type { QuestionAnnotation, AIModel } from '@/types/ai';

interface Props {
  examId: string;
  currentQuestion: Question | null;
  allQuestions: Question[];
  annotations: Record<number, QuestionAnnotation>;
  availableModels: AIModel[];
  historyLoading?: boolean;
  historyResults?: any[];
}

const props = withDefaults(defineProps<Props>(), {
  historyLoading: false,
  historyResults: () => [],
});

const emit = defineEmits<{
  'close': [];
  'select-question': [number: number];
  'solve-question': [question: Question, provider: string];
  'apply-answer': [question: Question, answer: string];
  'retry': [provider: string];
  'delete': [provider: string];
  'delete-history': [provider: string, timestamp: number];
}>();

const activeTab = ref<'answer' | 'history'>('answer');
const showAddModel = ref(false);
const selectedModel = ref<string>('');
const expandedProviders = ref<Record<string, boolean>>({});

/**
 * Current annotation for the active question
 */
const currentAnnotation = computed(() => {
  return props.currentQuestion
    ? props.annotations[props.currentQuestion.number]
    : undefined;
});

/**
 * Toggle expand state for a provider
 */
function toggleExpand(provider: string): void {
  expandedProviders.value[provider] = !expandedProviders.value[provider];
}

/**
 * Handle solve button click
 */
function handleSolve(): void {
  if (!props.currentQuestion || !selectedModel.value) return;
  emit('solve-question', props.currentQuestion, selectedModel.value);
  showAddModel.value = false;
  selectedModel.value = '';
}
</script>

<style scoped>
.annotation-panel {
  transition: all 0.3s;
}

.panel-empty {
  opacity: 0.6;
}

.panel-body {
  background: #fafafa;
}

:deep(.compact-tabs .el-tabs__header) {
  margin-bottom: 0;
}

:deep(.compact-tabs .el-tabs__nav-wrap::after) {
  display: none;
}

:deep(.compact-tabs .el-tabs__item) {
  padding: 0 12px;
  font-size: 12px;
}
</style>
