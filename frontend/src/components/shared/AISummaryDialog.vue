<template>
  <!-- Question List -->
  <div class="question-list-panel w-64 border-r border-gray-200 bg-gray-50 flex flex-col flex-shrink-0">
    <!-- Header -->
    <div class="p-4 border-b border-gray-200 bg-white sticky top-0 z-10">
      <h3 class="text-sm font-bold text-gray-700">题目列表</h3>
    </div>

    <!-- Question Items -->
    <div class="flex-1 overflow-y-auto p-2 space-y-1">
      <div
        v-for="q in questions"
        :key="q.number"
        @click="$emit('select-question', q.number)"
        class="question-item px-3 py-2.5 rounded-lg border cursor-pointer transition-all hover:shadow-sm"
        :class="selectedQuestion === q.number ? 'bg-indigo-50 border-indigo-300 shadow-sm' : 'bg-white border-gray-200 hover:border-indigo-300 hover:shadow-sm'"
      >
        <div class="flex items-center justify-between mb-1">
          <span class="text-sm font-semibold text-gray-800">第 {{ q.number }} 题</span>
          <el-tag
            v-if="q.standardAnswer"
            size="small"
            type="success"
            effect="plain"
            class="!text-[10px]"
          >
            已完成
          </el-tag>
        </div>
        <div class="text-xs text-gray-500">{{ getQuestionTypeLabel(q.type) }}</div>
        <div v-if="getQuestionStats(q)" class="text-xs text-gray-400 mt-1 flex items-center gap-2">
          <span>{{ getQuestionStats(q)!.calls }}次</span>
          <span v-if="getQuestionStats(q)!.topAnswer">最多: {{ getQuestionStats(q)!.topAnswer }}</span>
          <span v-if="getQuestionStats(q)!.agreement"
            :class="getAgreementColor(getQuestionStats(q)!.agreement)">
            {{ getQuestionStats(q)!.agreement }}%一致
          </span>
        </div>
      </div>
    </div>
  </div>

  <!-- Detail Panel -->
  <div class="flex-1 flex flex-col bg-white overflow-hidden">
    <!-- Loading State -->
    <div v-if="loadingAllHistory" class="flex-1 flex items-center justify-center">
      <div class="text-center text-gray-400">
        <el-icon class="is-loading text-4xl mb-3 text-indigo-400"><Loading /></el-icon>
        <p class="text-sm">加载中...</p>
      </div>
    </div>

    <!-- Question Not Found State -->
    <div v-else-if="selectedQuestion && !hasQuestionHistory" class="flex-1 flex items-center justify-center bg-white">
      <div class="text-center text-gray-400">
        <el-icon class="text-5xl mb-3"><WarningFilled /></el-icon>
        <p class="text-sm mb-4">该题目暂无 AI 解答记录</p>
        <el-button type="primary" size="small" @click="$emit('refresh')">
          <el-icon class="mr-1"><Refresh /></el-icon>
          刷新数据
        </el-button>
      </div>
    </div>

    <!-- Detail Content -->
    <div v-else-if="selectedQuestion && hasQuestionHistory" class="flex-1 flex flex-col overflow-hidden bg-white">
      <!-- Tabs -->
      <div class="border-b border-gray-200 flex-shrink-0 bg-white">
        <el-tabs v-model="activeTab" class="summary-tabs">
          <el-tab-pane label="AI批注详情" name="details">
            <template #label>
              <el-icon class="mr-1"><DocumentCopy /></el-icon>
              AI批注详情
            </template>
          </el-tab-pane>
          <el-tab-pane label="模型统计" name="statistics">
            <template #label>
              <el-icon class="mr-1"><TrendCharts /></el-icon>
              模型统计
            </template>
          </el-tab-pane>
        </el-tabs>
      </div>

      <!-- Details Tab Content -->
      <div v-if="activeTab === 'details'" class="flex-1 overflow-hidden flex" style="min-height: 0;">
        <!-- Question Info -->
        <div class="question-info-panel w-80 border-r border-gray-200 p-5 overflow-y-auto flex-shrink-0 bg-gray-50">
          <div class="mb-5">
            <h3 class="text-lg font-bold text-gray-900 mb-3">第 {{ selectedQuestion }} 题</h3>
            <div class="text-sm text-gray-700 mb-4 leading-relaxed">
              <MathRenderer :formula="currentQuestion?.content || ''" />
            </div>
            <el-tag size="small" :type="getTypeTagType(currentQuestion?.type || 'choice')">
              {{ getQuestionTypeLabel(currentQuestion?.type || 'choice') }}
            </el-tag>
            <div class="text-xs text-gray-400 mt-2">
              分值: {{ currentQuestion?.maxScore }} 分
            </div>
          </div>

          <div v-if="currentQuestion?.standardAnswer" class="answer-box bg-emerald-50 p-4 rounded-lg border border-emerald-200 mb-4">
            <h4 class="text-xs font-bold text-emerald-900 mb-2 flex items-center">
              <el-icon class="mr-1"><CircleCheck /></el-icon>
              标准答案
            </h4>
            <div class="text-sm text-emerald-800 font-medium">
              <MathRenderer :formula="currentQuestion?.standardAnswer || ''" inline />
            </div>
          </div>

          <div v-if="currentQuestion?.remark" class="remark-box bg-amber-50 p-3 rounded-lg border border-amber-200 mb-4">
            <div class="flex items-start">
              <el-icon class="mr-1 mt-0.5 text-amber-600"><Document /></el-icon>
              <div>
                <span class="font-semibold text-amber-700 text-xs">备注:</span>
                <span class="text-amber-800 text-xs ml-1">{{ currentQuestion?.remark }}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- AI Results -->
        <div class="results-panel flex-1 p-5 overflow-y-auto bg-white" style="min-height: 0;">
          <h4 class="text-sm font-semibold text-gray-700 mb-3 flex items-center">
            <el-icon class="mr-1"><List /></el-icon>
            AI 解答结果
          </h4>
          <div v-if="currentHistory?.results?.length" class="results-grid">
            <div
              v-for="res in currentHistory.results"
              :key="res.provider"
              class="result-card rounded-xl border overflow-hidden bg-white shadow-sm hover:shadow-md transition-shadow"
              :class="res.success ? 'border-green-100' : 'border-red-100'"
            >
              <!-- Header -->
              <div class="card-header p-3 flex justify-between items-center" :class="res.success ? 'bg-green-50' : 'bg-red-50'">
                <div class="flex items-center">
                  <el-icon class="mr-2" :class="res.success ? 'text-green-600' : 'text-red-600'">
                    <CircleCheck v-if="res.success" />
                    <CircleClose v-else />
                  </el-icon>
                  <span class="text-sm font-semibold" :class="res.success ? 'text-green-900' : 'text-red-900'">
                    {{ getProviderName(res.provider) }}
                  </span>
                  <span v-if="res.model" class="text-xs text-gray-500 ml-2">({{ res.model }})</span>
                </div>
                <el-tag
                  v-if="res.success && currentQuestion?.standardAnswer"
                  :type="checkIfCorrect(res, currentQuestion) ? 'success' : 'warning'"
                  size="small"
                  effect="plain"
                >
                  {{ checkIfCorrect(res, currentQuestion) ? '一致' : '不一致' }}
                </el-tag>
              </div>

              <!-- Content -->
              <div class="card-body p-4">
                <!-- Answer -->
                <div class="answer-section mb-3">
                  <div class="text-xs text-gray-500 mb-1">AI 答案</div>
                  <div class="text-base font-bold" :class="res.success ? 'text-green-700' : 'text-red-600'">
                    <MathRenderer :formula="res.answer || '无答案'" inline />
                  </div>
                </div>

                <!-- Reasoning -->
                <div v-if="res.reasoning" class="reasoning-section">
                  <div
                    class="reasoning-header flex items-center gap-1 cursor-pointer text-xs text-gray-600 hover:text-gray-800 mb-2"
                    @click="toggleExpand(res.provider)"
                  >
                    <el-icon class="text-xs transition-transform" :class="{ 'rotate-90': expanded[res.provider] }">
                      <ArrowRight />
                    </el-icon>
                    <span class="font-medium">解析过程</span>
                  </div>
                  <div
                    v-show="expanded[res.provider]"
                    class="reasoning-content bg-gray-50 rounded-lg p-3 max-h-[300px] overflow-y-auto"
                  >
                    <MarkdownRenderer :content="res.reasoning" />
                  </div>
                </div>

                <!-- Error Message -->
                <div v-if="res.error" class="mt-2 p-2 bg-red-50 rounded text-xs text-red-700">
                  {{ res.error }}
                </div>
              </div>
            </div>
          </div>
          <div v-else class="empty-state text-center py-12">
            <el-icon class="text-4xl mb-2 text-gray-300"><List /></el-icon>
            <p class="text-sm text-gray-400">暂无 AI 解答结果</p>
          </div>
        </div>
      </div>

      <!-- Statistics Tab Content -->
      <div v-else-if="activeTab === 'statistics'" class="flex-1 overflow-hidden flex flex-col bg-white">
        <StatisticsPanel
          :questions="questions"
          :all-questions-history="allQuestionsHistory"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import {
  DocumentCopy,
  ArrowRight,
  Loading,
  WarningFilled,
  CircleCheck,
  CircleClose,
  Document,
  Refresh,
  TrendCharts,
  List,
} from '@element-plus/icons-vue';
import MathRenderer from '@/components/MathRenderer.vue';
import MarkdownRenderer from '@/components/MarkdownRenderer.vue';
import StatisticsPanel from './StatisticsPanel.vue';
import type { Question } from '@/shared/types';
import type { QuestionAnnotation } from '@/types/ai';
import { getProviderName } from '@/utils/model-registry';
import { areAnswersEquivalent } from '@/utils/answer-normalizer';

