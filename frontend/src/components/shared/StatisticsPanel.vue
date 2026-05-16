<template>
  <div class="statistics-panel h-full flex flex-col p-5">
    <!-- Statistics Cards -->
    <div class="stats-cards-grid mb-5">
      <!-- Total Batches -->
      <div class="stat-card bg-gradient-to-br from-purple-50 to-purple-100 border border-purple-200 rounded-xl p-4">
        <div class="flex items-center justify-between">
          <div>
            <div class="text-2xl font-bold text-purple-700">{{ overallStats.totalBatches }}</div>
            <div class="text-xs text-purple-600">总批次次数</div>
          </div>
          <el-icon class="text-3xl text-purple-400"><Operation /></el-icon>
        </div>
      </div>

      <!-- Model Coverage -->
      <div class="stat-card bg-gradient-to-br from-green-50 to-green-100 border border-green-200 rounded-xl p-4">
        <div class="flex items-center justify-between">
          <div>
            <div class="text-2xl font-bold text-green-700">{{ overallStats.coverage }}%</div>
            <div class="text-xs text-green-600">模型覆盖率</div>
          </div>
          <el-icon class="text-3xl text-green-400"><CircleCheck /></el-icon>
        </div>
      </div>

      <!-- Average Accuracy -->
      <div class="stat-card bg-gradient-to-br from-blue-50 to-blue-100 border border-blue-200 rounded-xl p-4">
        <div class="flex items-center justify-between">
          <div>
            <div class="text-2xl font-bold text-blue-700">{{ overallStats.averageAccuracy }}%</div>
            <div class="text-xs text-blue-600">平均正确率</div>
          </div>
          <el-icon class="text-3xl text-blue-400"><TrendCharts /></el-icon>
        </div>
      </div>

      <!-- Best Model -->
      <div class="stat-card bg-gradient-to-br from-indigo-50 to-indigo-100 border border-indigo-200 rounded-xl p-4">
        <div class="flex items-center justify-between">
          <div>
            <div class="text-lg font-bold text-indigo-700">{{ overallStats.bestModel }}</div>
            <div class="text-xs text-indigo-600">最佳模型</div>
          </div>
          <el-icon class="text-3xl text-indigo-400"><Trophy /></el-icon>
        </div>
      </div>
    </div>

    <!-- Filter Bar -->
    <div class="filter-bar flex items-center gap-3 mb-5 p-3 bg-gray-50 rounded-lg border border-gray-200">
      <span class="text-sm text-gray-600">题型筛选:</span>
      <el-select
        v-model="filterType"
        placeholder="全部题型"
        size="small"
        style="width: 150px"
        clearable
      >
        <el-option label="全部题型" value="" />
        <el-option label="单选题" value="choice" />
        <el-option label="多选题" value="multiple_choice" />
        <el-option label="填空题" value="fill" />
        <el-option label="解答题" value="essay" />
      </el-select>

      <span class="text-sm text-gray-600">模型:</span>
      <el-select
        v-model="filterProvider"
        placeholder="全部模型"
        size="small"
        style="width: 180px"
        clearable
      >
        <el-option label="全部模型" value="" />
        <el-option
          v-for="model in availableModels"
          :key="model.provider"
          :label="model.name"
          :value="model.provider"
        />
      </el-select>

      <el-button size="small" @click="handleRefresh">
        <el-icon><Refresh /></el-icon>
        刷新
      </el-button>
    </div>

    <!-- Question Type Tables -->
    <div class="tables-container flex-1 overflow-y-auto space-y-4 pr-2">
      <div
        v-for="typeGroup in filteredTypeGroups"
        :key="typeGroup.type"
        class="type-section border border-gray-200 rounded-lg overflow-hidden"
      >
        <!-- Type Header -->
        <div
          class="type-header flex items-center justify-between p-3 cursor-pointer hover:bg-gray-50 transition-colors"
          @click="toggleTypeSection(typeGroup.type)"
        >
          <div class="flex items-center">
            <h3 class="text-sm font-bold text-gray-700">{{ getTypeLabel(typeGroup.type) }}</h3>
            <span class="text-xs text-gray-500 ml-2">({{ typeGroup.count }}次)</span>
          </div>
          <el-icon class="transition-transform" :class="{ 'rotate-180': expandedSections[typeGroup.type] }">
            <ArrowDown />
          </el-icon>
        </div>

        <!-- Table -->
        <div v-show="expandedSections[typeGroup.type]">
          <el-table :data="typeGroup.models" size="small" class="type-table">
            <el-table-column prop="provider" label="模型" width="140">
              <template #default="{ row }">
                {{ getProviderName(row.provider) }}
              </template>
            </el-table-column>
            <el-table-column prop="count" label="次数" width="80" align="center" />
            <el-table-column prop="correct" label="正确" width="80" align="center">
              <template #default="{ row }">
                <span class="text-green-600 font-medium">{{ row.correct }}</span>
              </template>
            </el-table-column>
            <el-table-column prop="incorrect" label="错误" width="80" align="center">
              <template #default="{ row }">
                <span class="text-red-600 font-medium">{{ row.incorrect }}</span>
              </template>
            </el-table-column>
            <el-table-column prop="accuracy" label="正确率" width="100" align="center">
              <template #default="{ row }">
                <el-tag
                  size="small"
                  :type="getAccuracyType(row.accuracy)"
                  effect="plain"
                >
                  {{ row.accuracy }}%
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="actions" label="操作" width="120" align="center">
              <template #default="{ row }">
                <el-button
                  v-if="row.incorrect > 0"
                  type="text"
                  size="small"
                  @click="handleViewErrors(row)"
                  class="text-indigo-600 hover:text-indigo-800"
                >
                  查看错题({{ row.incorrect }})
                </el-button>
                <span v-else class="text-xs text-gray-400">无错题</span>
              </template>
            </el-table-column>
          </el-table>
        </div>
      </div>
    </div>

    <!-- Error Details Dialog -->
    <el-dialog
      v-model="errorDialogVisible"
      :title="`${getProviderName(selectedErrorModel?.provider || '')} - 错题详情`"
      width="80%"
      top="5vh"
    >
      <div v-if="selectedErrorModel" class="error-details-container">
        <!-- Summary -->
        <div class="mb-4 p-3 bg-red-50 rounded-lg border border-red-200">
          <div class="flex items-center gap-4 text-sm">
            <span class="font-medium text-red-900">
              共 <span class="text-lg font-bold">{{ selectedErrorModel.errors.length }}</span> 道错题
            </span>
            <span class="text-gray-600">正确率: {{ selectedErrorModel.accuracy }}%</span>
          </div>
        </div>

        <!-- Error List -->
        <div class="error-list space-y-3 max-h-[60vh] overflow-y-auto">
          <div
            v-for="(error, index) in selectedErrorModel.errors"
            :key="index"
            class="error-item border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow"
          >
            <div class="flex items-start gap-3 mb-3">
              <div class="flex-shrink-0 w-8 h-8 bg-red-100 rounded-full flex items-center justify-center">
                <span class="text-red-600 font-bold text-sm">{{ error.questionNumber }}</span>
              </div>
              <div class="flex-1">
                <div class="flex items-center gap-2 mb-2">
                  <span class="text-sm font-semibold text-gray-800">第 {{ error.questionNumber }} 题</span>
                  <el-tag size="small" type="danger" effect="plain">答错</el-tag>
                </div>
                <div class="grid grid-cols-2 gap-4">
                  <!-- AI Answer -->
                  <div class="answer-box bg-red-50 p-3 rounded border border-red-200">
                    <div class="text-xs text-red-700 font-semibold mb-1 flex items-center">
                      <el-icon class="mr-1"><CircleClose /></el-icon>
                      AI 答案
                    </div>
                    <div class="text-sm text-red-800 font-medium break-words">
                      {{ error.answer || '无答案' }}
                    </div>
                  </div>
                  <!-- Standard Answer -->
                  <div class="answer-box bg-green-50 p-3 rounded border border-green-200">
                    <div class="text-xs text-green-700 font-semibold mb-1 flex items-center">
                      <el-icon class="mr-1"><CircleCheck /></el-icon>
                      标准答案
                    </div>
                    <div class="text-sm text-green-800 font-medium break-words">
                      {{ error.standardAnswer || '无标准答案' }}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <template #footer>
        <el-button @click="errorDialogVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, reactive } from 'vue';
