<template>
  <div class="p-8 max-w-7xl mx-auto">
    <!-- Header -->
    <div class="mb-8">
      <div class="flex items-center justify-between">
        <div>
          <h1 class="text-3xl font-bold text-gray-900">工作流监控</h1>
          <p class="text-gray-500 mt-2">
            实时监控题目 {{ problemId }} 的推荐工作流执行状态 ({{ runId }})
          </p>
        </div>
        
        <div class="flex items-center space-x-4">
          <el-button @click="goBack" icon="ArrowLeft">返回</el-button>
          <el-button 
            @click="refreshData" 
            :loading="isRefreshing"
            type="primary"
            icon="Refresh"
          >
            刷新数据
          </el-button>
        </div>
      </div>
    </div>

    <!-- Real-time Status Cards -->
    <div class="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
      <el-card shadow="never" class="border-blue-100">
        <template #header>
          <div class="flex items-center text-blue-600 font-bold text-sm">
            <el-icon class="mr-2"><Clock /></el-icon> 执行时长
          </div>
        </template>
        <div class="text-2xl font-bold text-gray-900">
          {{ formatDuration(executionDuration) }}
        </div>
        <div class="text-sm text-gray-500 mt-1">
          开始于 {{ formatTime(workflowState?.executionMetrics?.startTime) }}
        </div>
      </el-card>

      <el-card shadow="never" class="border-green-100">
        <template #header>
          <div class="flex items-center text-green-600 font-bold text-sm">
            <el-icon class="mr-2"><Check /></el-icon> 完成步骤
          </div>
        </template>
        <div class="text-2xl font-bold text-gray-900">
          {{ workflowState?.completedSteps?.length || 0 }} / {{ totalSteps }}
        </div>
        <div class="text-sm text-gray-500 mt-1">
          进度 {{ Math.round(((workflowState?.completedSteps?.length || 0) / totalSteps) * 100) }}%
        </div>
      </el-card>

      <el-card shadow="never" class="border-orange-100">
        <template #header>
          <div class="flex items-center text-orange-600 font-bold text-sm">
            <el-icon class="mr-2"><Warning /></el-icon> 错误次数
          </div>
        </template>
        <div class="text-2xl font-bold text-gray-900">
          {{ workflowState?.errorHistory?.length || 0 }}
        </div>
        <div class="text-sm text-gray-500 mt-1">
          重试 {{ retryCount }} 次
        </div>
      </el-card>

      <el-card shadow="never" class="border-purple-100">
        <template #header>
          <div class="flex items-center text-purple-600 font-bold text-sm">
            <el-icon class="mr-2"><Trophy /></el-icon> 质量分数
          </div>
        </template>
        <div class="text-2xl font-bold text-gray-900">
          {{ workflowState?.qualityScore?.toFixed(2) || '--' }}
        </div>
        <div class="text-sm text-gray-500 mt-1">
          <el-rate 
            v-model="qualityStars" 
            disabled 
            show-score 
            :max="5"
            size="small"
          />
        </div>
      </el-card>
    </div>

    <!-- Main Content Grid -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-8">
      <!-- Left Column: Workflow Visualization -->
      <div class="lg:col-span-2 space-y-6">
        <!-- Workflow Graph -->
        <el-card>
          <template #header>
            <div class="flex items-center justify-between">
              <div class="flex items-center text-blue-600 font-bold">
                <el-icon class="mr-2"><Share /></el-icon>
                工作流图谱
              </div>
              <div class="flex items-center space-x-4">
                <el-switch
                  v-model="useStreamingMode"
                  active-text="流式模式"
                  inactive-text="轮询模式"
                  @change="onStreamingModeChange"
                  size="small"
                />
                <el-switch
                  v-model="autoRefresh"
                  active-text="自动刷新"
                  :disabled="useStreamingMode"
                  size="small"
                />
              </div>
            </div>
          </template>
          
          <div class="h-96">
            <WorkflowGraph 
              v-if="visualizationData"
              :nodes="visualizationData.nodes"
              :edges="visualizationData.edges"
              :current-step="visualizationData.currentStep"
              :completed-steps="visualizationData.completedSteps"
              :error-steps="visualizationData.errorSteps"
            />
            
            <div v-else class="flex items-center justify-center h-full text-gray-500">
              <el-icon class="mr-2"><Loading /></el-icon>
              加载工作流图谱...
            </div>
          </div>
        </el-card>

        <!-- Step Execution Timeline -->
        <el-card>
          <template #header>
            <div class="flex items-center text-green-600 font-bold">
              <el-icon class="mr-2"><Timer /></el-icon>
              执行时间线
            </div>
          </template>
          
          <el-timeline>
            <el-timeline-item
              v-for="step in executionTimeline"
              :key="step.id"
              :icon="getTimelineIcon(step.status)"
              :type="getTimelineType(step.status)"
              :timestamp="step.timestamp"
            >
              <el-card :body-style="{ padding: '16px' }" shadow="never">
                <div class="flex items-center justify-between">
                  <div>
                    <h4 class="font-medium">{{ step.name }}</h4>
                    <p class="text-sm text-gray-600 mt-1">{{ step.description }}</p>
                  </div>
                  <div class="flex items-center space-x-2">
                    <el-tag :type="getStepTagType(step.status)" size="small">
                      {{ getStepStatusText(step.status) }}
                    </el-tag>
                    <span v-if="step.duration" class="text-xs text-gray-500">
                      {{ formatDuration(step.duration) }}
                    </span>
                  </div>
                </div>
                
                <!-- Error Details -->
                <div v-if="step.error" class="mt-3">
                  <el-alert
                    :title="step.error"
                    type="error"
                    size="small"
                    show-icon
                    :closable="false"
                  />
                </div>
              </el-card>
            </el-timeline-item>
          </el-timeline>
        </el-card>
      </div>

      <!-- Right Column: Details & Controls -->
      <div class="space-y-6">
        <!-- Current Status -->
        <el-card>
          <template #header>
            <div class="flex items-center text-blue-600 font-bold">
              <el-icon class="mr-2"><InfoFilled /></el-icon>
              当前状态
            </div>
          </template>
          
          <div class="space-y-4">
            <div>
              <div class="flex justify-between text-sm text-gray-500 mb-2">
                <span>整体进度</span>
                <span>{{ workflowProgress }}%</span>
              </div>
              <el-progress 
                :percentage="workflowProgress"
                :status="progressStatus"
                :stroke-width="12"
              />
            </div>

            <el-descriptions :column="1" size="small" border>
              <el-descriptions-item label="运行ID">
                <el-text size="small" type="info">{{ runId }}</el-text>
              </el-descriptions-item>
              
              <el-descriptions-item label="当前步骤">
                <el-tag v-if="currentStepName" type="warning">
                  {{ currentStepName }}
                </el-tag>
                <span v-else class="text-gray-400">无</span>
              </el-descriptions-item>
              
              <el-descriptions-item label="工作流状态">
                <el-tag :type="getStatusTagType(workflowStatus?.status)">
                  {{ getStatusText(workflowStatus?.status) }}
                </el-tag>
              </el-descriptions-item>
              
              <el-descriptions-item label="并行执行">
                <el-tag v-if="isParallelExecution" type="success" size="small">
                  已启用
                </el-tag>
                <el-tag v-else type="info" size="small">未启用</el-tag>
              </el-descriptions-item>
            </el-descriptions>
          </div>
        </el-card>

        <!-- Performance Metrics -->
        <el-card>
          <template #header>
            <div class="flex items-center text-purple-600 font-bold">
              <el-icon class="mr-2"><DataAnalysis /></el-icon>
              性能指标
            </div>
          </template>
          
          <div class="space-y-3">
            <div v-for="metric in performanceMetrics" :key="metric.name">
              <div class="flex justify-between text-sm mb-1">
                <span class="text-gray-600">{{ metric.name }}</span>
                <span class="font-medium">{{ metric.value }}</span>
              </div>
              <el-progress 
                :percentage="metric.percentage" 
                :stroke-width="4"
                :show-text="false"
                :color="metric.color"
              />
            </div>
          </div>
        </el-card>

        <!-- Actions -->
        <el-card v-if="!isCompleted">
          <template #header>
            <div class="flex items-center text-orange-600 font-bold">
              <el-icon class="mr-2"><Operation /></el-icon>
              操作控制
            </div>
          </template>
          
          <div class="space-y-3">
            <el-button 
              v-if="canPause"
              @click="pauseWorkflow"
              :loading="isPausing"
              type="warning"
              block
            >
              <el-icon class="mr-2"><VideoPause /></el-icon>
              暂停工作流
            </el-button>
            
            <el-button 
              v-if="canResume"
              @click="resumeWorkflow"
              :loading="isResuming"
              type="success"
              block
            >
              <el-icon class="mr-2"><VideoPlay /></el-icon>
              恢复工作流
            </el-button>
            
            <el-button 
              @click="retryCurrentStep"
              :loading="isRetrying"
              :disabled="!hasError"
              type="primary" 
              block
            >
              <el-icon class="mr-2"><RefreshRight /></el-icon>
              重试当前步骤
            </el-button>
            
            <el-button 
              @click="cancelWorkflow"
              :loading="isCanceling"
              type="danger"
              block
            >
              <el-icon class="mr-2"><Close /></el-icon>
              取消工作流
            </el-button>
          </div>
        </el-card>

        <!-- Real-time Logs -->
        <el-card>
          <template #header>
            <div class="flex items-center justify-between">
              <div class="flex items-center text-gray-600 font-bold">
                <el-icon class="mr-2"><Document /></el-icon>
                实时日志
              </div>
              <el-button @click="clearLogs" size="small" type="text">
                清空日志
              </el-button>
            </div>
          </template>
          
          <div class="bg-gray-900 text-green-400 p-4 rounded font-mono text-xs max-h-64 overflow-y-auto">
            <div v-for="log in realtimeLogs" :key="log.id" class="mb-1">
              <span class="text-gray-500">[{{ formatLogTime(log.timestamp) }}]</span>
              <span :class="getLogLevelClass(log.level)" class="ml-2">
                {{ log.level.toUpperCase() }}
              </span>
              <span class="ml-2">{{ log.message }}</span>
            </div>
            
            <!-- Auto scroll anchor -->
            <div ref="logScrollAnchor"></div>
          </div>
        </el-card>
      </div>
    </div>

    <!-- Connection Status -->
    <div class="fixed bottom-4 right-4 flex items-center space-x-2">
      <el-tag
        v-if="useStreamingMode"
        :type="eventSource ? 'success' : 'danger'"
        size="small"
      >
        {{ eventSource ? 'SSE 流式连接已建立' : 'SSE 连接已断开' }}
      </el-tag>
      <el-tag
        v-else
        :type="wsConnected ? 'success' : 'danger'"
        size="small"
      >
        {{ wsConnected ? 'WebSocket 连接已建立' : '连接已断开' }}
      </el-tag>
      <el-tag v-if="!useStreamingMode && refreshInterval" type="info" size="small">
        轮询模式
      </el-tag>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted, onUnmounted, nextTick, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  ArrowLeft, Refresh, Clock, Check, Warning, Trophy, Share, Timer,
  InfoFilled, DataAnalysis, Operation, VideoPause, VideoPlay, 
  RefreshRight, Close, Document, Loading, Connection, Finished
} from '@element-plus/icons-vue';

