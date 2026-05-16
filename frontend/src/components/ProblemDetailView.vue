<template>
  <div class="problem-detail-view">
    <!-- Problem Header -->
    <div class="problem-header mb-6">
      <div class="flex items-start justify-between">
        <div class="flex-1">
          <h2 class="text-xl font-bold text-gray-900 mb-2">{{ problem.title }}</h2>
          <div class="flex items-center space-x-3">
            <el-tag :type="getDifficultyTagType(problem.difficulty)" size="small">
              {{ getDifficultyText(problem.difficulty) }}
            </el-tag>
            <el-tag :type="getTypeTagType(problem.type)" size="small">
              {{ getTypeText(problem.type) }}
            </el-tag>
            <div class="flex items-center space-x-1 text-blue-600">
              <el-icon><TrendCharts /></el-icon>
              <span class="text-sm font-medium">置信度: {{ (problem.confidence * 100).toFixed(1) }}%</span>
            </div>
          </div>
        </div>
        
        <div class="flex items-center space-x-2">
          <el-button size="small" @click="copyProblem">
            <el-icon><CopyDocument /></el-icon>
          </el-button>
          <el-button size="small" @click="$emit('close')">
            <el-icon><Close /></el-icon>
          </el-button>
        </div>
      </div>
    </div>

    <!-- Main Content Grid -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <!-- Left Column: Problem Content -->
      <div class="space-y-6">
        <!-- Problem Content -->
        <div class="bg-white border border-gray-200 rounded-lg p-6">
          <h3 class="text-lg font-semibold text-gray-900 mb-4">题目内容</h3>
          <div class="prose prose-sm max-w-none">
            <div class="whitespace-pre-wrap text-gray-800 leading-relaxed">
              {{ problem.content }}
            </div>
          </div>
        </div>

        <!-- Problem Metadata -->
        <div v-if="problem.metadata" class="bg-blue-50 border border-blue-200 rounded-lg p-6">
          <h3 class="text-lg font-semibold text-blue-900 mb-4">题目信息</h3>
          
          <el-descriptions :column="1" size="small">
            <el-descriptions-item v-if="problem.metadata.estimatedDuration" label="预计用时">
              {{ problem.metadata.estimatedDuration }}分钟
            </el-descriptions-item>
            
            <el-descriptions-item v-if="problem.metadata.source" label="题目来源">
              {{ problem.metadata.source }}
            </el-descriptions-item>
            
            <el-descriptions-item v-if="problem.metadata.knowledgePoints?.length" label="知识点">
              <div class="flex flex-wrap gap-1">
                <el-tag
                  v-for="point in problem.metadata.knowledgePoints"
                  :key="point"
                  size="small"
                  type="info"
                >
                  {{ point }}
                </el-tag>
              </div>
            </el-descriptions-item>
          </el-descriptions>
        </div>

        <!-- Reasoning -->
        <div class="bg-green-50 border border-green-200 rounded-lg p-6">
          <h3 class="text-lg font-semibold text-green-900 mb-4">推荐理由</h3>
          <div class="text-green-800 leading-relaxed">
            {{ problem.reasoning }}
          </div>
        </div>
      </div>

      <!-- Right Column: Comparison & Analysis -->
      <div class="space-y-6">
        <!-- Original Problem for Comparison -->
        <div class="bg-gray-50 border border-gray-200 rounded-lg p-6">
          <h3 class="text-lg font-semibold text-gray-900 mb-4">原题对比</h3>
          <div class="text-gray-700 text-sm leading-relaxed">
            {{ originalProblem.content.substring(0, 300) }}...
          </div>
        </div>

        <!-- Similarity Analysis -->
        <div class="bg-purple-50 border border-purple-200 rounded-lg p-6">
          <h3 class="text-lg font-semibold text-purple-900 mb-4">相似度分析</h3>
          
          <div class="space-y-4">
            <div v-for="aspect in similarityAspects" :key="aspect.name">
              <div class="flex justify-between items-center mb-2">
                <span class="text-sm font-medium text-gray-700">{{ aspect.name }}</span>
                <span class="text-sm text-gray-600">{{ (aspect.score * 100).toFixed(0) }}%</span>
              </div>
              <el-progress 
                :percentage="aspect.score * 100" 
                :stroke-width="6"
                :color="getSimilarityColor(aspect.score)"
                :show-text="false"
              />
            </div>
          </div>
        </div>

        <!-- Key Differences -->
        <div class="bg-orange-50 border border-orange-200 rounded-lg p-6">
          <h3 class="text-lg font-semibold text-orange-900 mb-4">关键差异</h3>
          
          <div class="space-y-3">
            <div v-for="diff in keyDifferences" :key="diff.aspect" class="flex">
              <div class="flex-shrink-0 w-2 h-2 bg-orange-500 rounded-full mt-2 mr-3"></div>
              <div>
                <div class="text-sm font-medium text-orange-800">{{ diff.aspect }}</div>
                <div class="text-sm text-orange-700">{{ diff.description }}</div>
              </div>
            </div>
          </div>
        </div>

        <!-- Difficulty Progression -->
        <div class="bg-indigo-50 border border-indigo-200 rounded-lg p-6">
          <h3 class="text-lg font-semibold text-indigo-900 mb-4">难度对比</h3>
          
          <div class="relative">
            <!-- Difficulty scale -->
            <div class="flex items-center justify-between mb-2">
              <span class="text-xs text-gray-500">简单</span>
              <span class="text-xs text-gray-500">困难</span>
            </div>
            
            <div class="relative h-6 bg-gray-200 rounded-full">
              <!-- Original problem position -->
              <div 
                class="absolute top-1/2 transform -translate-y-1/2 w-3 h-3 bg-blue-500 rounded-full border-2 border-white"
                :style="{ left: `${originalDifficultyPosition}%` }"
                title="原题难度"
              />
              
              <!-- Current problem position -->
              <div 
                class="absolute top-1/2 transform -translate-y-1/2 w-3 h-3 bg-red-500 rounded-full border-2 border-white"
                :style="{ left: `${currentDifficultyPosition}%` }"
                :title="`推荐题难度 (${getDifficultyText(problem.difficulty)})`"
              />
            </div>
            
            <div class="flex items-center justify-between mt-2 text-xs">
              <div class="flex items-center">
                <div class="w-2 h-2 bg-blue-500 rounded-full mr-1"></div>
                <span>原题</span>
              </div>
              <div class="flex items-center">
                <div class="w-2 h-2 bg-red-500 rounded-full mr-1"></div>
                <span>推荐题</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Action Footer -->
    <div class="mt-8 pt-6 border-t border-gray-200">
      <div class="flex items-center justify-between">
        <div class="flex items-center space-x-4">
          <h4 class="text-sm font-medium text-gray-700">对此推荐的评价：</h4>
          <el-rate 
            v-model="userRating"
            :max="5"
            @change="handleRatingChange"
            size="large"
          />
        </div>
        
        <div class="flex items-center space-x-3">
          <el-button @click="reportIssue" size="small">
            <el-icon><Warning /></el-icon>
            报告问题
          </el-button>
          
          <el-button @click="addToFavorites" type="primary" size="small">
            <el-icon><Star /></el-icon>
            收藏题目
          </el-button>
          
          <el-button @click="generateVariants" type="success" size="small">
            <el-icon><Magic /></el-icon>
            生成变式
          </el-button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { ElMessage } from 'element-plus';
