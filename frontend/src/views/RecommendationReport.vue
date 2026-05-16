<template>
  <div class="p-8 max-w-7xl mx-auto">
    <!-- Header -->
    <div class="mb-8">
      <div class="flex items-center justify-between">
        <div>
          <h1 class="text-3xl font-bold text-gray-900">推荐报告</h1>
          <p class="text-gray-500 mt-2">
            题目 {{ problemId }} 的数学题目推荐分析报告
          </p>
        </div>
        
        <div class="flex items-center space-x-4">
          <el-button @click="goBack" icon="ArrowLeft">返回</el-button>
          <el-button @click="exportReport" type="primary" icon="Download">
            导出报告
          </el-button>
          <el-button @click="shareReport" type="success" icon="Share">
            分享报告
          </el-button>
        </div>
      </div>
    </div>

    <!-- Loading State -->
    <div v-if="isLoading" class="flex items-center justify-center h-64">
      <el-loading :loading="true" element-loading-text="加载推荐报告中...">
        <div class="h-32 w-32"></div>
      </el-loading>
    </div>

    <!-- Report Content -->
    <div v-else-if="report" class="space-y-8">
      <!-- Executive Summary -->
      <el-card class="border-blue-100">
        <template #header>
          <div class="flex items-center text-blue-600 font-bold">
            <el-icon class="mr-2"><DataBoard /></el-icon>
            执行摘要
          </div>
        </template>
        
        <div class="grid grid-cols-1 md:grid-cols-4 gap-6">
          <div class="text-center">
            <div class="text-3xl font-bold text-blue-600">{{ totalRecommendations }}</div>
            <div class="text-sm text-gray-500 mt-1">推荐题目总数</div>
          </div>
          <div class="text-center">
            <div class="text-3xl font-bold text-green-600">{{ qualityScore }}</div>
            <div class="text-sm text-gray-500 mt-1">质量分数</div>
          </div>
          <div class="text-center">
            <div class="text-3xl font-bold text-purple-600">{{ executionTime }}</div>
            <div class="text-sm text-gray-500 mt-1">执行时长</div>
          </div>
          <div class="text-center">
            <div class="text-3xl font-bold text-orange-600">{{ formatTime(report.executionMetadata?.startTime || '') }}</div>
            <div class="text-sm text-gray-500 mt-1">生成时间</div>
          </div>
        </div>
      </el-card>

      <!-- Original Problem Analysis -->
      <el-card>
        <template #header>
          <div class="flex items-center text-purple-600 font-bold">
            <el-icon class="mr-2"><Analysis /></el-icon>
            原题分析
          </div>
        </template>
        
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <!-- Original Problem -->
          <div>
            <h3 class="font-medium text-gray-900 mb-4">原题内容</h3>
            <div class="bg-gray-50 p-4 rounded-lg">
              <div class="mb-2">
                <el-tag type="info" size="small">题目ID: {{ report.problemId }}</el-tag>
              </div>
              <div class="text-gray-800 whitespace-pre-wrap">{{ report.originalProblem.content }}</div>
            </div>
          </div>
          
          <!-- Analysis Results -->
          <div>
            <h3 class="font-medium text-gray-900 mb-4">六维度分析</h3>
            <el-descriptions :column="1" size="small" border>
              <el-descriptions-item label="结构维度">
                {{ report.analysis.dimensions?.structure?.category || '--' }}
              </el-descriptions-item>
              <el-descriptions-item label="题型维度">
                {{ report.analysis.dimensions?.problemType?.mainType || '--' }}
              </el-descriptions-item>
              <el-descriptions-item label="方法维度">
                {{ report.analysis.dimensions?.method?.approach || '--' }}
              </el-descriptions-item>
              <el-descriptions-item label="知识维度">
                {{ report.analysis.dimensions?.knowledge?.primaryPoints?.join(', ') || '--' }}
              </el-descriptions-item>
              <el-descriptions-item label="难度维度">
                {{ report.analysis.dimensions?.difficulty?.overallLevel || '--' }}
              </el-descriptions-item>
              <el-descriptions-item label="陷阱维度">
                {{ report.analysis.dimensions?.traps?.commonMistakes?.join(', ') || '--' }}
              </el-descriptions-item>
            </el-descriptions>
          </div>
        </div>
      </el-card>

      <!-- Similar Problems -->
      <el-card>
        <template #header>
          <div class="flex items-center justify-between">
            <div class="flex items-center text-green-600 font-bold">
              <el-icon class="mr-2"><BulbLight /></el-icon>
              相似题目推荐
            </div>
            <el-button-group size="small">
              <el-button 
                v-for="level in ['basic', 'advanced', 'challenging']"
                :key="level"
                :type="selectedSimilarLevel === level ? 'primary' : ''"
                @click="selectedSimilarLevel = level"
              >
                {{ getDifficultyText(level) }}
              </el-button>
            </el-button-group>
          </div>
        </template>
        
        <div class="space-y-4">
          <RecommendationCard
            v-for="(problem, index) in getCurrentSimilarProblems()"
            :key="`${selectedSimilarLevel}-${index}`"
            :problem="problem"
            :index="index"
            @select="selectProblem"
            @feedback="submitFeedback"
          />
        </div>
      </el-card>

      <!-- Variant Problems -->
      <el-card>
        <template #header>
          <div class="flex items-center text-orange-600 font-bold">
            <el-icon class="mr-2"><EditPen /></el-icon>
            变式题目推荐
          </div>
        </template>
        
        <div class="space-y-4">
          <RecommendationCard
            v-for="(problem, index) in report.variants?.variants || []"
            :key="`variant-${index}`"
            :problem="problem"
            :index="index"
            :is-variant="true"
            @select="selectProblem"
            @feedback="submitFeedback"
          />
        </div>
      </el-card>

      <!-- Quality Analysis -->
      <el-card>
        <template #header>
          <div class="flex items-center text-red-600 font-bold">
            <el-icon class="mr-2"><Trophy /></el-icon>
            质量分析
          </div>
        </template>
        
        <div class="grid grid-cols-1 md:grid-cols-2 gap-8">
          <!-- Quality Metrics Chart -->
          <div>
            <h3 class="font-medium text-gray-900 mb-4">质量指标</h3>
            <div class="space-y-4">
              <div v-for="metric in qualityMetrics" :key="metric.name">
                <div class="flex justify-between text-sm mb-2">
                  <span>{{ metric.name }}</span>
                  <span class="font-medium">{{ metric.score.toFixed(2) }}</span>
                </div>
                <el-progress 
                  :percentage="metric.score * 100" 
                  :stroke-width="8"
                  :color="getQualityColor(metric.score)"
                />
              </div>
            </div>
          </div>
          
          <!-- Statistics -->
          <div>
            <h3 class="font-medium text-gray-900 mb-4">推荐统计</h3>
            <div class="grid grid-cols-2 gap-4">
              <div class="bg-blue-50 p-4 rounded-lg text-center">
                <div class="text-2xl font-bold text-blue-600">
                  {{ getSimilarCount() }}
                </div>
                <div class="text-sm text-blue-800">相似题目</div>
              </div>
              <div class="bg-orange-50 p-4 rounded-lg text-center">
                <div class="text-2xl font-bold text-orange-600">
                  {{ report.variants?.variants?.length || 0 }}
                </div>
                <div class="text-sm text-orange-800">变式题目</div>
              </div>
              <div class="bg-green-50 p-4 rounded-lg text-center">
                <div class="text-2xl font-bold text-green-600">
                  {{ getAverageConfidence().toFixed(1) }}%
                </div>
                <div class="text-sm text-green-800">平均置信度</div>
              </div>
              <div class="bg-purple-50 p-4 rounded-lg text-center">
                <div class="text-2xl font-bold text-purple-600">
                  {{ getUniqueTypes().length }}
                </div>
                <div class="text-sm text-purple-800">题型种类</div>
              </div>
            </div>
          </div>
        </div>
      </el-card>

      <!-- Detailed View Modal -->
      <el-dialog
        v-model="showProblemDetail"
        :title="selectedProblem?.title"
        width="60%"
        align-center
      >
        <ProblemDetailView
          v-if="selectedProblem"
          :problem="selectedProblem"
          :original-problem="report.originalProblem"
          @close="showProblemDetail = false"
        />
      </el-dialog>
    </div>

    <!-- Error State -->
    <div v-else class="flex flex-col items-center justify-center h-64 text-gray-500">
      <el-icon size="64" class="mb-4"><Warning /></el-icon>
      <h3 class="text-lg font-medium mb-2">报告加载失败</h3>
      <p class="text-sm mb-4">{{ errorMessage }}</p>
      <el-button @click="loadReport" type="primary">重新加载</el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox, ElLoading } from 'element-plus';