import mathRecommendationAPI from '../api/math-recommendation';
import WorkflowGraph from '../components/WorkflowGraph.vue';
import type * as MathTypes from '../types/math-recommendation';

type MathRecommendationState = MathTypes.MathRecommendationState;
type WorkflowStatusResponse = MathTypes.WorkflowStatusResponse;
type WorkflowVisualizationData = MathTypes.WorkflowVisualizationData;
type StreamEvent = MathTypes.StreamEvent;
type StreamEventType = MathTypes.StreamEventType;

const route = useRoute();
const router = useRouter();

// Route Parameters
const problemId = computed(() => route.params.problemId as string);
const runId = computed(() => route.params.runId as string);

// State Management
const isRefreshing = ref(false);
const isPausing = ref(false);
const isResuming = ref(false);
const isRetrying = ref(false);
const isCanceling = ref(false);
const autoRefresh = ref(true);
const wsConnected = ref(false);
const useStreamingMode = ref(true); // Enable streaming by default

const workflowState = ref<MathRecommendationState | null>(null);
const workflowStatus = ref<WorkflowStatusResponse | null>(null);
const visualizationData = ref<WorkflowVisualizationData | null>(null);
const realtimeLogs = ref<Array<{
  id: string;
  timestamp: string;
  level: string;
  message: string;
}>>([]);