import {
  TrendCharts, CopyDocument, Close, Warning, Star, Magic
} from '@element-plus/icons-vue';

import type * as MathTypes from '../types/math-recommendation';

type RecommendedProblem = MathTypes.RecommendedProblem;

interface Props {
  problem: RecommendedProblem;
  originalProblem: any;
}

const props = defineProps<Props>();
const emit = defineEmits<{
  close: [];
}>();

// State
const userRating = ref(0);

// Computed Properties
const similarityAspects = computed(() => {
  // Mock similarity analysis based on problem confidence
  const baseScore = props.problem.confidence;
  
  return [
    { name: '题目结构', score: baseScore * 0.9 },
    { name: '知识点匹配', score: baseScore * 0.95 },
    { name: '解题方法', score: baseScore * 0.85 },
    { name: '难度水平', score: baseScore * 0.88 },
    { name: '题目类型', score: baseScore * 0.92 }
  ];
});

const keyDifferences = computed(() => {
  // Mock key differences based on problem type and difficulty
  const differences = [];
  
  if (props.problem.type !== props.originalProblem.type) {
    differences.push({
      aspect: '题目类型',
      description: `从${getTypeText(props.originalProblem.type || 'single-choice')}变为${getTypeText(props.problem.type)}`
    });
  }
  
  if (props.problem.difficulty !== props.originalProblem.difficulty) {
    differences.push({
      aspect: '难度级别',
      description: `难度从${getDifficultyText(props.originalProblem.difficulty || 'basic')}调整为${getDifficultyText(props.problem.difficulty)}`
    });
  }
  
  differences.push({
    aspect: '表达方式',
    description: '采用了不同的问题表述和情境设置'
  });
  
  return differences;
});

