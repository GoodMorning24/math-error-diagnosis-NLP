<template>
  <div class="p-8 max-w-7xl mx-auto">
    <!-- Header Section -->
    <div class="mb-8">
      <h1 class="text-3xl font-bold text-gray-900">数学题目推荐</h1>
      <p class="text-gray-500 mt-2">基于 LangGraph 工作流的智能题目分析与推荐系统</p>
    </div>

    <!-- Input Problem Section -->
    <el-card v-if="!currentWorkflow" class="mb-8">
      <template #header>
        <div class="flex items-center text-blue-600 font-bold">
          <el-icon class="mr-2"><Document /></el-icon>
          输入原题
        </div>
      </template>

      <el-form :model="problemForm" label-width="120px">
        <el-form-item label="题目ID" required>
          <el-input 
            v-model="problemForm.problemId" 
            placeholder="请输入题目唯一标识"
            style="width: 300px"
          />
        </el-form-item>
        
        <el-form-item label="题目内容" required>
          <el-input
            v-model="problemForm.content"
            type="textarea"
            :rows="6"
            placeholder="请输入完整的数学题目内容，包括题干、选项（如有）等"
            style="width: 100%"
          />
        </el-form-item>

        <el-form-item label="题目类型">
          <el-select v-model="problemForm.type" placeholder="选择题目类型" style="width: 200px">
            <el-option label="单选题" value="single-choice" />
            <el-option label="多选题" value="multiple-choice" />
            <el-option label="填空题" value="fill-blank" />
            <el-option label="解答题" value="open-ended" />
            <el-option label="证明题" value="proof" />
          </el-select>
        </el-form-item>

        <el-form-item label="难度等级">
          <el-select v-model="problemForm.difficulty" placeholder="选择难度" style="width: 200px">
            <el-option label="基础" value="basic" />
            <el-option label="进阶" value="advanced" />
            <el-option label="挑战" value="challenging" />
          </el-select>
        </el-form-item>

        <el-form-item label="知识点">
          <el-input 
            v-model="problemForm.knowledgePoints" 
            placeholder="用逗号分隔多个知识点，例如：二次函数,不等式,三角函数"
            style="width: 500px"
          />
        </el-form-item>

        <!-- Advanced Configuration -->
        <el-collapse v-model="activeAdvancedTab" class="mb-4">
          <el-collapse-item title="高级配置" name="advanced">
            <el-form-item label="并行执行">
              <el-switch v-model="configForm.enableParallelExecution" />
              <span class="text-sm text-gray-500 ml-2">启用并行执行以提高处理速度</span>
            </el-form-item>
            
            <el-form-item label="人工审核阈值">
              <el-slider 
                v-model="configForm.humanReviewThreshold" 
                :min="0" 
                :max="1" 
                :step="0.1"
                :format-tooltip="(val: number) => `${(val * 100).toFixed(0)}%`"
                style="width: 300px"
              />
              <span class="text-sm text-gray-500 ml-2">质量分数低于阈值时需要人工审核</span>
            </el-form-item>

            <el-form-item label="优先级">
              <el-radio-group v-model="configForm.priority">
                <el-radio-button label="high">高优先级</el-radio-button>
                <el-radio-button label="medium">中优先级</el-radio-button>
                <el-radio-button label="low">低优先级</el-radio-button>
              </el-radio-group>
            </el-form-item>

            <el-form-item label="调试模式">
              <el-switch v-model="configForm.debugMode" />
              <span class="text-sm text-gray-500 ml-2">启用详细日志记录</span>
            </el-form-item>
          </el-collapse-item>
        </el-collapse>

        <el-form-item>
          <el-button
            type="primary"
            @click="startRecommendation"
            :loading="isStarting"
            :disabled="!canStart"
            size="large"
          >
            <el-icon class="mr-2"><VideoPlay /></el-icon>
            开始推荐工作流
          </el-button>
          <el-button
            type="success"
            @click="startStreamingRecommendation"
            :loading="isStarting"
            :disabled="!canStart"
            size="large"
            style="margin-left: 12px"
          >
            <el-icon class="mr-2"><Connection /></el-icon>
            流式推题 (实时)
          </el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <!-- Workflow Monitor Section -->
    <div v-if="currentWorkflow" class="space-y-6">
      <!-- Progress Overview -->
      <el-card>
        <template #header>
          <div class="flex items-center justify-between">
            <div class="flex items-center text-green-600 font-bold">
              <el-icon class="mr-2"><Setting /></el-icon>
              工作流执行 - {{ currentWorkflow.problemId }}
            </div>
            <div class="flex items-center space-x-4">
              <el-tag :type="getStatusTagType(workflowStatus?.status)">
                {{ getStatusText(workflowStatus?.status) }}
              </el-tag>
              <el-button 
                size="small" 
                @click="refreshStatus"
                :loading="isRefreshing"
              >
                刷新状态
              </el-button>
            </div>
          </div>
        </template>

        <div class="mb-6">
          <div class="flex justify-between text-sm text-gray-500 mb-2">
            <span>整体进度</span>
            <span>{{ workflowProgress }}%</span>
          </div>
          <el-progress
            :percentage="workflowProgress"
            :status="workflowStatus?.status === 'error' ? 'exception' : undefined"
            :stroke-width="8"
          />
        </div>

        <!-- Workflow Steps -->
        <div class="grid grid-cols-1 md:grid-cols-5 gap-4">
          <div 
            v-for="step in workflowSteps" 
            :key="step.id"
            class="flex flex-col items-center p-4 border rounded-lg"
            :class="getStepCardClass(step)"
          >
            <el-icon :size="32" class="mb-2" :class="getStepIconClass(step)">
              <component :is="getStepIcon(step.id)" />
            </el-icon>
            <h4 class="font-medium text-center mb-1">{{ step.name }}</h4>
            <el-tag size="small" :type="getStepTagType(step.status)">
              {{ getStepStatusText(step.status) }}
            </el-tag>
            <div v-if="step.duration" class="text-xs text-gray-500 mt-1">
              {{ formatDuration(step.duration) }}
            </div>
          </div>
        </div>
      </el-card>

      <!-- Real-time LLM Feedback Panel -->
      <el-card v-if="showLLMFeedback && isStreamingMode" class="llm-feedback-card">
        <template #header>
          <div class="flex items-center justify-between">
            <div class="flex items-center text-blue-600 font-bold">
              <el-icon class="mr-2"><ChatDotRound /></el-icon>
              AI 实时分析反馈
            </div>
            <el-tag v-if="currentLLMStep" :type="getLLMStepType()">
              {{ currentLLMStep }}
            </el-tag>
          </div>
        </template>

        <!-- Streaming Content Display -->
        <div class="bg-white rounded-lg p-4 min-h-32 border border-gray-200 llm-content-display">
          <div v-if="currentLLMContent" class="prose prose-sm max-w-none" v-html="renderLLMContent(currentLLMContent)"></div>
          <div v-else class="text-gray-400 text-center py-8">
            <el-icon class="animate-pulse"><Loading /></el-icon>
            <span class="ml-2">等待 AI 分析...</span>
          </div>
        </div>

        <!-- Progress indicator for current LLM call -->
        <div v-if="llmStreamingProgress > 0" class="mt-3">
          <el-progress
            :percentage="llmStreamingProgress"
            :indeterminate="llmStreamingProgress === 0"
            :stroke-width="6"
          />
        </div>
      </el-card>

      <!-- Current Step Details -->
      <el-card v-if="workflowStatus?.currentStep">
        <template #header>
          <div class="flex items-center text-blue-600 font-bold">
            <el-icon class="mr-2"><Clock /></el-icon>
            当前执行步骤
          </div>
        </template>
        
        <div class="bg-blue-50 p-4 rounded-lg">
          <h3 class="font-bold text-blue-800 mb-2">
            {{ getCurrentStepName(workflowStatus.currentStep) }}
          </h3>
          <p class="text-blue-600">
            {{ getCurrentStepDescription(workflowStatus.currentStep) }}
          </p>
          <div class="mt-4">
            <el-progress
              :percentage="getCurrentStepProgress(workflowStatus.currentStep)"
              :show-text="false"
              :stroke-width="6"
            />
          </div>
        </div>
      </el-card>

      <!-- Human Review Section -->
      <el-card v-if="needsHumanReview">
        <template #header>
          <div class="flex items-center text-orange-600 font-bold">
            <el-icon class="mr-2"><User /></el-icon>
            人工审核
          </div>
        </template>
        
        <el-alert
          title="质量检查"
          type="warning"
          description="当前推荐结果质量分数较低，需要人工审核确认"
          show-icon
          class="mb-4"
        />

        <div class="space-y-4">
          <div>
            <h4 class="font-medium mb-2">质量分数: {{ currentWorkflow.qualityScore?.toFixed(2) }}</h4>
            <el-progress 
              :percentage="(currentWorkflow.qualityScore || 0) * 100"
              :stroke-width="6"
              :color="getQualityColor(currentWorkflow.qualityScore || 0)"
            />
          </div>

          <el-form :model="reviewForm" label-width="100px">
            <el-form-item label="审核结果">
              <el-radio-group v-model="reviewForm.approved">
                <el-radio :label="true">批准</el-radio>
                <el-radio :label="false">拒绝</el-radio>
              </el-radio-group>
            </el-form-item>
            
            <el-form-item label="反馈意见">
              <el-input
                v-model="reviewForm.feedback"
                type="textarea"
                :rows="3"
                placeholder="请输入审核意见和建议..."
              />
            </el-form-item>

            <el-form-item>
              <el-button 
                type="primary" 
                @click="submitReview"
                :loading="isSubmittingReview"
              >
                提交审核
              </el-button>
            </el-form-item>
          </el-form>
        </div>
      </el-card>

      <!-- Stream Logs (Real-time) -->
      <el-card v-if="streamLogs.length > 0">
        <template #header>
          <div class="flex items-center justify-between">
            <div class="flex items-center text-blue-600 font-bold">
              <el-icon class="mr-2"><Connection /></el-icon>
              实时日志 (流式输出)
            </div>
            <div class="flex items-center space-x-2">
              <el-tag v-if="streamEventSource" type="success" size="small">
                连接活跃
              </el-tag>
              <el-tag v-else type="info" size="small">
                已断开
              </el-tag>
              <el-button size="small" @click="streamLogs = []" type="text">
                清空日志
              </el-button>
            </div>
          </div>
        </template>

        <div class="bg-gray-900 text-green-400 p-4 rounded-lg font-mono text-xs max-h-64 overflow-y-auto stream-logs-container">
          <div
            v-for="(log, index) in streamLogs"
            :key="index"
            class="mb-1"
            :class="getLogClass(log.type)"
          >
            <span class="text-gray-500">[{{ log.timestamp }}]</span>
            <span class="ml-2 font-bold">{{ log.type.toUpperCase() }}</span>
            <span class="ml-2">{{ log.message }}</span>
          </div>
        </div>
      </el-card>

      <!-- Workflow Visualization -->
      <el-card v-if="visualizationData">
        <template #header>
          <div class="flex items-center text-purple-600 font-bold">
            <el-icon class="mr-2"><Share /></el-icon>
            工作流可视化
          </div>
        </template>
        
        <WorkflowGraph
          v-if="isStreamingMode"
          :nodes="streamingVisualizationData.nodes"
          :edges="streamingVisualizationData.edges"
          :current-step="streamingVisualizationData.currentStep"
          :completed-steps="streamingVisualizationData.completedSteps"
          :error-steps="streamingVisualizationData.errorSteps"
        />
        <WorkflowGraph
          v-else
          :nodes="visualizationData?.nodes"
          :edges="visualizationData?.edges"
          :current-step="visualizationData?.currentStep"
          :completed-steps="visualizationData?.completedSteps"
          :error-steps="visualizationData?.errorSteps"
        />
      </el-card>

      <!-- Action Buttons -->
      <div class="flex justify-center space-x-4">
        <el-button @click="viewReport" v-if="isCompleted" type="success" size="large">
          <el-icon class="mr-2"><Document /></el-icon>
          查看推荐报告
        </el-button>
        
        <el-button @click="cancelWorkflow" v-if="!isCompleted" type="danger" size="large">
          <el-icon class="mr-2"><Close /></el-icon>
          取消工作流
        </el-button>
        
        <el-button @click="startNewWorkflow" type="primary" size="large">
          <el-icon class="mr-2"><Plus /></el-icon>
          新建推荐
        </el-button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted, onUnmounted } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  Document, VideoPlay, Setting, Clock, User, Share, Close, Plus,
  DataAnalysis, Filter as FilterIcon, MagicStick, EditPen, Check, Connection,
  ChatDotRound, Loading
} from '@element-plus/icons-vue';