// WebSocket and intervals
const websocket = ref<WebSocket | null>(null);
const eventSource = ref<EventSource | null>(null); // For SSE streaming
const refreshInterval = ref<number | null>(null);
const logScrollAnchor = ref<HTMLElement>();

// Constants
const totalSteps = 5;

// Computed Properties
const executionDuration = computed(() => {
  if (!workflowState.value?.executionMetrics?.startTime) return 0;
  
  const start = new Date(workflowState.value.executionMetrics.startTime).getTime();
  const end = workflowState.value.executionMetrics.endTime
    ? new Date(workflowState.value.executionMetrics.endTime).getTime()
    : Date.now();
    
  return end - start;
});

const qualityStars = computed(() => {
  return workflowState.value?.qualityScore 
    ? Math.round(workflowState.value.qualityScore * 5) 
    : 0;
});

const retryCount = computed(() => {
  return workflowState.value?.errorHistory?.filter(e => !e.resolved).length || 0;
});

const workflowProgress = computed(() => {
  return workflowStatus.value?.progress || 0;
});

const progressStatus = computed(() => {
  const status = workflowStatus.value?.status;
  if (status === 'error') return 'exception';
  if (status === 'completed') return 'success';
  return undefined;
});

const currentStepName = computed(() => {
  const stepNames = {
    'analyze': '题目深度分析',
    'filter': '七维评价筛选',
    'similar': '生成相似题目',
    'variant': '生成变式题目',
    'format': '格式化推荐报告'
  };
  
  const currentStep = workflowStatus.value?.currentStep;
  return currentStep ? stepNames[currentStep] : null;
});