import {
  ArrowDown,
  Operation,
  CircleCheck,
  CircleClose,
  TrendCharts,
  Trophy,
  Refresh,
} from '@element-plus/icons-vue';
import { AI_MODEL_REGISTRY, getProviderName } from '@/utils/model-registry';
import type { Question } from '@/shared/types';
import type { QuestionAnnotation } from '@/types/ai';
import { areAnswersEquivalent } from '@/utils/answer-normalizer';

interface Props {
  questions: Question[];
  allQuestionsHistory: Record<number, QuestionAnnotation>;
}

const props = defineProps<Props>();

const filterType = ref<string>('');
const filterProvider = ref<string>('');

// Error dialog state
const errorDialogVisible = ref(false);
const selectedErrorModel = ref<ModelStats | null>(null);

// Track expanded state for each type section
const expandedSections = reactive<Record<string, boolean>>({
  choice: true,
  multiple_choice: true,
  fill: true,
  essay: true,
});

const availableModels = computed(() => AI_MODEL_REGISTRY);

interface OverallStats {
  totalBatches: number;
  coverage: number;
  averageAccuracy: number;
  bestModel: string;
}

interface ModelStats {
  provider: string;
  count: number;
  correct: number;
  incorrect: number;
  accuracy: number;
  errors: Array<{
    questionNumber: number;
    provider: string;
    answer: string;
    standardAnswer: string;
  }>;
}

