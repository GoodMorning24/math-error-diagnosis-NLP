<script setup lang="ts">
import { computed } from 'vue'

interface ProviderAnalysis {
  provider: string
  model: string
  analysis: {
    score?: number
    feedback?: string
    keyPoints?: string[]
    mistakes?: string[]
    suggestions?: string[]
  }
  timestamp: string
  confidence?: number
}

interface MergedAnalysisItem {
  type: 'consensus' | 'conflict' | 'unique'
  category: string
  content: {
    consensus?: string
    conflicts?: Array<{
      provider: string
      model: string
      value: string
    }>
    unique?: {
      provider: string
      model: string
      value: string
    }
  }
}

interface Props {
  mergedAnalysis: MergedAnalysisItem[]
  providerAnalyses: ProviderAnalysis[]
  confidenceScore: number
}

const props = defineProps<Props>()

// 计算置信度颜色类
const confidenceColorClass = computed(() => {
  if (props.confidenceScore < 50) {
    return 'text-red-600 bg-red-50 border-red-200'
  } else if (props.confidenceScore < 75) {
    return 'text-yellow-600 bg-yellow-50 border-yellow-200'
  } else {
    return 'text-green-600 bg-green-50 border-green-200'
  }
})

// 获取分析项的样式类
const getItemClass = (type: string) => {
  switch (type) {
    case 'consensus':
      return 'border-l-4 border-green-500 bg-green-50'
    case 'conflict':
      return 'border-l-4 border-orange-500 bg-orange-50'
    case 'unique':
      return 'border-l-4 border-gray-400 bg-gray-50'
    default:
      return 'border-l-4 border-gray-300 bg-white'
  }
}

// 获取分类标题的图标
const getCategoryIcon = (type: string) => {
  switch (type) {
    case 'consensus':
      return '✓'
    case 'conflict':
      return '⚠'
    case 'unique':
      return '•'
    default:
      return '•'
  }
}

// 获取分类标题的样式类
const getCategoryTitleClass = (type: string) => {
  switch (type) {
    case 'consensus':
      return 'text-green-700 font-semibold'
    case 'conflict':
      return 'text-orange-700 font-semibold'
    case 'unique':
      return 'text-gray-600 font-semibold'
    default:
      return 'text-gray-700 font-semibold'
  }
}
</script>

<template>
  <div class="consensus-conflict-view space-y-6">
    <!-- 置信度分数显示 -->
    <div
      class="confidence-score p-4 rounded-lg border-2 flex items-center justify-between transition-all"
      :class="confidenceColorClass"
    >
      <div class="flex items-center space-x-3">
        <span class="text-2xl font-bold">{{ confidenceScore.toFixed(1) }}%</span>
        <span class="text-sm font-medium">分析置信度</span>
      </div>
      <div class="text-xs opacity-75">
        基于多个AI模型的一致性分析
      </div>
    </div>

    <!-- 参与分析的提供商信息 -->
    <div class="provider-info bg-white rounded-lg border border-gray-200 p-4">
      <h3 class="text-sm font-semibold text-gray-700 mb-3">参与分析模型</h3>
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        <div
          v-for="(analysis, index) in providerAnalyses"
          :key="index"
          class="flex items-center space-x-2 p-2 bg-gray-50 rounded-md text-sm"
        >
          <div class="w-2 h-2 rounded-full bg-blue-500"></div>
          <span class="font-medium text-gray-700">{{ analysis.provider }}</span>
          <span class="text-gray-500">{{ analysis.model }}</span>
          <span
            v-if="analysis.confidence"
            class="ml-auto text-xs px-2 py-0.5 rounded-full"
            :class="analysis.confidence > 75 ? 'bg-green-100 text-green-700' : analysis.confidence > 50 ? 'bg-yellow-100 text-yellow-700' : 'bg-red-100 text-red-700'"
          >
            {{ analysis.confidence.toFixed(0) }}%
          </span>
        </div>
      </div>
    </div>

    <!-- 分析结果列表 -->
    <div class="analysis-results space-y-4">
      <div
        v-for="(item, index) in mergedAnalysis"
        :key="index"
        class="analysis-item rounded-lg p-4 transition-all hover:shadow-md"
        :class="getItemClass(item.type)"
      >
        <!-- 分类标题 -->
        <div class="flex items-center space-x-2 mb-3">
          <span class="text-lg">{{ getCategoryIcon(item.type) }}</span>
          <span class="text-sm uppercase tracking-wide" :class="getCategoryTitleClass(item.type)">
            {{ item.category }}
          </span>
          <span class="text-xs px-2 py-0.5 rounded-full"
            :class="{
              'bg-green-100 text-green-700': item.type === 'consensus',
              'bg-orange-100 text-orange-700': item.type === 'conflict',
              'bg-gray-200 text-gray-600': item.type === 'unique'
            }"
          >
            {{ item.type === 'consensus' ? '一致' : item.type === 'conflict' ? '冲突' : '独特' }}
          </span>
        </div>

        <!-- 一致内容 -->
        <div v-if="item.type === 'consensus' && item.content.consensus" class="text-gray-800">
          {{ item.content.consensus }}
        </div>

        <!-- 冲突内容对比 -->
        <div v-else-if="item.type === 'conflict' && item.content.conflicts" class="space-y-3">
          <div class="text-sm text-orange-700 mb-2">不同模型的观点：</div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div
              v-for="(conflict, idx) in item.content.conflicts"
              :key="idx"
              class="p-3 bg-white rounded-md border border-orange-200"
            >
              <div class="flex items-center space-x-2 mb-2">
                <span class="text-xs font-medium text-orange-600">{{ conflict.provider }}</span>
                <span class="text-xs text-gray-400">{{ conflict.model }}</span>
              </div>
              <div class="text-sm text-gray-800">{{ conflict.value }}</div>
            </div>
          </div>
        </div>

        <!-- 独特内容 -->
        <div v-else-if="item.type === 'unique' && item.content.unique" class="space-y-2">
          <div class="text-sm text-gray-600 mb-2">
            <span class="font-medium">{{ item.content.unique.provider }}</span>
            <span class="text-gray-400">({{ item.content.unique.model }})</span>
            的独特观点：
          </div>
          <div class="p-3 bg-white rounded-md border border-gray-200 text-sm text-gray-800">
            {{ item.content.unique.value }}
          </div>
        </div>
      </div>
    </div>

    <!-- 空状态 -->
    <div v-if="mergedAnalysis.length === 0" class="text-center py-8 text-gray-500">
      <svg class="mx-auto h-12 w-12 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
      </svg>
      <p class="mt-2 text-sm">暂无分析结果</p>
    </div>
  </div>
</template>

<style scoped>
.consensus-conflict-view {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
}

.analysis-item {
  transition: all 0.2s ease-in-out;
}

.analysis-item:hover {
  transform: translateY(-1px);
}

@media (max-width: 768px) {
  .analysis-item {
    padding: 1rem;
  }

  .grid {
    grid-template-columns: 1fr;
  }
}
</style>