import mathRecommendationAPI from '../api/math-recommendation';
import WorkflowGraph from '../components/WorkflowGraph.vue';
import type * as MathTypes from '../types/math-recommendation';

type MathRecommendationState = MathTypes.MathRecommendationState;
type GenerateRecommendationsRequest = MathTypes.GenerateRecommendationsRequest;
type WorkflowStatusResponse = MathTypes.WorkflowStatusResponse;
type WorkflowVisualizationData = MathTypes.WorkflowVisualizationData;
type WorkflowStepStatus = MathTypes.WorkflowStepStatus;
type SubmitHumanReviewRequest = MathTypes.SubmitHumanReviewRequest;

const router = useRouter();

// Form Data
const problemForm = reactive({
  problemId: '',
  content: '',
  type: '',
  difficulty: '',
  knowledgePoints: ''
});

const configForm = reactive({
  enableParallelExecution: true,
  humanReviewThreshold: 0.7,
  priority: 'medium' as 'high' | 'medium' | 'low',
  debugMode: false
});

const reviewForm = reactive({
  approved: true,
  feedback: ''
});

// State Management
const activeAdvancedTab = ref<string>('');
const isStarting = ref(false);
const isRefreshing = ref(false);
const isSubmittingReview = ref(false);
const currentWorkflow = ref<MathRecommendationState | null>(null);
const workflowStatus = ref<WorkflowStatusResponse | null>(null);
const visualizationData = ref<WorkflowVisualizationData | null>(null);
const statusCheckInterval = ref<number | null>(null);