interface TypeGroup {
  type: string;
  count: number;
  expanded: boolean;
  models: ModelStats[];
}

// Computed: Get overall statistics
const overallStats = computed((): OverallStats => {
  let totalBatches = 0;
  const modelSet = new Set<string>();
  let totalCorrect = 0;
  const totalQuestions = props.questions.filter(q => {
    if (!q.number) return false;
    const history = props.allQuestionsHistory[q.number];
    return history?.results?.length ? true : false;
  });
  let bestModel = '';
  let bestAccuracy = 0;

  totalQuestions.forEach(q => {
    const history = props.allQuestionsHistory[q.number!];
    if (!history?.results) return;

    history.results.forEach(res => {
      totalBatches++;
      modelSet.add(res.provider);
      if (q.standardAnswer && res.success && areAnswersEquivalent(String(res.answer), q.standardAnswer)) {
        totalCorrect++;
      }
    });
  });

  const coverage = Math.round((modelSet.size / Math.max(AI_MODEL_REGISTRY.length, 1)) * 100);
  const averageAccuracy = totalBatches > 0 ? Math.round((totalCorrect / totalBatches) * 100) : 0;

  // Find best model
  const modelAccuracy = new Map<string, { correct: number; total: number }>();
  props.questions.forEach(q => {
    const history = props.allQuestionsHistory[q.number!];
    if (!history?.results) return;

    const modelResults = new Map<string, { correct: number; total: number }>();
    history.results.forEach(res => {
      if (!modelResults.has(res.provider)) {
        modelResults.set(res.provider, { correct: 0, total: 0 });
      }
      modelResults.get(res.provider)!.total++;
      if (q.standardAnswer && res.success && areAnswersEquivalent(String(res.answer), q.standardAnswer)) {
        modelResults.get(res.provider)!.correct++;
      }
    });

    modelResults.forEach((stats, provider) => {
      if (!modelAccuracy.has(provider)) {
        modelAccuracy.set(provider, { correct: 0, total: 0 });
      }
      const existing = modelAccuracy.get(provider)!;
      modelAccuracy.set(provider, {
        correct: existing.correct + stats.correct,
        total: existing.total + stats.total
      });
    });
  });

  modelAccuracy.forEach((stats, provider) => {
    const accuracy = stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0;
    if (accuracy > bestAccuracy) {
      bestAccuracy = accuracy;
      bestModel = provider;
    }
  });

  return {
    totalBatches: Math.round(totalBatches),
    coverage,
    averageAccuracy,
    bestModel: bestModel ? getProviderName(bestModel) : '-'
  };
});