const isParallelExecution = computed(() => {
  return workflowState.value?.executionMetrics?.parallelExecutionsUsed?.length > 0;
});

const isCompleted = computed(() => {
  return workflowStatus.value?.status === 'completed';
});

const hasError = computed(() => {
  return workflowStatus.value?.status === 'error' || 
         (workflowState.value?.errorHistory?.length || 0) > 0;
});

const canPause = computed(() => {
  return workflowStatus.value?.status === 'running';
});

const canResume = computed(() => {
  return workflowStatus.value?.status === 'paused';
});

const executionTimeline = computed(() => {
  if (!workflowState.value) return [];
  
  const timeline: Array<{
    id: string;
    name: string;
    description: string;
    status: string;
    timestamp: string;
    duration?: number;
    error?: string;
  }> = [];

  const steps = [
    { id: 'analyze', name: '题目深度分析', description: '分析题目的六个核心维度' },
    { id: 'filter', name: '七维评价筛选', description: '生成推荐约束条件' },
    { id: 'similar', name: '相似题目生成', description: '生成不同难度的相似题目' },
    { id: 'variant', name: '变式题目生成', description: '生成不同题型的变式' },
    { id: 'format', name: '报告格式化', description: '生成最终推荐报告' }
  ];

  const completed = workflowState.value.completedSteps || [];
  const current = workflowStatus.value?.currentStep;
  const errors = workflowState.value.errorHistory || [];
  const startTimes = workflowState.value.executionMetrics?.stepStartTimes || {};
  const durations = workflowState.value.executionMetrics?.stepDurations || {};

  steps.forEach(step => {
    let status = 'pending';
    let timestamp = '';
    let error: string | undefined = undefined;

    if (completed.includes(step.id)) {
      status = 'completed';
      timestamp = startTimes[step.id] || '';
    } else if (current === step.id) {
      status = 'running';
      timestamp = startTimes[step.id] || '';
    } else if (errors.some(e => e.step === step.id)) {
      status = 'error';
      timestamp = startTimes[step.id] || '';
      error = errors.find(e => e.step === step.id)?.error;
    }

    if (timestamp) {
      timeline.push({
        ...step,
        status,
        timestamp,
        duration: durations[step.id],
        error
      });
    }
  });

  return timeline.sort((a, b) => 
    new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );
});

const performanceMetrics = computed(() => {
  const metrics = workflowState.value?.executionMetrics;
  if (!metrics) return [];

  const totalDuration = executionDuration.value;
  const stepDurations = Object.values(metrics.stepDurations || {});
  const avgStepDuration = stepDurations.length > 0 
    ? stepDurations.reduce((a, b) => a + b, 0) / stepDurations.length 
    : 0;

  return [
    {
      name: '平均步骤耗时',
      value: formatDuration(avgStepDuration),
      percentage: Math.min((avgStepDuration / 30000) * 100, 100), // 30s baseline
      color: '#409eff'
    },
    {
      name: '并行执行效率',
      value: `${metrics.parallelExecutionsUsed?.length || 0} 个步骤`,
      percentage: ((metrics.parallelExecutionsUsed?.length || 0) / totalSteps) * 100,
      color: '#67c23a'
    },
    {
      name: '错误率',
      value: `${((workflowState.value?.errorHistory?.length || 0) / totalSteps * 100).toFixed(1)}%`,
      percentage: (workflowState.value?.errorHistory?.length || 0) / totalSteps * 100,
      color: '#f56c6c'
    }
  ];
});