// Streaming state
const streamEventSource = ref<EventSource | null>(null);
const streamLogs = ref<Array<{
  timestamp: string;
  type: string;
  message: string;
}>>([]);

// Streaming step statuses (overrides workflowSteps when active)
const streamingStepStatuses = ref<Map<string, { status: 'pending' | 'running' | 'completed' | 'error'; progress: number }>>(new Map());
const isStreamingMode = ref(false);

// LLM real-time feedback state
const showLLMFeedback = ref(true);
const currentLLMContent = ref('');
const currentLLMStep = ref('');
const llmStreamingProgress = ref(0);

// Create visualization data from streaming state
const streamingVisualizationData = computed<WorkflowVisualizationData>(() => {
  const nodes: MathTypes.WorkflowNode[] = [
    { id: 'analyze', label: '题目分析', type: 'analysis', status: 'pending', progress: 0 },
    { id: 'filter', label: '约束过滤', type: 'filter', status: 'pending', progress: 0 },
    { id: 'similar', label: '相似题目', type: 'generate', status: 'pending', progress: 0 },
    { id: 'variant', label: '变式题目', type: 'generate', status: 'pending', progress: 0 },
    { id: 'format', label: '报告格式化', type: 'format', status: 'pending', progress: 0 },
  ];

  nodes.forEach(node => {
    const streamingStatus = streamingStepStatuses.value.get(node.id);
    if (streamingStatus) {
      node.status = streamingStatus.status;
      node.progress = streamingStatus.progress;
    }
  });

  const currentStep = Array.from(streamingStepStatuses.value.entries()).find(([_, s]) => s.status === 'running')?.[0];
  const completedSteps = Array.from(streamingStepStatuses.value.entries())
    .filter(([_, s]) => s.status === 'completed')
    .map(([id]) => id);
  const errorSteps = Array.from(streamingStepStatuses.value.entries())
    .filter(([_, s]) => s.status === 'error')
    .map(([id]) => id);

  return {
    nodes,
    edges: [
      { from: 'analyze', to: 'filter' },
      { from: 'filter', to: 'similar' },
      { from: 'filter', to: 'variant' },
      { from: 'similar', to: 'format' },
      { from: 'variant', to: 'format' },
    ],
    currentStep,
    completedSteps,
    errorSteps,
  };
});