// Computed: Group questions by type and calculate statistics
const filteredTypeGroups = computed((): TypeGroup[] => {
  const typeMap = new Map<string, {
    type: string;
    count: number;
    models: ModelStats[];
  }>();

  props.questions.forEach(q => {
    const history = props.allQuestionsHistory[q.number!];
    if (!history?.results?.length) return;

    // Check if matches filters
    if (filterType.value && q.type !== filterType.value) return;

    if (!typeMap.has(q.type)) {
      typeMap.set(q.type, {
        type: q.type,
        count: 0,
        models: [],
      });
    }
    typeMap.get(q.type)!.count++;

    // Process each model's results for this question
    const modelResults = new Map<string, ModelStats>();
    history.results.forEach(res => {
      if (!modelResults.has(res.provider)) {
        modelResults.set(res.provider, {
          provider: res.provider,
          count: 0,
          correct: 0,
          incorrect: 0,
          accuracy: 0,
          errors: [],
        });
      }

      const stats = modelResults.get(res.provider)!;
      stats.count++;

      if (q.standardAnswer && res.success) {
        if (areAnswersEquivalent(String(res.answer), q.standardAnswer)) {
          stats.correct++;
        } else {
          stats.incorrect++;
          stats.errors.push({
            questionNumber: q.number,
            provider: res.provider,
            answer: String(res.answer),
            standardAnswer: q.standardAnswer,
          });
        }
      } else {
        stats.incorrect++;
      }
    });

    modelResults.forEach((stats) => {
      stats.accuracy = stats.count > 0 ? Math.round((stats.correct / stats.count) * 100) : 0;
      typeMap.get(q.type)!.models.push(stats);
    });
  });

  // Sort by type and count
  const typeOrder = ['choice', 'multiple_choice', 'fill', 'essay', 'calculation', 'short_answer'];
  const result: TypeGroup[] = [];

  typeOrder.forEach(type => {
    if (typeMap.has(type)) {
      const group = typeMap.get(type)!;
      result.push({
        ...group,
        expanded: expandedSections[type] || false,
      });
    }
  });

  // Add types with data but not in order
  typeMap.forEach((group, type) => {
    if (!typeOrder.includes(type)) {
      result.push({
        ...group,
        expanded: expandedSections[type] || false,
      });
    }
  });

  return result;
});

function getTypeLabel(type: string): string {
  const labels: Record<string, string> = {
    choice: '单选题',
    multiple_choice: '多选题',
    fill: '填空题',
    essay: '解答题',
    calculation: '计算题',
    short_answer: '简答题',
  };
  return labels[type] || type;
}

function getAccuracyType(accuracy: number): 'success' | 'warning' | 'danger' | 'info' {
  if (accuracy >= 80) return 'success';
  if (accuracy >= 60) return 'warning';
  if (accuracy >= 40) return 'info';
  return 'danger';
}

function toggleTypeSection(type: string): void {
  expandedSections[type] = !expandedSections[type];
}

function handleRefresh(): void {
  emit('refresh');
}

function handleViewErrors(row: ModelStats): void {
  selectedErrorModel.value = row;
  errorDialogVisible.value = true;
}

const emit = defineEmits<{
  'refresh': [];
}>();
</script>

<style scoped>
.statistics-panel {
  /* Statistics panel styles */
}

.stats-cards-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 1rem;
}

.stat-card {
  /* Stat card styles */
}

.filter-bar {
  /* Filter bar styles */
}

.type-section {
  /* Type section styles */
}

.type-header {
  /* Type header styles */
}

.type-table {
  /* Type table styles */
}

:deep(.type-table .el-table__header-wrapper) {
  background-color: #f9fafb;
}

:deep(.type-table .el-table__header th) {
  font-weight: 600;
  color: #374151;
}
</style>