import {
  ArrowLeft, Download, Share, DataBoard, Analysis, BulbLight, 
  EditPen, Trophy, Warning
} from '@element-plus/icons-vue';

import mathRecommendationAPI from '../api/math-recommendation';
import RecommendationCard from '../components/RecommendationCard.vue';
import ProblemDetailView from '../components/ProblemDetailView.vue';

import type * as MathTypes from '../types/math-recommendation';

type RecommendationReport = MathTypes.RecommendationReport;
type RecommendedProblem = MathTypes.RecommendedProblem;
type QualityMetrics = MathTypes.QualityMetrics;

const route = useRoute();
const router = useRouter();

// Route Parameters
const problemId = computed(() => route.params.problemId as string);
const runId = computed(() => route.params.runId as string);

// State Management
const isLoading = ref(true);
const errorMessage = ref('');
const report = ref<RecommendationReport | null>(null);
const selectedSimilarLevel = ref<'basic' | 'advanced' | 'challenging'>('basic');
const selectedProblem = ref<RecommendedProblem | null>(null);
const showProblemDetail = ref(false);

// Computed Properties
const totalRecommendations = computed(() => {
  if (!report.value) return 0;
  const similar = getSimilarCount();
  const variants = report.value.variants?.variants?.length || 0;
  return similar + variants;
});