// Computed Properties
const canStart = computed(() => {
  return problemForm.problemId.trim() && problemForm.content.trim();
});

const needsHumanReview = computed(() => {
  return workflowStatus.value?.status === 'waiting_review';
});

const isCompleted = computed(() => {
  if (isStreamingMode.value) {
    // In streaming mode, check if all steps are completed
    const requiredSteps = ['analyze', 'filter', 'similar', 'variant', 'format'];
    return requiredSteps.every(stepId => {
      const status = streamingStepStatuses.value.get(stepId);
      return status?.status === 'completed';
    });
  }
  return workflowStatus.value?.status === 'completed';
});

const workflowProgress = computed(() => {
  if (isStreamingMode.value && streamingStepStatuses.value.size > 0) {
    const requiredSteps = ['analyze', 'filter', 'similar', 'variant', 'format'];
    let totalProgress = 0;
    requiredSteps.forEach(stepId => {
      totalProgress += streamingStepStatuses.value.get(stepId)?.progress || 0;
    });
    return Math.round(totalProgress / requiredSteps.length);
  }
  return workflowStatus.value?.progress || 0;
});

const workflowSteps = computed<WorkflowStepStatus[]>(() => {
  const steps: WorkflowStepStatus[] = [
    { id: 'analyze', name: '深度分析', status: 'pending', progress: 0 },
    { id: 'filter', name: '筛选约束', status: 'pending', progress: 0 },
    { id: 'similar', name: '相似题目', status: 'pending', progress: 0 },
    { id: 'variant', name: '变式题目', status: 'pending', progress: 0 },
    { id: 'format', name: '生成报告', status: 'pending', progress: 0 }
  ];

  // When streaming mode is active, use streaming step statuses
  if (isStreamingMode.value && streamingStepStatuses.value.size > 0) {
    steps.forEach(step => {
      const streamingStatus = streamingStepStatuses.value.get(step.id);
      if (streamingStatus) {
        step.status = streamingStatus.status;
        step.progress = streamingStatus.progress;
      }
    });
    return steps;
  }

  // Otherwise use the standard workflow state
  if (!currentWorkflow.value) return steps;

  const completed = currentWorkflow.value.completedSteps || [];
  const current = workflowStatus.value?.currentStep;
  const errors = currentWorkflow.value.errorHistory || [];

  steps.forEach(step => {
    if (completed.includes(step.id)) {
      step.status = 'completed';
      step.progress = 100;
    } else if (current === step.id) {
      step.status = 'running';
      // Progress will be updated by step_progress events from streaming
    } else if (errors.some(e => e.step === step.id)) {
      step.status = 'error';
    }

    // Add duration if available
    const metrics = currentWorkflow.value?.executionMetrics;
    if (metrics?.stepDurations?.[step.id]) {
      step.duration = metrics.stepDurations[step.id];
    }
  });

  return steps;
});