interface Props {
  examId: string;
  questions: Question[];
  allQuestionsHistory: Record<number, QuestionAnnotation>;
  selectedQuestion: number | null;
  loadingAllHistory?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  loadingAllHistory: false,
});

defineEmits<{
  'select-question': [number: number];
  'refresh': [];
  'close': [];
}>();

const activeTab = ref<'details' | 'statistics'>('details');
const expanded = ref<Record<string, boolean>>({});

// Computed: Check if current question has history data
const hasQuestionHistory = computed(() => {
  if (!props.selectedQuestion) return false;
  const history = props.allQuestionsHistory[props.selectedQuestion];
  return !!history && !!history.results && history.results.length > 0;
});

// Computed: Get current question data
const currentQuestion = computed(() => {
  if (!props.selectedQuestion) return undefined;
  return props.questions.find(q => q.number === props.selectedQuestion);
});

// Computed: Get current question history
const currentHistory = computed(() => {
  if (!props.selectedQuestion) return undefined;
  return props.allQuestionsHistory[props.selectedQuestion];
});

interface QuestionStats {
  calls: number;
  topAnswer: string;
  agreement: number;
}

function getQuestionStats(question: Question): QuestionStats | null {
  const history = props.allQuestionsHistory[question.number];
  if (!history?.results?.length) return null;

  const totalCalls = history.results.length;

  // Find most common answer
  const answerCounts = new Map<string, number>();
  history.results.forEach(res => {
    if (res.answer && res.success) {
      const key = res.answer;
      answerCounts.set(key, (answerCounts.get(key) || 0) + 1);
    }
  });

  let topAnswer = '';
  let maxCount = 0;
  answerCounts.forEach((count, answer) => {
    if (count > maxCount) {
      maxCount = count;
      topAnswer = answer;
    }
  });

  // Calculate agreement rate
  let agreement = 0;
  if (totalCalls > 0 && question.standardAnswer) {
    const standardAnswer = question.standardAnswer;
    const correctCount = history.results.filter(res =>
      res.success && res.answer && areAnswersEquivalent(String(res.answer), standardAnswer)
    ).length;
    agreement = Math.round((correctCount / totalCalls) * 100);
  }

  return { calls: totalCalls, topAnswer, agreement };
}