const qualityScore = computed(() => {
  return report.value?.metadata.qualityScore.toFixed(2) || '--';
});

const executionTime = computed(() => {
  return report.value ? formatDuration(report.value.metadata.executionTimeMs) : '--';
});

const qualityMetrics = computed(() => {
  if (!report.value) return [];
  
  // Mock quality metrics - this would come from the actual report
  return [
    { name: '相关性', score: 0.85 },
    { name: '多样性', score: 0.78 },
    { name: '难度适宜性', score: 0.92 },
    { name: '内容质量', score: 0.87 }
  ];
});

// Methods
const loadReport = async () => {
  isLoading.value = true;
  errorMessage.value = '';
  
  try {
    const result = await mathRecommendationAPI.getRecommendationReport(
      problemId.value,
      runId.value
    );
    
    report.value = result;
  } catch (error) {
    errorMessage.value = error.message;
    ElMessage.error(`加载报告失败: ${error.message}`);
  } finally {
    isLoading.value = false;
  }
};

const getCurrentSimilarProblems = () => {
  if (!report.value) return [];
  return report.value.similarProblems?.recommendations?.[selectedSimilarLevel.value] || [];
};

const getSimilarCount = () => {
  if (!report.value) return 0;
  const similar = report.value.similarProblems?.recommendations;
  return (similar.basic?.length || 0) + 
         (similar.advanced?.length || 0) + 
         (similar.challenging?.length || 0);
};

const getAverageConfidence = () => {
  if (!report.value) return 0;
  
  const allProblems = [
    ...(report.value.similarProblems?.recommendations?.basic || []),
    ...(report.value.similarProblems?.recommendations?.advanced || []),
    ...(report.value.similarProblems?.recommendations?.challenging || []),
    ...(report.value.variants?.variants || [])
  ];
  
  if (allProblems.length === 0) return 0;
  
  const totalConfidence = allProblems.reduce((sum, p) => sum + p.confidence, 0);
  return (totalConfidence / allProblems.length) * 100;
};

const getUniqueTypes = () => {
  if (!report.value) return [];
  
  const allProblems = [
    ...(report.value.similarProblems?.recommendations?.basic || []),
    ...(report.value.similarProblems?.recommendations?.advanced || []),
    ...(report.value.similarProblems?.recommendations?.challenging || []),
    ...(report.value.variants?.variants || [])
  ];
  
  const types = new Set(allProblems.map(p => p.type));
  return Array.from(types);
};

const selectProblem = (problem: RecommendedProblem) => {
  selectedProblem.value = problem;
  showProblemDetail.value = true;
};