// Methods
const startRecommendation = async () => {
  if (!canStart.value) return;

  isStarting.value = true;
  try {
    const request: GenerateRecommendationsRequest = {
      problemId: problemForm.problemId,
      originalProblem: {
        content: problemForm.content,
        type: problemForm.type,
        difficulty: problemForm.difficulty,
        knowledgePoints: problemForm.knowledgePoints.split(',').map(k => k.trim()).filter(Boolean)
      },
      config: {
        enableParallelExecution: configForm.enableParallelExecution,
        humanReviewThreshold: configForm.humanReviewThreshold,
        debugMode: configForm.debugMode,
        maxRetries: 3,
        timeoutMs: 300000 // 5 minutes
      },
      priority: configForm.priority
    };

    const result = await mathRecommendationAPI.generateRecommendations(request);
    currentWorkflow.value = result;
    
    ElMessage.success('推荐工作流已启动');
    startStatusPolling();
    
  } catch (error) {
    const err = error as Error;
    ElMessage.error(`启动失败: ${err.message}`);
  } finally {
    isStarting.value = false;
  }
};

// Start recommendation with streaming
const startStreamingRecommendation = async () => {
  if (!canStart.value) return;

  isStarting.value = true;
  streamLogs.value = [];
  streamingStepStatuses.value.clear();
  isStreamingMode.value = true;
  try {
    const request: GenerateRecommendationsRequest = {
      problemId: problemForm.problemId,
      originalProblem: {
        content: problemForm.content,
        type: problemForm.type,
        difficulty: problemForm.difficulty,
        knowledgePoints: problemForm.knowledgePoints.split(',').map(k => k.trim()).filter(Boolean)
      },
      config: {
        enableParallelExecution: configForm.enableParallelExecution,
        humanReviewThreshold: configForm.humanReviewThreshold,
        debugMode: configForm.debugMode,
        maxRetries: 3,
        timeoutMs: 300000 // 5 minutes
      },
      priority: configForm.priority
    };

    // Start the streaming workflow
    const streamInfo = await mathRecommendationAPI.generateRecommendationsWithStream(request);

    ElMessage.success('推荐工作流已启动 (流式模式)');

    // Create a mock current workflow state for display
    currentWorkflow.value = {
      problemId: streamInfo.problemId,
      runId: streamInfo.runId,
      originalProblem: null as any,
      completedSteps: [],
      errorHistory: [],
      executionMetrics: {
        startTime: new Date().toISOString(),
        stepStartTimes: {},
        stepDurations: {},
        parallelExecutionsUsed: [],
      },
      routingDecisions: [],
    } as MathRecommendationState;

    // Start listening to stream events
    startStreamListening(streamInfo.problemId, streamInfo.runId);

  } catch (error) {
    const err = error as Error;
    ElMessage.error(`启动失败: ${err.message}`);
  } finally {
    isStarting.value = false;
  }
};

// Listen to stream events
const startStreamListening = (problemId: string, runId: string) => {
  // Close existing connection
  if (streamEventSource.value) {
    streamEventSource.value.close();
  }

  // Create EventSource for SSE streaming
  streamEventSource.value = mathRecommendationAPI.createWorkflowStream(problemId, runId);

  streamEventSource.value.onopen = () => {
    addStreamLog('info', '流式连接已建立');
  };

  streamEventSource.value.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      handleStreamEvent(data);
    } catch (error) {
      console.error('Failed to parse stream event:', error);
    }
  };

  streamEventSource.value.onerror = (error) => {
    console.error('Stream error:', error);
    addStreamLog('error', '流式连接错误');
    // Auto-retry after 3 seconds
    setTimeout(() => {
      if (currentWorkflow.value) {
        startStreamListening(currentWorkflow.value.problemId, currentWorkflow.value.runId);
      }
    }, 3000);
  };
};