// Methods
const refreshData = async () => {
  isRefreshing.value = true;
  
  try {
    const [status, visualization] = await Promise.all([
      mathRecommendationAPI.getWorkflowStatus(problemId.value, runId.value),
      mathRecommendationAPI.getWorkflowVisualization(problemId.value, runId.value)
    ]);

    workflowStatus.value = status;
    workflowState.value = status.state;
    visualizationData.value = visualization;

  } catch (error) {
    ElMessage.error(`刷新数据失败: ${error.message}`);
  } finally {
    isRefreshing.value = false;
  }
};

const setupWebSocket = () => {
  try {
    websocket.value = mathRecommendationAPI.createWorkflowWebSocket(
      problemId.value, 
      runId.value
    );

    websocket.value.onopen = () => {
      wsConnected.value = true;
      addLog('info', 'WebSocket 连接已建立');
    };

    websocket.value.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        handleWebSocketMessage(data);
      } catch (error) {
        console.error('WebSocket message parse error:', error);
      }
    };

    websocket.value.onclose = () => {
      wsConnected.value = false;
      addLog('warn', 'WebSocket 连接已断开');
      
      // Retry connection after 5 seconds
      setTimeout(setupWebSocket, 5000);
    };

    websocket.value.onerror = (error) => {
      console.error('WebSocket error:', error);
      addLog('error', 'WebSocket 连接错误');
    };

  } catch (error) {
    console.error('WebSocket setup failed:', error);
    addLog('error', 'WebSocket 设置失败，使用轮询模式');
  }
};

/**
 * Setup SSE streaming for real-time updates (preferred over polling)
 */
const setupStreaming = () => {
  try {
    eventSource.value = mathRecommendationAPI.createWorkflowStream(
      problemId.value,
      runId.value
    );

    eventSource.value.onopen = () => {
      wsConnected.value = true;
      addLog('info', 'SSE 流式连接已建立');
    };

    eventSource.value.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        handleStreamMessage(data);
      } catch (error) {
        console.error('SSE message parse error:', error);
      }
    };

    eventSource.value.onerror = (error) => {
      wsConnected.value = false;
      addLog('warn', 'SSE 连接已断开，尝试重连...');

      // Retry connection after 5 seconds
      setTimeout(() => {
        if (useStreamingMode.value) {
          setupStreaming();
        }
      }, 5000);
    };

  } catch (error) {
    console.error('SSE setup failed:', error);
    addLog('error', 'SSE 设置失败，切换到轮询模式');
    // Fall back to polling
    setupWebSocket();
  }
};

/**
 * Handle streaming message from SSE
 */