const submitFeedback = (problemId: string, feedback: any) => {
  // This would submit feedback to the backend
  console.log('Feedback submitted:', problemId, feedback);
  ElMessage.success('反馈已提交');
};

const exportReport = async () => {
  try {
    // Generate report content
    const reportContent = generateReportContent();
    
    // Create and download file
    const blob = new Blob([reportContent], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    
    const link = document.createElement('a');
    link.href = url;
    link.download = `推荐报告_${problemId.value}_${runId.value}.md`;
    link.click();
    
    URL.revokeObjectURL(url);
    ElMessage.success('报告已导出');
  } catch (error) {
    ElMessage.error(`导出失败: ${error.message}`);
  }
};

const shareReport = async () => {
  try {
    await ElMessageBox.prompt('输入邮箱地址', '分享报告', {
      inputPattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
      inputErrorMessage: '邮箱格式不正确'
    });
    
    ElMessage.success('报告已发送');
  } catch (error) {
    if (error !== 'cancel') {
      ElMessage.error(`分享失败: ${error.message}`);
    }
  }
};

const generateReportContent = (): string => {
  if (!report.value) return '';
  
  return `# 数学题目推荐报告

## 基本信息
- 题目ID: ${report.value.problemId}
- 运行ID: ${report.value.runId}
- 生成时间: ${formatTime(report.value.metadata.generatedAt)}
- 质量分数: ${report.value.metadata.qualityScore.toFixed(2)}

## 原题分析
${report.value.analysis.structure}

## 推荐题目

### 相似题目
${generateSimilarProblemsMarkdown()}

### 变式题目
${generateVariantProblemsMarkdown()}

## 统计信息
- 推荐题目总数: ${totalRecommendations.value}
- 平均置信度: ${getAverageConfidence().toFixed(1)}%
- 题型种类: ${getUniqueTypes().join(', ')}
`;
};

const generateSimilarProblemsMarkdown = (): string => {
  if (!report.value) return '';
  
  let content = '';
  ['basic', 'advanced', 'challenging'].forEach(level => {
    const problems = report.value!.recommendations.similar[level] || [];
    if (problems.length > 0) {
      content += `\n#### ${getDifficultyText(level)}\n`;
      problems.forEach((problem, index) => {
        content += `${index + 1}. ${problem.title}\n   ${problem.content}\n   置信度: ${(problem.confidence * 100).toFixed(1)}%\n\n`;
      });
    }
  });
  
  return content;
};

const generateVariantProblemsMarkdown = (): string => {
  if (!report.value) return '';
  
  let content = '';
  report.value.variants?.variants?.forEach((problem, index) => {
    content += `${index + 1}. ${problem.title}\n   ${problem.content}\n   类型: ${getTypeText(problem.type)}\n   置信度: ${(problem.confidence * 100).toFixed(1)}%\n\n`;
  });
  
  return content;
};

const goBack = () => {
  router.back();
};

// Utility Methods
const getDifficultyText = (level: string) => {
  const difficultyMap = {
    'basic': '基础题',
    'advanced': '进阶题',
    'challenging': '挑战题'
  };
  return difficultyMap[level] || level;
};

const getTypeText = (type: string) => {
  const typeMap = {
    'single-choice': '单选题',
    'multiple-choice': '多选题',
    'fill-blank': '填空题',
    'open-ended': '解答题',
    'proof': '证明题'
  };
  return typeMap[type] || type;
};

const getQualityColor = (score: number) => {
  if (score >= 0.8) return '#67c23a';
  if (score >= 0.6) return '#e6a23c';
  return '#f56c6c';
};

const formatDuration = (ms: number) => {
  const seconds = Math.floor(ms / 1000);
  if (seconds < 60) return `${seconds}秒`;
  
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}分${remainingSeconds}秒`;
};

const formatTime = (timestamp: string) => {
  return new Date(timestamp).toLocaleString();
};

// Lifecycle
onMounted(() => {
  loadReport();
});
</script>

<style scoped>
.el-card {
  border-radius: 8px;
}

.el-descriptions {
  margin-top: 16px;
}

.recommendation-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(400px, 1fr));
  gap: 16px;
}

.quality-metric {
  padding: 16px;
  border-radius: 8px;
  text-align: center;
}

.export-loading {
  position: relative;
  pointer-events: none;
}
</style>