// Handle stream events
const handleStreamEvent = (event: any) => {
  const { type, payload } = event;

  switch (type) {
    case 'workflow_started':
      addStreamLog('success', '工作流已开始');
      break;

    case 'step_started':
      addStreamLog('info', `步骤开始: ${payload.stepName}`);
      updateStepStatus(payload.stepId, 'running');
      break;

    case 'step_progress':
      addStreamLog('info', `${payload.stepName}: ${payload.progress.toFixed(0)}% - ${payload.message || ''}`);
      updateStepProgress(payload.stepId, payload.progress);
      break;

    case 'step_completed':
      addStreamLog('success', `步骤完成: ${payload.stepName}`);
      updateStepStatus(payload.stepId, 'completed');
      updateStepProgress(payload.stepId, 100);

      // Clear LLM feedback panel for next step
      if (payload.stepId !== currentLLMStep.value) {
        currentLLMContent.value = '';
        llmStreamingProgress.value = 0;
      }

      if (currentWorkflow.value) {
        currentWorkflow.value.completedSteps.push(payload.stepId);
      }
      break;

    case 'step_error':
      addStreamLog('error', `步骤错误: ${payload.stepId} - ${payload.error}`);
      updateStepStatus(payload.stepId, 'error');
      break;

    case 'workflow_completed':
      addStreamLog('success', '工作流执行完成!');
      if (currentWorkflow.value && payload.state) {
        currentWorkflow.value = { ...currentWorkflow.value, ...payload.state };
      }
      // Close the stream
      if (streamEventSource.value) {
        streamEventSource.value.close();
        streamEventSource.value = null;
      }
      break;

    case 'workflow_error':
      addStreamLog('error', `工作流错误: ${payload.error}`);
      if (streamEventSource.value) {
        streamEventSource.value.close();
        streamEventSource.value = null;
      }
      break;

    case 'analysis_update':
      // Accumulate LLM content for real-time display
      const { stepId, content } = payload;

      currentLLMStep.value = getStepName(stepId);
      currentLLMContent.value += content;
      llmStreamingProgress.value = Math.min(llmStreamingProgress.value + 10, 90);

      addStreamLog('info', `分析更新: ${content.substring(0, 30)}...`);
      break;

    case 'generation_update':
      const genPayload = payload;
      currentLLMStep.value = `${getStepName(genPayload.stepId)} - ${genPayload.type}`;
      currentLLMContent.value += genPayload.content;
      llmStreamingProgress.value = Math.min(llmStreamingProgress.value + 10, 90);

      addStreamLog('info', `生成更新: ${genPayload.type} - ${genPayload.content.substring(0, 30)}...`);
      break;

    default:
      addStreamLog('info', `未知事件类型: ${type}`);
  }
};

// Normalize step ID from backend format to frontend format
const normalizeStepId = (stepId: string): string => {
  const stepMapping: Record<string, string> = {
    'analyze-problem': 'analyze',
    'filter-constraints': 'filter',
    'generate-similar': 'similar',
    'generate-variants': 'variant',
    'format-report': 'format',
    'quality-assessment': 'quality',
  };
  return stepMapping[stepId] || stepId;
};

// Update step status in workflow steps
const updateStepStatus = (stepId: string, status: 'pending' | 'running' | 'completed' | 'error') => {
  const normalizedId = normalizeStepId(stepId);
  streamingStepStatuses.value.set(normalizedId, {
    status,
    progress: status === 'completed' ? 100 : (status === 'pending' ? 0 : streamingStepStatuses.value.get(normalizedId)?.progress || 0)
  });

  // Also update completedSteps in currentWorkflow for consistency
  if (currentWorkflow.value && status === 'completed') {
    if (!currentWorkflow.value.completedSteps.includes(stepId)) {
      currentWorkflow.value.completedSteps.push(stepId);
    }
  }
};

// Update step progress
const updateStepProgress = (stepId: string, progress: number) => {
  const normalizedId = normalizeStepId(stepId);
  const current = streamingStepStatuses.value.get(normalizedId);
  streamingStepStatuses.value.set(normalizedId, {
    status: current?.status || 'running',
    progress
  });
};

// Add log to stream logs
const addStreamLog = (type: string, message: string) => {
  const log = {
    timestamp: new Date().toLocaleTimeString(),
    type,
    message
  };
  streamLogs.value.push(log);

  // Keep only last 100 logs
  if (streamLogs.value.length > 100) {
    streamLogs.value = streamLogs.value.slice(-100);
  }

  console.log(`[${log.timestamp}] [${type.toUpperCase()}] ${message}`);
};

const startStatusPolling = () => {
  if (statusCheckInterval.value) {
    clearInterval(statusCheckInterval.value);
  }

  statusCheckInterval.value = setInterval(async () => {
    if (currentWorkflow.value) {
      await refreshStatus();
    }
  }, 2000) as unknown as number;
};

const refreshStatus = async () => {
  if (!currentWorkflow.value) return;

  isRefreshing.value = true;
  try {
    const [status, visualization] = await Promise.all([
      mathRecommendationAPI.getWorkflowStatus(
        currentWorkflow.value.problemId,
        currentWorkflow.value.runId
      ),
      mathRecommendationAPI.getWorkflowVisualization(
        currentWorkflow.value.problemId,
        currentWorkflow.value.runId
      )
    ]);

    workflowStatus.value = status;
    visualizationData.value = visualization;
    currentWorkflow.value = status.state;

    // Stop polling if workflow is completed or errored
    if (status.status === 'completed' || status.status === 'error') {
      if (statusCheckInterval.value) {
        clearInterval(statusCheckInterval.value);
        statusCheckInterval.value = null;
      }
    }

  } catch (error) {
    console.error('Failed to refresh status:', error);
  } finally {
    isRefreshing.value = false;
  }
};