const originalDifficultyPosition = computed(() => {
  const difficultyMap = { 'basic': 20, 'advanced': 50, 'challenging': 80 };
  return difficultyMap[props.originalProblem.difficulty || 'basic'];
});

const currentDifficultyPosition = computed(() => {
  const difficultyMap = { 'basic': 20, 'advanced': 50, 'challenging': 80 };
  return difficultyMap[props.problem.difficulty];
});

// Methods
const copyProblem = () => {
  const content = `${props.problem.title}\n\n${props.problem.content}`;
  navigator.clipboard.writeText(content).then(() => {
    ElMessage.success('题目内容已复制到剪贴板');
  }).catch(() => {
    ElMessage.error('复制失败');
  });
};

const handleRatingChange = (rating: number) => {
  ElMessage.success(`感谢您的评分: ${rating}星`);
  // Here you would typically send the rating to the backend
};

const reportIssue = () => {
  ElMessage.info('问题报告功能开发中...');
};

const addToFavorites = () => {
  ElMessage.success('已添加到收藏夹');
};

const generateVariants = () => {
  ElMessage.info('正在生成题目变式...');
};

// Utility Methods
const getDifficultyTagType = (difficulty: string) => {
  switch (difficulty) {
    case 'basic': return 'success';
    case 'advanced': return 'warning';
    case 'challenging': return 'danger';
    default: return '';
  }
};

const getDifficultyText = (difficulty: string) => {
  switch (difficulty) {
    case 'basic': return '基础';
    case 'advanced': return '进阶';
    case 'challenging': return '挑战';
    default: return difficulty;
  }
};

const getTypeTagType = (type: string) => {
  switch (type) {
    case 'single-choice': return 'primary';
    case 'multiple-choice': return 'success';
    case 'fill-blank': return 'info';
    case 'open-ended': return 'warning';
    case 'proof': return 'danger';
    default: return '';
  }
};

const getTypeText = (type: string) => {
  switch (type) {
    case 'single-choice': return '单选题';
    case 'multiple-choice': return '多选题';
    case 'fill-blank': return '填空题';
    case 'open-ended': return '解答题';
    case 'proof': return '证明题';
    default: return type;
  }
};

const getSimilarityColor = (score: number) => {
  if (score >= 0.8) return '#67c23a';
  if (score >= 0.6) return '#e6a23c';
  return '#f56c6c';
};
</script>

<style scoped>
.problem-detail-view {
  max-height: 80vh;
  overflow-y: auto;
}

.prose {
  color: inherit;
}

.prose h1, .prose h2, .prose h3, .prose h4 {
  color: inherit;
}

.el-descriptions {
  background: transparent;
}

.difficulty-scale {
  position: relative;
  height: 20px;
  background: linear-gradient(to right, #67c23a, #e6a23c, #f56c6c);
  border-radius: 10px;
}

.scale-marker {
  position: absolute;
  top: -2px;
  width: 6px;
  height: 24px;
  background: white;
  border: 2px solid #333;
  border-radius: 3px;
  transform: translateX(-50%);
}

.scrollbar-thin::-webkit-scrollbar {
  width: 6px;
}

.scrollbar-thin::-webkit-scrollbar-track {
  background: #f1f1f1;
  border-radius: 3px;
}

.scrollbar-thin::-webkit-scrollbar-thumb {
  background: #c1c1c1;
  border-radius: 3px;
}

.scrollbar-thin::-webkit-scrollbar-thumb:hover {
  background: #a8a8a8;
}
</style>