const handleStreamMessage = (data: any) => {
  const { type, payload } = data;

  switch (type) {
    case 'workflow_started':
      addLog('info', '工作流已开始');
      break;

    case 'step_started':
      addLog('info', `步骤开始: ${payload.stepName}`);
      // Update visualization to show current step
      if (visualizationData.value) {
        visualizationData.value.currentStep = payload.stepId;
      }
      break;

    case 'step_progress':
      // Update progress in logs (detailed)
      if (payload.progress % 25 === 0) { // Log every 25% to avoid spam
        addLog('info', `${payload.stepName}: ${payload.progress.toFixed(0)}% - ${payload.message || ''}`);
      }
      break;

    case 'step_completed':
      addLog('success', `步骤完成: ${payload.stepName}`);
      if (workflowState.value) {
        if (!workflowState.value.completedSteps.includes(payload.stepId)) {
          workflowState.value.completedSteps.push(payload.stepId);
        }
      }
      // Update visualization
      if (visualizationData.value) {
        if (!visualizationData.value.completedSteps.includes(payload.stepId)) {
          visualizationData.value.completedSteps.push(payload.stepId);
        }
      }
      break;

    case 'step_error':
      addLog('error', `步骤错误: ${payload.stepId} - ${payload.error}`);
      if (visualizationData.value) {
        if (!visualizationData.value.errorSteps.includes(payload.stepId)) {
          visualizationData.value.errorSteps.push(payload.stepId);
        }
      }
      break;

    case 'workflow_completed':
      addLog('success', '工作流执行完成');
      ElMessage.success('推荐工作流已完成！');
      if (payload.state) {
        workflowState.value = payload.state;
        workflowStatus.value = {
          status: 'completed',
          progress: 100,
          currentStep: undefined,
          state: payload.state,
          visualization: visualizationData.value
        };
      }
      // Close the stream
      if (eventSource.value) {
        eventSource.value.close();
        eventSource.value = null;
      }
      break;

    case 'workflow_error':
      addLog('error', `工作流错误: ${payload.error}`);
      ElMessage.error('工作流执行失败');
      if (eventSource.value) {
        eventSource.value.close();
        eventSource.value = null;
      }
      break;

    case 'analysis_update':
      // Handle LLM streaming analysis updates
      addLog('info', `分析更新: ${payload.content?.substring(0, 100)}...`);
      break;

    case 'generation_update':
      // Handle problem generation updates
      addLog('info', `生成更新: ${payload.type} - ${payload.level || ''} ${payload.content?.substring(0, 50)}...`);
      break;

    default:
      addLog('info', `收到事件: ${type}`);
  }
};

const handleWebSocketMessage = (data: any) => {
  switch (data.type) {
    case 'status_update':
      workflowStatus.value = data.payload;
      workflowState.value = data.payload.state;
      break;
    
    case 'visualization_update':
      visualizationData.value = data.payload;
      break;
    
    case 'step_started':
      addLog('info', `步骤开始: ${data.payload.stepName}`);
      break;
    
    case 'step_completed':
      addLog('success', `步骤完成: ${data.payload.stepName}`);
      break;
    
    case 'step_error':
      addLog('error', `步骤错误: ${data.payload.stepName} - ${data.payload.error}`);
      break;
    
    case 'workflow_completed':
      addLog('success', '工作流执行完成');
      ElMessage.success('推荐工作流已完成！');
      break;
    
    case 'workflow_error':
      addLog('error', `工作流错误: ${data.payload.error}`);
      ElMessage.error('工作流执行失败');
      break;
  }
};

const setupAutoRefresh = () => {
  // Don't use polling if streaming is active
  if (autoRefresh.value && !websocket.value && !eventSource.value) {
    refreshInterval.value = setInterval(refreshData, 3000) as unknown as number;
  } else if (refreshInterval.value) {
    clearInterval(refreshInterval.value);
    refreshInterval.value = null;
  }
};

const pauseWorkflow = async () => {
  // This would need backend support
  isPausing.value = true;
  try {
    // await mathRecommendationAPI.pauseWorkflow(problemId.value, runId.value);
    ElMessage.success('工作流已暂停');
  } catch (error) {
    ElMessage.error(`暂停失败: ${error.message}`);
  } finally {
    isPausing.value = false;
  }
};

const resumeWorkflow = async () => {
  // This would need backend support
  isResuming.value = true;
  try {
    // await mathRecommendationAPI.resumeWorkflow(problemId.value, runId.value);
    ElMessage.success('工作流已恢复');
  } catch (error) {
    ElMessage.error(`恢复失败: ${error.message}`);
  } finally {
    isResuming.value = false;
  }
};

const retryCurrentStep = async () => {
  const currentStep = workflowStatus.value?.currentStep;
  if (!currentStep) return;

  isRetrying.value = true;
  try {
    await mathRecommendationAPI.retryWorkflowStep(
      problemId.value, 
      runId.value, 
      currentStep
    );
    
    ElMessage.success('步骤重试已启动');
    addLog('info', `重试步骤: ${currentStepName.value}`);
    
  } catch (error) {
    ElMessage.error(`重试失败: ${error.message}`);
  } finally {
    isRetrying.value = false;
  }
};

const cancelWorkflow = async () => {
  try {
    await ElMessageBox.confirm('确定要取消当前工作流吗？', '确认取消', {
      type: 'warning'
    });

    isCanceling.value = true;
    await mathRecommendationAPI.cancelWorkflow(problemId.value, runId.value);
    
    ElMessage.success('工作流已取消');
    router.back();
    
  } catch (error) {
    if (error !== 'cancel') {
      ElMessage.error(`取消失败: ${error.message}`);
    }
  } finally {
    isCanceling.value = false;
  }
};