const submitReview = async () => {
  if (!currentWorkflow.value) return;

  isSubmittingReview.value = true;
  try {
    const review: SubmitHumanReviewRequest = {
      approved: reviewForm.approved,
      feedback: reviewForm.feedback
    };

    const result = await mathRecommendationAPI.submitHumanReview(
      currentWorkflow.value.problemId,
      currentWorkflow.value.runId,
      review
    );

    currentWorkflow.value = result;
    ElMessage.success('审核已提交');
    
    // Resume status polling
    startStatusPolling();
    
  } catch (error) {
    const err = error as Error;
    ElMessage.error(`提交审核失败: ${err.message}`);
  } finally {
    isSubmittingReview.value = false;
  }
};

const viewReport = () => {
  if (!currentWorkflow.value) return;
  
  router.push({
    name: 'RecommendationReport',
    params: {
      problemId: currentWorkflow.value.problemId,
      runId: currentWorkflow.value.runId
    }
  });
};

const cancelWorkflow = async () => {
  if (!currentWorkflow.value) return;

  try {
    await ElMessageBox.confirm('确定要取消当前工作流吗？', '确认取消', {
      type: 'warning'
    });

    await mathRecommendationAPI.cancelWorkflow(
      currentWorkflow.value.problemId,
      currentWorkflow.value.runId
    );

    ElMessage.success('工作流已取消');
    resetWorkflow();
    
  } catch (error) {
    const err = error as Error | string;
    if (err !== 'cancel') {
      const message = typeof err === 'string' ? err : err.message;
      ElMessage.error(`取消失败: ${message}`);
    }
  }
};

const startNewWorkflow = () => {
  resetWorkflow();
};

const resetWorkflow = () => {
  currentWorkflow.value = null;
  workflowStatus.value = null;
  visualizationData.value = null;

  if (statusCheckInterval.value) {
    clearInterval(statusCheckInterval.value);
    statusCheckInterval.value = null;
  }

  // Close stream connection
  if (streamEventSource.value) {
    streamEventSource.value.close();
    streamEventSource.value = null;
  }

  // Clear streaming states
  streamingStepStatuses.value.clear();
  isStreamingMode.value = false;

  // Reset forms
  (Object.keys(problemForm) as Array<keyof typeof problemForm>).forEach(key => {
    problemForm[key] = '' as never;
  });
  reviewForm.approved = true;
  reviewForm.feedback = '';

  // Clear stream logs
  streamLogs.value = [];
};

// Utility Methods
const getStatusTagType = (status?: string) => {
  switch (status) {
    case 'running': return 'warning';
    case 'completed': return 'success';
    case 'error': return 'danger';
    case 'waiting_review': return 'info';
    default: return '';
  }
};

const getStatusText = (status?: string) => {
  switch (status) {
    case 'running': return '运行中';
    case 'completed': return '已完成';
    case 'error': return '错误';
    case 'waiting_review': return '待审核';
    default: return '未知';
  }
};

const getStepCardClass = (step: WorkflowStepStatus) => {
  switch (step.status) {
    case 'running': return 'border-blue-300 bg-blue-50';
    case 'completed': return 'border-green-300 bg-green-50';
    case 'error': return 'border-red-300 bg-red-50';
    default: return 'border-gray-200';
  }
};

const getStepIconClass = (step: WorkflowStepStatus) => {
  switch (step.status) {
    case 'running': return 'text-blue-500';
    case 'completed': return 'text-green-500';
    case 'error': return 'text-red-500';
    default: return 'text-gray-400';
  }
};

const getStepIcon = (stepId: string) => {
  switch (stepId) {
    case 'analyze': return DataAnalysis;
    case 'filter': return FilterIcon;
    case 'similar': return MagicStick;
    case 'variant': return EditPen;
    case 'format': return Check;
    default: return Document;
  }
};

const getStepTagType = (status: string) => {
  switch (status) {
    case 'running': return 'warning';
    case 'completed': return 'success';
    case 'error': return 'danger';
    default: return 'info';
  }
};

const getStepStatusText = (status: string) => {
  switch (status) {
    case 'pending': return '待开始';
    case 'running': return '进行中';
    case 'completed': return '已完成';
    case 'error': return '错误';
    default: return '未知';
  }
};

const getCurrentStepName = (stepId: string) => {
  const stepNames: Record<string, string> = {
    'analyze': '题目深度分析',
    'filter': '七维评价筛选',
    'similar': '生成相似题目',
    'variant': '生成变式题目',
    'format': '格式化推荐报告'
  };
  return stepNames[stepId] || stepId;
};