function getQuestionTypeLabel(type: string): string {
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

function getTypeTagType(type: string): 'success' | 'info' | 'warning' | 'danger' {
  const tagMap: Record<string, 'success' | 'info' | 'warning' | 'danger'> = {
    choice: 'success',
    multiple_choice: 'warning',
    fill: 'info',
    short_answer: 'info',
    essay: 'danger',
    calculation: 'warning',
  };
  return tagMap[type] || 'info';
}

function getAgreementColor(agreement: number): string {
  if (agreement >= 80) return 'text-green-600';
  if (agreement >= 60) return 'text-orange-500';
  return 'text-red-500';
}

function toggleExpand(provider: string): void {
  expanded.value[provider] = !expanded.value[provider];
}

interface AIResult {
  provider: string;
  success: boolean;
  answer?: string | null;
  reasoning?: string;
  error?: string;
  model?: string;
}

function checkIfCorrect(res: AIResult, question: Question | undefined): boolean {
  if (!res?.success || !question?.standardAnswer || !res?.answer) return false;
  return areAnswersEquivalent(String(res.answer), question.standardAnswer);
}
</script>

<style scoped>
.question-list-panel {
  /* Question list panel styles */
}

.question-item {
  transition: all 0.2s ease;
}

.question-info-panel {
  /* Question info panel styles */
}

.results-panel {
  /* AI results panel styles */
}

.results-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(400px, 1fr));
  gap: 1rem;
}

.result-card {
  transition: all 0.2s ease;
}

.card-header {
  /* Card header styles */
}

.card-body {
  /* Card body styles */
}

.answer-section {
  /* Answer section styles */
}

.reasoning-section {
  /* Reasoning section styles */
}

.reasoning-header {
  /* Reasoning header styles */
}

.reasoning-content {
  /* Reasoning content styles */
}

.answer-box {
  /* Standard answer box styles */
}

.remark-box {
  /* Remark box styles */
}

:deep(.summary-tabs .el-tabs__item) {
  font-weight: 500;
}

:deep(.summary-tabs .el-tabs__active-bar) {
  font-weight: 500;
}
</style>

<style>
/* Component global styles */
.question-item {
  transition: all 0.2s;
}

.question-item:hover {
  border-color: #c7d2fe !important;
}

.result-card {
  transition: all 0.15s;
}

.result-card:hover {
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
}

.rotate-90 {
  transform: rotate(90deg);
  transition: transform 0.2s;
}
</style>
