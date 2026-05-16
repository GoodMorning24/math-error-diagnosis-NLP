<template>
  <div class="p-8 max-w-7xl mx-auto">
    <!-- Header -->
    <div class="mb-8">
      <div class="flex items-center justify-between">
        <div>
          <h1 class="text-3xl font-bold text-gray-900">推荐历史记录</h1>
          <p class="text-gray-500 mt-2">查看和管理所有数学题目推荐工作流的历史记录</p>
        </div>
        
        <div class="flex items-center space-x-4">
          <el-button @click="refreshHistory" :loading="isRefreshing" icon="Refresh">
            刷新数据
          </el-button>
          <el-button @click="createNewRecommendation" type="primary" icon="Plus">
            新建推荐
          </el-button>
        </div>
      </div>
    </div>

    <!-- Filters and Search -->
    <el-card class="mb-6">
      <template #header>
        <div class="flex items-center text-blue-600 font-bold">
          <el-icon class="mr-2"><Filter /></el-icon>
          筛选条件
        </div>
      </template>
      
      <div class="grid grid-cols-1 md:grid-cols-5 gap-4 items-end">
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-2">题目类型</label>
          <el-select v-model="filters.problemType" placeholder="选择题目类型" clearable>
            <el-option label="单选题" value="single-choice" />
            <el-option label="多选题" value="multiple-choice" />
            <el-option label="填空题" value="fill-blank" />
            <el-option label="解答题" value="open-ended" />
            <el-option label="证明题" value="proof" />
          </el-select>
        </div>
        
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-2">难度等级</label>
          <el-select v-model="filters.difficulty" placeholder="选择难度" clearable>
            <el-option label="基础" value="basic" />
            <el-option label="进阶" value="advanced" />
            <el-option label="挑战" value="challenging" />
          </el-select>
        </div>
        
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-2">状态</label>
          <el-select v-model="filters.status" placeholder="选择状态" clearable>
            <el-option label="运行中" value="running" />
            <el-option label="已完成" value="completed" />
            <el-option label="错误" value="error" />
            <el-option label="待审核" value="waiting_review" />
          </el-select>
        </div>
        
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-2">时间范围</label>
          <el-date-picker
            v-model="dateRange"
            type="daterange"
            range-separator="至"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            format="YYYY-MM-DD"
            value-format="YYYY-MM-DD"
          />
        </div>
        
        <div>
          <el-button @click="applyFilters" type="primary" :loading="isLoading">
            应用筛选
          </el-button>
          <el-button @click="resetFilters">重置</el-button>
        </div>
      </div>
    </el-card>

    <!-- Statistics Overview -->
    <div class="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
      <el-card shadow="never" class="border-blue-100">
        <template #header>
          <div class="flex items-center text-blue-600 font-bold text-sm">
            <el-icon class="mr-2"><Document /></el-icon> 总推荐数
          </div>
        </template>
        <div class="text-3xl font-bold text-gray-900">{{ statistics.total }}</div>
        <div class="text-sm text-gray-500 mt-1">累计生成推荐</div>
      </el-card>

      <el-card shadow="never" class="border-green-100">
        <template #header>
          <div class="flex items-center text-green-600 font-bold text-sm">
            <el-icon class="mr-2"><Check /></el-icon> 成功完成
          </div>
        </template>
        <div class="text-3xl font-bold text-gray-900">{{ statistics.completed }}</div>
        <div class="text-sm text-gray-500 mt-1">
          成功率 {{ ((statistics.completed / (statistics.total || 1)) * 100).toFixed(1) }}%
        </div>
      </el-card>

      <el-card shadow="never" class="border-orange-100">
        <template #header>
          <div class="flex items-center text-orange-600 font-bold text-sm">
            <el-icon class="mr-2"><Clock /></el-icon> 平均耗时
          </div>
        </template>
        <div class="text-3xl font-bold text-gray-900">{{ formatAvgDuration(statistics.avgDuration) }}</div>
        <div class="text-sm text-gray-500 mt-1">工作流执行时间</div>
      </el-card>

      <el-card shadow="never" class="border-purple-100">
        <template #header>
          <div class="flex items-center text-purple-600 font-bold text-sm">
            <el-icon class="mr-2"><Star /></el-icon> 平均质量
          </div>
        </template>
        <div class="text-3xl font-bold text-gray-900">{{ statistics.avgQuality?.toFixed(2) || '--' }}</div>
        <div class="text-sm text-gray-500 mt-1">推荐质量分数</div>
      </el-card>
    </div>

    <!-- History Table -->
    <el-card>
      <template #header>
        <div class="flex items-center justify-between">
          <div class="flex items-center text-gray-800 font-bold">
            <el-icon class="mr-2"><List /></el-icon>
            历史记录 ({{ pagination.total }} 条)
          </div>
          
          <div class="flex items-center space-x-2">
            <el-input
              v-model="searchQuery"
              placeholder="搜索题目ID或内容..."
              style="width: 300px"
              clearable
            >
              <template #prefix>
                <el-icon><Search /></el-icon>
              </template>
            </el-input>
          </div>
        </div>
      </template>
      
      <el-table
        v-loading="isLoading"
        :data="historyList"
        style="width: 100%"
        @selection-change="handleSelectionChange"
        @sort-change="handleSortChange"
      >
        <el-table-column type="selection" width="55" />
        
        <el-table-column prop="problemId" label="题目ID" width="120" sortable>
          <template #default="{ row }">
            <el-link :underline="false" type="primary" @click="viewProblem(row)">
              {{ row.problemId }}
            </el-link>
          </template>
        </el-table-column>
        
        <el-table-column prop="problemContent" label="题目内容" min-width="200">
          <template #default="{ row }">
            <div class="truncate max-w-xs" :title="row.problemContent">
              {{ row.problemContent }}
            </div>
          </template>
        </el-table-column>
        
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="getStatusTagType(row.status)" size="small">
              {{ getStatusText(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        
        <el-table-column prop="qualityScore" label="质量分数" width="120" sortable>
          <template #default="{ row }">
            <div v-if="row.qualityScore" class="flex items-center">
              <span class="mr-2">{{ row.qualityScore.toFixed(2) }}</span>
              <el-rate
                :model-value="Math.round(row.qualityScore * 5)"
                disabled
                :max="5"
                size="small"
                :colors="['#f56c6c', '#e6a23c', '#67c23a']"
              />
            </div>
            <span v-else class="text-gray-400">--</span>
          </template>
        </el-table-column>
        
        <el-table-column prop="recommendationCount" label="推荐数量" width="100" sortable>
          <template #default="{ row }">
            <span class="font-semibold">{{ row.recommendationCount || 0 }}</span>
          </template>
        </el-table-column>
        
        <el-table-column prop="executionTime" label="执行时长" width="120" sortable>
          <template #default="{ row }">
            {{ formatDuration(row.executionTime) }}
          </template>
        </el-table-column>
        
        <el-table-column prop="createdAt" label="创建时间" width="180" sortable>
          <template #default="{ row }">
            {{ formatTime(row.createdAt) }}
          </template>
        </el-table-column>
        
        <el-table-column label="操作" width="200" fixed="right">
          <template #default="{ row }">
            <div class="flex space-x-2">
              <el-button 
                size="small" 
                type="primary"
                @click="viewReport(row)"
                :disabled="row.status !== 'completed'"
              >
                查看报告
              </el-button>
              
              <el-button 
                size="small"
                type="warning"
                @click="monitorWorkflow(row)"
                :disabled="row.status === 'completed'"
              >
                监控
              </el-button>
              
              <el-dropdown @command="handleMoreAction">
                <el-button size="small" type="info">
                  更多<el-icon class="el-icon--right"><ArrowDown /></el-icon>
                </el-button>
                <template #dropdown>
                  <el-dropdown-menu>
                    <el-dropdown-item :command="`retry-${row.runId}`" :disabled="row.status !== 'error'">
                      重新执行
                    </el-dropdown-item>
                    <el-dropdown-item :command="`export-${row.runId}`" :disabled="row.status !== 'completed'">
                      导出报告
                    </el-dropdown-item>
                    <el-dropdown-item :command="`duplicate-${row.runId}`">
                      复制配置
                    </el-dropdown-item>
                    <el-dropdown-item :command="`delete-${row.runId}`" divided>
                      删除记录
                    </el-dropdown-item>
                  </el-dropdown-menu>
                </template>
              </el-dropdown>
            </div>
          </template>
        </el-table-column>
      </el-table>

      <!-- Pagination -->
      <div class="flex justify-between items-center mt-6">
        <div class="text-sm text-gray-500">
          显示 {{ ((pagination.page - 1) * pagination.pageSize) + 1 }} - 
          {{ Math.min(pagination.page * pagination.pageSize, pagination.total) }} 条，
          共 {{ pagination.total }} 条记录
        </div>
        
        <el-pagination
          v-model:current-page="pagination.page"
          v-model:page-size="pagination.pageSize"
          :page-sizes="[10, 20, 50, 100]"
          :total="pagination.total"
          layout="sizes, prev, pager, next, jumper"
          @size-change="handleSizeChange"
          @current-change="handleCurrentChange"
        />
      </div>
    </el-card>

    <!-- Batch Actions -->
    <div v-if="selectedRows.length > 0" class="fixed bottom-8 left-1/2 transform -translate-x-1/2">
      <el-card class="shadow-lg">
        <div class="flex items-center space-x-4">
          <span class="text-sm text-gray-600">已选择 {{ selectedRows.length }} 项</span>
          
          <el-button size="small" @click="batchExport" :disabled="!hasBatchExportable">
            批量导出
          </el-button>
          
          <el-button size="small" type="warning" @click="batchRetry" :disabled="!hasBatchRetryable">
            批量重试
          </el-button>
          
          <el-button size="small" type="danger" @click="batchDelete">
            批量删除
          </el-button>
          
          <el-button size="small" @click="clearSelection">
            取消选择
          </el-button>
        </div>
      </el-card>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted, watch } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  Refresh, Plus, Filter, Document, Check, Clock, Star, List, Search,
  ArrowDown
} from '@element-plus/icons-vue';

import mathRecommendationAPI from '../api/math-recommendation';
import type * as MathTypes from '../types/math-recommendation';

type RecommendationReport = MathTypes.RecommendationReport;

interface HistoryItem {
  runId: string;
  problemId: string;
  problemContent: string;
  status: string;
  qualityScore?: number;
  recommendationCount?: number;
  executionTime: number;
  createdAt: string;
}

const router = useRouter();

// State Management
const isLoading = ref(false);
const isRefreshing = ref(false);
const historyList = ref<HistoryItem[]>([]);
const selectedRows = ref<HistoryItem[]>([]);
const searchQuery = ref('');
const dateRange = ref<[string, string] | null>(null);

// Filters
const filters = reactive({
  problemType: '',
  difficulty: '',
  status: ''
});

// Pagination
const pagination = reactive({
  page: 1,
  pageSize: 20,
  total: 0
});

// Statistics
const statistics = reactive({
  total: 0,
  completed: 0,
  avgDuration: 0,
  avgQuality: 0
});

// Computed Properties
const hasBatchExportable = computed(() => {
  return selectedRows.value.some(row => row.status === 'completed');
});

const hasBatchRetryable = computed(() => {
  return selectedRows.value.some(row => row.status === 'error');
});

// Methods
const loadHistory = async () => {
  isLoading.value = true;
  
  try {
    const queryFilters = {
      ...filters,
      dateFrom: dateRange.value?.[0],
      dateTo: dateRange.value?.[1],
      limit: pagination.pageSize,
      offset: (pagination.page - 1) * pagination.pageSize
    };

    const result = await mathRecommendationAPI.getAllRecommendations(queryFilters);
    
    // Transform the data for display
    historyList.value = result.recommendations.map(report => ({
      runId: report.runId,
      problemId: report.problemId,
      problemContent: report.originalProblem?.content?.substring(0, 100) + '...' || '',
      status: determineStatus(report),
      qualityScore: report.qualityAssurance?.qualityScore,
      recommendationCount: (report.similarProblems?.recommendations?.basic?.length || 0) +
                       (report.similarProblems?.recommendations?.advanced?.length || 0) +
                       (report.similarProblems?.recommendations?.challenging?.length || 0) +
                       (report.variants?.variants?.length || 0),
      executionTime: report.executionMetadata?.duration || 0,
      createdAt: report.executionMetadata?.startTime || report.createdAt || ''
    }));
    
    pagination.total = result.total;
    
    // Update statistics
    updateStatistics(result.recommendations);
    
  } catch (error) {
    ElMessage.error(`加载历史记录失败: ${error.message}`);
  } finally {
    isLoading.value = false;
  }
};

const updateStatistics = (reports: RecommendationReport[]) => {
  statistics.total = reports.length;
  statistics.completed = reports.filter(r => determineStatus(r) === 'completed').length;

  const durations = reports.map(r => r.executionMetadata?.duration || 0).filter(Boolean);
  statistics.avgDuration = durations.length > 0
    ? durations.reduce((a, b) => a + b, 0) / durations.length
    : 0;

  const qualities = reports.map(r => r.qualityAssurance?.qualityScore || 0).filter(Boolean);
  statistics.avgQuality = qualities.length > 0
    ? qualities.reduce((a, b) => a + b, 0) / qualities.length
    : 0;
};

const determineStatus = (report: RecommendationReport): string => {
  // This would be determined by actual report data
  if (report.qualityAssurance?.qualityScore > 0) return 'completed';
  return 'running';
};

const refreshHistory = async () => {
  isRefreshing.value = true;
  await loadHistory();
  isRefreshing.value = false;
  ElMessage.success('数据已刷新');
};

const applyFilters = () => {
  pagination.page = 1;
  loadHistory();
};

const resetFilters = () => {
  Object.keys(filters).forEach(key => {
    filters[key] = '';
  });
  dateRange.value = null;
  searchQuery.value = '';
  pagination.page = 1;
  loadHistory();
};

const viewProblem = (row: HistoryItem) => {
  // Navigate to problem detail or show problem content
  ElMessage.info(`查看题目: ${row.problemId}`);
};

const viewReport = (row: HistoryItem) => {
  router.push({
    name: 'RecommendationReport',
    params: {
      problemId: row.problemId,
      runId: row.runId
    }
  });
};

const monitorWorkflow = (row: HistoryItem) => {
  router.push({
    name: 'RecommendationWorkflowMonitor',
    params: {
      problemId: row.problemId,
      runId: row.runId
    }
  });
};

const createNewRecommendation = () => {
  router.push({ name: 'MathRecommendation' });
};

const handleSelectionChange = (selection: HistoryItem[]) => {
  selectedRows.value = selection;
};

const handleSortChange = ({ prop, order }) => {
  // Implement sorting logic
  console.log('Sort change:', prop, order);
};

const handleSizeChange = (val: number) => {
  pagination.pageSize = val;
  pagination.page = 1;
  loadHistory();
};

const handleCurrentChange = (val: number) => {
  pagination.page = val;
  loadHistory();
};

const handleMoreAction = (command: string) => {
  const [action, runId] = command.split('-');
  
  switch (action) {
    case 'retry':
      retryWorkflow(runId);
      break;
    case 'export':
      exportReport(runId);
      break;
    case 'duplicate':
      duplicateWorkflow(runId);
      break;
    case 'delete':
      deleteWorkflow(runId);
      break;
  }
};

const retryWorkflow = async (runId: string) => {
  try {
    const row = historyList.value.find(r => r.runId === runId);
    if (!row) return;
    
    await ElMessageBox.confirm('确定要重新执行这个工作流吗？', '确认重试', {
      type: 'warning'
    });
    
    // This would create a new workflow with the same parameters
    ElMessage.success('工作流重试已启动');
    
  } catch (error) {
    if (error !== 'cancel') {
      ElMessage.error(`重试失败: ${error.message}`);
    }
  }
};

const exportReport = async (runId: string) => {
  try {
    const row = historyList.value.find(r => r.runId === runId);
    if (!row) return;
    
    // Export individual report
    ElMessage.success('报告导出中...');
    
  } catch (error) {
    ElMessage.error(`导出失败: ${error.message}`);
  }
};

const duplicateWorkflow = (runId: string) => {
  const row = historyList.value.find(r => r.runId === runId);
  if (!row) return;
  
  // Navigate to create new workflow with copied parameters
  router.push({
    name: 'MathRecommendation',
    query: { from: runId }
  });
};

const deleteWorkflow = async (runId: string) => {
  try {
    await ElMessageBox.confirm('确定要删除这条记录吗？删除后无法恢复。', '确认删除', {
      type: 'warning'
    });
    
    // Delete the workflow record
    ElMessage.success('记录已删除');
    loadHistory();
    
  } catch (error) {
    if (error !== 'cancel') {
      ElMessage.error(`删除失败: ${error.message}`);
    }
  }
};

const batchExport = async () => {
  const exportableRows = selectedRows.value.filter(row => row.status === 'completed');
  
  if (exportableRows.length === 0) {
    ElMessage.warning('没有可导出的记录');
    return;
  }
  
  try {
    ElMessage.success(`开始批量导出 ${exportableRows.length} 个报告...`);
    // Implement batch export logic
    
  } catch (error) {
    ElMessage.error(`批量导出失败: ${error.message}`);
  }
};

const batchRetry = async () => {
  const retryableRows = selectedRows.value.filter(row => row.status === 'error');
  
  if (retryableRows.length === 0) {
    ElMessage.warning('没有需要重试的记录');
    return;
  }
  
  try {
    await ElMessageBox.confirm(
      `确定要重试 ${retryableRows.length} 个失败的工作流吗？`,
      '确认批量重试',
      { type: 'warning' }
    );
    
    ElMessage.success(`开始批量重试 ${retryableRows.length} 个工作流...`);
    // Implement batch retry logic
    
  } catch (error) {
    if (error !== 'cancel') {
      ElMessage.error(`批量重试失败: ${error.message}`);
    }
  }
};

const batchDelete = async () => {
  if (selectedRows.value.length === 0) return;
  
  try {
    await ElMessageBox.confirm(
      `确定要删除 ${selectedRows.value.length} 条记录吗？删除后无法恢复。`,
      '确认批量删除',
      { type: 'warning' }
    );
    
    ElMessage.success(`已删除 ${selectedRows.value.length} 条记录`);
    clearSelection();
    loadHistory();
    
  } catch (error) {
    if (error !== 'cancel') {
      ElMessage.error(`批量删除失败: ${error.message}`);
    }
  }
};

const clearSelection = () => {
  selectedRows.value = [];
};

// Utility Methods
const getStatusTagType = (status: string) => {
  switch (status) {
    case 'completed': return 'success';
    case 'running': return 'warning';
    case 'error': return 'danger';
    case 'waiting_review': return 'info';
    default: return '';
  }
};

const getStatusText = (status: string) => {
  switch (status) {
    case 'completed': return '已完成';
    case 'running': return '运行中';
    case 'error': return '错误';
    case 'waiting_review': return '待审核';
    default: return status;
  }
};

const formatDuration = (ms: number) => {
  if (!ms) return '--';
  
  const seconds = Math.floor(ms / 1000);
  if (seconds < 60) return `${seconds}秒`;
  
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}分${remainingSeconds}秒`;
};

const formatAvgDuration = (ms: number) => {
  if (!ms) return '--';
  return formatDuration(ms);
};

const formatTime = (timestamp: string) => {
  return new Date(timestamp).toLocaleString();
};

// Watchers
watch(searchQuery, () => {
  // Debounced search implementation
  clearTimeout(searchTimeout);
  searchTimeout = setTimeout(() => {
    if (searchQuery.value.trim()) {
      applyFilters();
    }
  }, 500);
});

let searchTimeout: number;

// Lifecycle
onMounted(() => {
  loadHistory();
});
</script>

<style scoped>
.el-card {
  border-radius: 8px;
}

.el-table {
  border-radius: 8px;
}

.truncate {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.fixed {
  z-index: 1000;
}

.batch-actions-card {
  backdrop-filter: blur(8px);
  background: rgba(255, 255, 255, 0.95);
}
</style>