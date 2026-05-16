<template>
  <el-dialog
    :model-value="visible"
    :title="`题目难度分析 - 第 ${question?.number} 题`"
    width="700px"
    :close-on-click-modal="false"
    @update:model-value="emit('update:visible', $event)"
  >
    <div v-if="question" class="difficulty-analysis-dialog">
      <!-- Question Preview -->
      <div class="mb-4 p-3 bg-gray-50 rounded border">
        <div class="text-xs text-gray-500 mb-1">题目内容</div>
        <div class="text-sm text-gray-800">
          <MathRenderer :formula="question.content" />
        </div>
      </div>

      <!-- Analysis Result -->
      <div v-if="loading" class="py-8 text-center">
        <el-skeleton :rows="4" animated />
        <div class="mt-3 text-gray-400 animate-pulse text-xs">AI 正在分析难度...</div>
      </div>

      <div v-else-if="analysis" class="space-y-4">
        <!-- Radar Chart Visualization -->
        <div class="bg-white p-4 rounded border">
          <h4 class="text-sm font-bold text-gray-700 mb-3">难度雷达图</h4>
          <div ref="chartRef" class="h-[300px]"></div>
        </div>

        <!-- Detailed Scores -->
        <div class="grid grid-cols-2 gap-3">
          <div class="bg-blue-50 p-3 rounded border border-blue-200">
            <div class="text-xs text-blue-600 mb-1">计算难度</div>
            <div class="text-2xl font-bold text-blue-700">{{ analysis.computationalComplexity }}/5</div>
          </div>
          <div class="bg-purple-50 p-3 rounded border border-purple-200">
            <div class="text-xs text-purple-600 mb-1">知识点交叉</div>
            <div class="text-2xl font-bold text-purple-700">{{ analysis.knowledgeIntersection }}/5</div>
          </div>
          <div class="bg-green-50 p-3 rounded border border-green-200">
            <div class="text-xs text-green-600 mb-1">思维跳跃性</div>
            <div class="text-2xl font-bold text-green-700">{{ analysis.cognitiveLeap }}/5</div>
          </div>
          <div class="bg-orange-50 p-3 rounded border border-orange-200">
            <div class="text-xs text-orange-600 mb-1">步骤长度</div>
            <div class="text-2xl font-bold text-orange-700">{{ analysis.stepLength }}/5</div>
          </div>
        </div>

        <!-- Overall Difficulty -->
        <div class="bg-indigo-50 p-4 rounded-lg border border-indigo-200">
          <div class="flex items-center justify-between">
            <div>
              <div class="text-xs text-indigo-600 mb-1">综合难度</div>
              <div class="text-3xl font-bold text-indigo-700">{{ analysis.overallDifficulty }}/5</div>
            </div>
            <el-rate
              :model-value="analysis.overallDifficulty"
              disabled
              :max="5"
              size="large"
            />
          </div>
        </div>

        <!-- Reasoning -->
        <div class="bg-gray-50 p-3 rounded border">
          <h4 class="text-sm font-bold text-gray-700 mb-2">分析说明</h4>
          <div class="text-sm text-gray-600 whitespace-pre-wrap">{{ analysis.reasoning }}</div>
        </div>

        <!-- Metadata -->
        <div class="text-xs text-gray-400 flex justify-between">
          <span>模型: {{ analysis.provider }}</span>
          <span>{{ formatDate(analysis.analyzedAt) }}</span>
        </div>
      </div>

      <!-- Empty State -->
      <div v-else class="py-12 text-center text-gray-400">
        <el-icon class="text-5xl mb-3"><TrendCharts /></el-icon>
        <p>暂无难度分析</p>
      </div>
    </div>

    <template #footer>
      <div class="flex justify-between items-center">
        <div class="text-sm text-gray-500">
          {{ analysis ? '难度分析已完成' : '点击"开始分析"生成难度报告' }}
        </div>
        <div class="space-x-2">
          <el-button @click="emit('update:visible', false)">关闭</el-button>
          <el-button
            v-if="!analysis"
            type="primary"
            @click="handleAnalyze"
            :loading="loading"
          >
            开始分析
          </el-button>
          <el-button
            v-else
            type="primary"
            @click="handleAnalyze"
            :loading="loading"
          >
            重新分析
          </el-button>
        </div>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, watch, nextTick, onUnmounted } from 'vue';
import * as echarts from 'echarts';
import { TrendCharts } from '@element-plus/icons-vue';
import MathRenderer from '@/components/MathRenderer.vue';
import type { Question } from '@/shared/types';
import type { DifficultyAnalysis } from '@/types/extension';

interface Props {
  visible: boolean;
  question: Question | null;
  loading?: boolean;
  analysis?: DifficultyAnalysis | null;
}

const props = withDefaults(defineProps<Props>(), {
  loading: false,
  analysis: null,
});

const emit = defineEmits<{
  'update:visible': [value: boolean];
  'analyze': [];
}>();

const chartRef = ref<HTMLElement>();
let chartInstance: echarts.ECharts | null = null;

/**
 * Handle analyze button click
 */
function handleAnalyze(): void {
  emit('analyze');
}

/**
 * Format date for display
 */
function formatDate(date: Date): string {
  return new Date(date).toLocaleString('zh-CN');
}

/**
 * Initialize radar chart
 */
function initChart(): void {
  if (!chartRef.value || !props.analysis) return;

  // Dispose existing chart
  if (chartInstance) {
    chartInstance.dispose();
  }

  // Create new chart
  chartInstance = echarts.init(chartRef.value);

  const option: echarts.EChartsOption = {
    radar: {
      indicator: [
        { name: '计算难度', max: 5 },
        { name: '知识点交叉', max: 5 },
        { name: '思维跳跃性', max: 5 },
        { name: '步骤长度', max: 5 },
      ],
      shape: 'polygon',
      axisName: {
        color: '#666',
        fontSize: 12,
      },
      splitArea: {
        areaStyle: {
          color: ['#f5f5f5', '#fff'],
        },
      },
    },
    series: [
      {
        type: 'radar',
        data: [
          {
            value: [
              props.analysis.computationalComplexity,
              props.analysis.knowledgeIntersection,
              props.analysis.cognitiveLeap,
              props.analysis.stepLength,
            ],
            name: '难度维度',
            areaStyle: {
              color: 'rgba(99, 102, 241, 0.3)',
            },
            lineStyle: {
              color: 'rgb(99, 102, 241)',
              width: 2,
            },
            itemStyle: {
              color: 'rgb(99, 102, 241)',
            },
          },
        ],
      },
    ],
  };

  chartInstance.setOption(option);
}

/**
 * Watch for visibility changes to init chart
 */
watch(
  () => [props.visible, props.analysis],
  async ([visible, analysis]) => {
    if (visible && analysis) {
      await nextTick();
      initChart();
    }
  },
  { immediate: true }
);

/**
 * Handle window resize
 */
function handleResize(): void {
  chartInstance?.resize();
}

window.addEventListener('resize', handleResize);

/**
 * Cleanup chart instance
 */
onUnmounted(() => {
  window.removeEventListener('resize', handleResize);
  chartInstance?.dispose();
});
</script>

<style scoped>
.difficulty-analysis-dialog {
  /* Container styles */
}
</style>