const getStepName = (stepId: string): string => {
  const stepNames: Record<string, string> = {
    'analyze-problem': '题目分析',
    'filter-constraints': '约束过滤',
    'find-similar': '相似题查找',
    'generate-similar': '相似题目生成',
    'generate-variants': '变式生成',
    'format-report': '报告格式化',
    'quality-assessment': '质量评估',
    'analyze': '题目分析',
    'filter': '约束过滤',
    'similar': '相似题查找',
    'variant': '变式生成',
    'format': '报告格式化',
  };
  return stepNames[stepId] || stepId;
};

const renderLLMContent = (content: string) => {
  // Convert LaTeX math notation to rendered HTML
  // Simple markdown-ish parsing for structure
  return content
    .replace(/\$\$([^$]+)\$\$/g, '<div class="math-block">$$$1$$</div>')
    .replace(/\$([^$]+)\$/g, '<span class="math-inline">$1</span>')
    .replace(/\n/g, '<br>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>');
};

const getLLMStepType = () => {
  // Determine tag type based on current step
  return 'primary';
};

const getCurrentStepDescription = (stepId: string) => {
  const descriptions = {
    'analyze': '从结构、题型、方法、知识、难度、陷阱六个维度分析题目',
    'filter': '基于分析结果生成推荐题目时的筛选约束条件',
    'similar': '推荐基础题、进阶题、挑战题三个难度级别的相似题目',
    'variant': '生成单选题、填空题、多选题、开放题等不同题型的变式',
    'format': '聚合所有步骤的输出，生成最终的推荐报告'
  };
  return descriptions[stepId] || '执行中...';
};


const getQualityColor = (score: number) => {
  if (score >= 0.8) return '#67c23a';
  if (score >= 0.6) return '#e6a23c';
  return '#f56c6c';
};

const getCurrentStepProgress = (stepId: string) => {
  // Return real-time progress from streaming, or 0 if not available
  if (isStreamingMode.value && stepId) {
    return streamingStepStatuses.value.get(stepId)?.progress || 0;
  }
  return 0;
};

const formatDuration = (ms: number) => {
  const seconds = Math.floor(ms / 1000);
  if (seconds < 60) return `${seconds}秒`;

  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}分${remainingSeconds}秒`;
};

const getLogClass = (type: string) => {
  switch (type) {
    case 'error': return 'text-red-400';
    case 'success': return 'text-green-400';
    case 'warning': return 'text-yellow-400';
    case 'info': return 'text-blue-400';
    default: return 'text-green-400';
  }
};

// Lifecycle
onMounted(() => {
  // Check for route params to resume workflow
  const problemId = router.currentRoute.value.params.problemId as string;
  if (problemId) {
    problemForm.problemId = problemId;
  }
});

onUnmounted(() => {
  if (statusCheckInterval.value) {
    clearInterval(statusCheckInterval.value);
  }

  // Close stream connection
  if (streamEventSource.value) {
    streamEventSource.value.close();
    streamEventSource.value = null;
  }
});
</script>

<style scoped>
.el-form-item {
  margin-bottom: 20px;
}

.el-card {
  border-radius: 8px;
}

.workflow-step-card {
  transition: all 0.3s ease;
}

.workflow-step-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

.stream-logs-container {
  font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', 'Courier New', monospace;
  line-height: 1.6;
}

.stream-logs-container::-webkit-scrollbar {
  width: 8px;
}

.stream-logs-container::-webkit-scrollbar-track {
  background: #1f2937;
  border-radius: 4px;
}

.stream-logs-container::-webkit-scrollbar-thumb {
  background: #4b5563;
  border-radius: 4px;
}

.stream-logs-container::-webkit-scrollbar-thumb:hover {
  background: #6b7280;
}

/* LLM Feedback Panel Styles */
.llm-feedback-card {
  border: 1px solid #3b82f6;
  box-shadow: 0 4px 12px rgba(59, 130, 246, 0.1);
}

.llm-content-display {
  max-height: 400px;
  overflow-y: auto;
  font-size: 14px;
  line-height: 1.6;
}

.llm-content-display::-webkit-scrollbar {
  width: 8px;
}

.llm-content-display::-webkit-scrollbar-track {
  background: #f3f4f6;
  border-radius: 4px;
}

.llm-content-display::-webkit-scrollbar-thumb {
  background: #d1d5db;
  border-radius: 4px;
}

.llm-content-display::-webkit-scrollbar-thumb:hover {
  background: #9ca3af;
}

.llm-content-display .math-block {
  background: #f8fafc;
  padding: 8px 12px;
  border-radius: 4px;
  margin: 8px 0;
  font-family: 'Times New Roman', serif;
  text-align: center;
}

.llm-content-display .math-inline {
  font-family: 'Times New Roman', serif;
  font-style: italic;
}
</style>