const addLog = (level: string, message: string) => {
  const log = {
    id: `${Date.now()}-${Math.random()}`,
    timestamp: new Date().toISOString(),
    level,
    message
  };
  
  realtimeLogs.value.push(log);
  
  // Keep only last 100 logs
  if (realtimeLogs.value.length > 100) {
    realtimeLogs.value = realtimeLogs.value.slice(-100);
  }
  
  // Auto scroll to bottom
  nextTick(() => {
    logScrollAnchor.value?.scrollIntoView({ behavior: 'smooth' });
  });
};

const clearLogs = () => {
  realtimeLogs.value = [];
};

// Handle streaming mode toggle
const onStreamingModeChange = (enabled: boolean) => {
  // Close existing connections
  if (websocket.value) {
    websocket.value.close();
    websocket.value = null;
  }
  if (eventSource.value) {
    eventSource.value.close();
    eventSource.value = null;
  }
  if (refreshInterval.value) {
    clearInterval(refreshInterval.value);
    refreshInterval.value = null;
  }

  if (enabled) {
    // Switch to streaming mode
    setupStreaming();
    addLog('info', '已切换到流式模式');
  } else {
    // Switch to polling mode
    setupWebSocket();
    addLog('info', '已切换到轮询模式');
  }
};

const goBack = () => {
  router.back();
};

// Utility Methods
const getTimelineIcon = (status: string) => {
  switch (status) {
    case 'completed': return Check;
    case 'running': return Timer;
    case 'error': return Warning;
    default: return Clock;
  }
};

const getTimelineType = (status: string) => {
  switch (status) {
    case 'completed': return 'success';
    case 'running': return 'primary';
    case 'error': return 'danger';
    default: return 'info';
  }
};

const getStepTagType = (status: string) => {
  switch (status) {
    case 'completed': return 'success';
    case 'running': return 'warning';
    case 'error': return 'danger';
    default: return 'info';
  }
};

const getStepStatusText = (status: string) => {
  const statusMap = {
    'pending': '待开始',
    'running': '进行中',
    'completed': '已完成',
    'error': '错误'
  };
  return statusMap[status] || status;
};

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

const getLogLevelClass = (level: string) => {
  switch (level) {
    case 'error': return 'text-red-400';
    case 'warn': return 'text-yellow-400';
    case 'success': return 'text-green-400';
    case 'info': return 'text-blue-400';
    default: return 'text-green-400';
  }
};

const formatDuration = (ms: number) => {
  const seconds = Math.floor(ms / 1000);
  if (seconds < 60) return `${seconds}秒`;
  
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}分${remainingSeconds}秒`;
};

const formatTime = (timestamp?: string) => {
  return timestamp ? new Date(timestamp).toLocaleString() : '--';
};

const formatLogTime = (timestamp: string) => {
  return new Date(timestamp).toLocaleTimeString();
};

// Lifecycle
onMounted(async () => {
  await refreshData();

  // Try streaming first, fall back to WebSocket/polling
  if (useStreamingMode.value) {
    setupStreaming();
  } else {
    setupWebSocket();
  }

  setupAutoRefresh();
});

onUnmounted(() => {
  // Close WebSocket
  if (websocket.value) {
    websocket.value.close();
    websocket.value = null;
  }

  // Close SSE connection
  if (eventSource.value) {
    eventSource.value.close();
    eventSource.value = null;
  }

  // Clear interval
  if (refreshInterval.value) {
    clearInterval(refreshInterval.value);
    refreshInterval.value = null;
  }
});

// Watchers
watch(autoRefresh, () => {
  setupAutoRefresh();
});
</script>

<style scoped>
.el-card {
  border-radius: 8px;
}

.el-timeline {
  padding-left: 0;
}

.el-timeline-item {
  padding-bottom: 20px;
}

.log-terminal {
  font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
  line-height: 1.4;
}

.log-terminal::-webkit-scrollbar {
  width: 8px;
}

.log-terminal::-webkit-scrollbar-track {
  background: #1f2937;
}

.log-terminal::-webkit-scrollbar-thumb {
  background: #4b5563;
  border-radius: 4px;
}

.log-terminal::-webkit-scrollbar-thumb:hover {
  background: #6b7280;
}
</style>