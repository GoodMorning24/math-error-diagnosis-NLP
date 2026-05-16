<!-- frontend/src/views/ExamAnalysisReport.vue -->
<template>
  <div class="exam-analysis-report bg-gray-50/50 h-[calc(100vh-128px)] overflow-hidden rounded-2xl border border-gray-200/50 shadow-sm">
    <!-- Header -->
    <div class="bg-white border-b px-6 py-4 flex items-center justify-between">
      <div class="flex items-center gap-4">
        <div class="bg-blue-600 p-2 rounded-lg">
          <el-icon class="text-white text-xl"><Document /></el-icon>
        </div>
        <div>
          <h1 class="text-xl font-bold text-gray-900">试卷整体分析报告</h1>
          <p class="text-gray-500 text-sm mt-1">Exam Analysis Report</p>
        </div>
      </div>
      <div class="flex items-center gap-3">
        <!-- 视图切换 -->
        <el-radio-group
          v-if="analysis && analysis.providerAnalyses && analysis.providerAnalyses.length > 1"
          v-model="viewMode"
          size="small"
        >
          <el-radio-button value="single">
            <el-icon class="mr-1"><List /></el-icon>
            单列
          </el-radio-button>
          <el-radio-button value="compare">
            <el-icon class="mr-1"><Memo /></el-icon>
            对比
          </el-radio-button>
        </el-radio-group>

        <!-- 模型选择器（仅单列模式显示） -->
        <el-select
          v-if="analysis && analysis.providerAnalyses && analysis.providerAnalyses.length > 0 && viewMode === 'single'"
          v-model="selectedProvider"
          placeholder="选择模型"
          @change="handleProviderChange"
          style="width: 200px"
        >
          <el-option
            v-for="pa in analysis.providerAnalyses"
            :key="pa.provider"
            :label="getProviderLabel(pa.provider, pa.model)"
            :value="pa.provider"
          >
            <span class="flex items-center gap-2">
              <el-tag :type="getProviderTagType(pa.provider)" size="small">
                {{ getProviderLabel(pa.provider, pa.model) }}
              </el-tag>
              <span class="text-xs text-gray-400">{{ pa.duration }}ms</span>
            </span>
          </el-option>
        </el-select>

        <!-- 查看已有分析 -->
        <el-button
          v-if="!analysis && !loading"
          @click="fetchExistingAnalysis"
          type="info"
          plain
        >
          <el-icon class="mr-1"><View /></el-icon>
          查看已有分析
        </el-button>

        <!-- 生成新分析 -->
        <el-button
          @click="generateAnalysis"
          :loading="generating"
          type="primary"
          plain
        >
          <el-icon class="mr-1"><MagicStick /></el-icon>
          {{ analysis ? '重新分析' : '生成分析' }}
        </el-button>

        <!-- 导出 PDF -->
        <el-button @click="exportPDF" type="success" plain>
          <el-icon class="mr-1"><Download /></el-icon>
          导出 PDF
        </el-button>
      </div>
    </div>

    <!-- Content -->
    <div class="flex-1 overflow-y-auto p-6">
      <!-- 加载状态 -->
      <div v-if="loading || generating" class="flex items-center justify-center h-64">
        <div class="text-center">
          <el-icon class="is-loading text-4xl text-blue-600"><Loading /></el-icon>
          <p class="ml-3 text-gray-600 mt-3">{{ generating ? '正在调用 AI 生成分析报告...' : '加载中...' }}</p>
          <p v-if="generating" class="text-sm text-gray-400 mt-2">
            同时调用 DeepSeek 和豆包进行深度分析
          </p>
        </div>
      </div>

      <!-- 错误状态 -->
      <div v-else-if="error" class="bg-red-50 border border-red-200 rounded-lg p-6 text-center">
        <el-icon class="text-4xl text-red-500 mb-2"><WarningFilled /></el-icon>
        <p class="text-red-700">{{ error }}</p>
        <div class="mt-4 flex justify-center gap-3">
          <el-button @click="fetchExistingAnalysis" type="info" plain>查看已有</el-button>
          <el-button @click="generateAnalysis" type="primary" plain>生成新分析</el-button>
        </div>
      </div>

      <!-- 单列视图 -->
      <div v-else-if="analysis && viewMode === 'single' && currentAnalyses" class="max-w-6xl mx-auto space-y-6">
        <!-- Exam Info Card -->
        <div class="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <div class="flex items-center justify-between mb-4">
            <h2 class="text-2xl font-bold text-gray-900">{{ analysis.examName }}</h2>
            <div class="flex items-center gap-2">
              <el-tag type="info" size="large">分析报告</el-tag>
              <el-tag v-if="selectedProvider" :type="getProviderTagType(selectedProvider)" size="small">
                {{ getProviderLabel(selectedProvider, currentProviderData?.model) }}
              </el-tag>
            </div>
          </div>
          <div class="flex flex-wrap gap-4 text-sm text-gray-600">
            <div class="flex items-center gap-2">
              <el-icon><Calendar /></el-icon>
              <span>考试日期：{{ formatDate(analysis.examDate) }}</span>
            </div>
            <div class="flex items-center gap-2">
              <el-icon><Trophy /></el-icon>
              <span>满分：{{ analysis.totalScore }} 分</span>
            </div>
            <div class="flex items-center gap-2">
              <el-icon><User /></el-icon>
              <span>参考人数：{{ analysis.participantCount }} 人</span>
            </div>
            <div v-if="currentProviderData" class="flex items-center gap-2">
              <el-icon><Timer /></el-icon>
              <span>分析耗时：{{ currentProviderData.duration }}ms</span>
            </div>
          </div>
        </div>

        <!-- Analysis Table -->
        <div class="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          <el-table
            :data="currentAnalyses"
            border
            stripe
            :header-cell-style="{ background: '#4A90E2', color: '#fff', fontWeight: 'bold' }"
            :row-class-name="tableRowClassName"
            @row-click="handleRowClick"
          >
            <el-table-column
              prop="dimension"
              label="分析维度"
              width="140"
              align="center"
              class-name="dimension-column"
            />
            <el-table-column
              prop="content"
              label="AI 评语"
              min-width="500"
            />
          </el-table>
        </div>

        <!-- Generation Time -->
        <div class="text-center text-sm text-gray-400">
          生成时间：{{ formatDateTime(analysis.createdAt) }}
        </div>
      </div>

      <!-- 对比视图 -->
      <div v-else-if="analysis && viewMode === 'compare' && analysis.providerAnalyses && analysis.providerAnalyses.length >= 2" class="max-w-full mx-auto space-y-6">
        <!-- Exam Info Card -->
        <div class="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <div class="flex items-center justify-between mb-4">
            <h2 class="text-2xl font-bold text-gray-900">{{ analysis.examName }}</h2>
            <el-tag type="info" size="large">模型对比分析</el-tag>
          </div>
          <div class="flex flex-wrap gap-4 text-sm text-gray-600">
            <div class="flex items-center gap-2">
              <el-icon><Calendar /></el-icon>
              <span>考试日期：{{ formatDate(analysis.examDate) }}</span>
            </div>
            <div class="flex items-center gap-2">
              <el-icon><Trophy /></el-icon>
              <span>满分：{{ analysis.totalScore }} 分</span>
            </div>
            <div class="flex items-center gap-2">
              <el-icon><User /></el-icon>
              <span>参考人数：{{ analysis.participantCount }} 人</span>
            </div>
          </div>
        </div>

        <!-- 对比卡片列表 -->
        <div class="space-y-4">
          <div
            v-for="row in comparisonData"
            :key="row.dimension"
            class="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden"
          >
            <!-- 维度标题行 -->
            <div class="bg-gradient-to-r from-blue-500 to-blue-600 px-6 py-3 flex items-center justify-between">
              <div class="flex items-center gap-3">
                <span class="text-white font-bold text-lg">{{ row.dimension }}</span>
                <el-tag size="small" type="info">{{ row.order }}</el-tag>
                <!-- 显示原始维度名称（如果有多个不同名称） -->
                <el-tag
                  v-if="row.originalNames && row.originalNames.length > 1"
                  size="small"
                  type="warning"
                  effect="plain"
                >
                  合并自: {{ row.originalNames.join(' / ') }}
                </el-tag>
              </div>
            </div>

            <!-- 分析内容对比区域 -->
            <div class="grid grid-cols-2 divide-x divide-gray-200">
              <div
                v-for="pa in analysis.providerAnalyses"
                :key="pa.provider"
                class="p-6"
              >
                <!-- 模型标题 -->
                <div class="flex items-center justify-between mb-3 pb-3 border-b border-gray-100">
                  <div class="flex items-center gap-2">
                    <el-tag :type="getProviderTagType(pa.provider)">
                      {{ getProviderLabel(pa.provider, pa.model) }}
                    </el-tag>
                    <span class="text-xs text-gray-400">{{ pa.duration }}ms</span>
                  </div>
                  <el-button
                    size="small"
                    text
                    @click="copyContent(row[pa.provider]?.content)"
                  >
                    <el-icon><CopyDocument /></el-icon>
                    复制
                  </el-button>
                </div>

                <!-- 分析内容 -->
                <div class="analysis-content-wrapper">
                  <div
                    v-if="row[pa.provider]"
                    class="analysis-content text-gray-700 whitespace-pre-wrap break-words leading-relaxed"
                  >
                    {{ row[pa.provider].content }}
                  </div>
                  <div v-else class="text-gray-400 italic text-sm">
                    暂无此维度的分析
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Generation Time -->
        <div class="text-center text-sm text-gray-400">
          生成时间：{{ formatDateTime(analysis.createdAt) }}
        </div>
      </div>

      <!-- 空状态 -->
      <div v-else class="text-center py-20">
        <el-empty description="暂无分析数据">
          <template #extra>
            <div class="mt-4 flex justify-center gap-3">
              <el-button @click="fetchExistingAnalysis" type="info" plain>
                查看已有分析
              </el-button>
              <el-button @click="generateAnalysis" type="primary">
                生成分析报告
              </el-button>
            </div>
          </template>
        </el-empty>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { useRoute } from 'vue-router';
import axios from 'axios';
import { ElMessage } from 'element-plus';
import {
  Document,
  Download,
  Loading,
  WarningFilled,
  Calendar,
  Trophy,
  User,
  View,
  MagicStick,
  TrendCharts,
  List,
  Memo,
  CopyDocument,
} from '@element-plus/icons-vue';

const route = useRoute();

interface AnalysisItem {
  dimension: string;
  content: string;
  order: number;
}

interface ProviderAnalysis {
  provider: string;
  model: string;
  analyzedAt: string;
  analyses: AnalysisItem[];
  rawResponse?: any;
  duration?: number;
}

interface ExamAnalysis {
  _id: string;
  examId: string;
  examName: string;
  examDate: string;
  totalScore: number;
  participantCount: number;
  providerAnalyses: ProviderAnalysis[];
  analyses: AnalysisItem[];
  createdAt: string;
  updatedAt: string;
}

const loading = ref(false);
const generating = ref(false);
const error = ref('');
const analysis = ref<ExamAnalysis | null>(null);
const selectedProvider = ref<string>('');
const viewMode = ref<'single' | 'compare'>('single');

const examId = computed(() => route.params.id as string);

// 当前选中的模型数据
const currentProviderData = computed(() => {
  if (!analysis.value || !selectedProvider.value) return null;
  return analysis.value.providerAnalyses?.find(pa => pa.provider === selectedProvider.value);
});

// 当前显示的分析结果
const currentAnalyses = computed(() => {
  if (currentProviderData.value && currentProviderData.value.analyses.length > 0) {
    return currentProviderData.value.analyses;
  }
  // 降级到 analyses 字段（兼容旧数据）
  return analysis.value?.analyses || [];
});

// 维度名称归一化映射表（处理别名和相似名称）
const normalizeDimension = (dimension: string): { normalized: string; original: string } => {
  const normalized = dimension.trim();

  // 定义归一化映射
  const mappings: Record<string, string> = {
    // 梯度相关
    '梯度结构': '梯度与结构',
    '梯度与结构': '梯度与结构',
    '结构梯度': '梯度与结构',

    // 综合性相关
    '综合性新颖性': '综合性/新颖性',
    '综合性/新颖性': '综合性/新颖性',
    '新颖性': '综合性/新颖性',

    // 其他映射可以继续添加
  };

  return {
    normalized: mappings[normalized] || normalized,
    original: dimension
  };
};

// 对比数据（双列视图）
const comparisonData = computed(() => {
  if (!analysis.value?.providerAnalyses || analysis.value.providerAnalyses.length < 2) {
    return [];
  }

  const providers = analysis.value.providerAnalyses;
  const dimensionMap = new Map<string, any>();

  // 收集并归一化所有维度
  providers.forEach(pa => {
    pa.analyses.forEach(item => {
      const { normalized, original } = normalizeDimension(item.dimension);

      if (!dimensionMap.has(normalized)) {
        dimensionMap.set(normalized, {
          dimension: normalized,
          originalNames: new Set([original]),
          order: item.order,
          providers: {}
        });
      }

      // 记录原始名称
      dimensionMap.get(normalized)!.originalNames.add(original);
      // 存储该 provider 的分析项
      dimensionMap.get(normalized)!.providers[pa.provider] = item;
    });
  });

  // 转换为数组并排序
  return Array.from(dimensionMap.values()).map(item => {
    const row: any = {
      dimension: item.dimension,
      originalNames: Array.from(item.originalNames),
      order: item.order
    };

    providers.forEach(pa => {
      row[pa.provider] = item.providers[pa.provider] || null;
    });

    return row;
  }).sort((a, b) => (a.order || 0) - (b.order || 0));
});

// 获取模型标签
const getProviderLabel = (provider: string, model?: string) => {
  const labels: Record<string, string> = {
    deepseek: 'DeepSeek',
    doubao: '豆包',
    openai: 'OpenAI',
    qwen: '通义千问',
  };
  return labels[provider] || provider.toUpperCase();
};

// 获取模型标签颜色
const getProviderTagType = (provider: string) => {
  const types: Record<string, any> = {
    deepseek: 'success',
    doubao: 'warning',
    openai: 'primary',
    qwen: 'info',
  };
  return types[provider] || 'info';
};

// 切换模型
const handleProviderChange = () => {
  console.log('Switched to provider:', selectedProvider.value);
};

// 复制内容
const copyContent = (content?: string) => {
  if (!content) return;
  navigator.clipboard.writeText(content);
  ElMessage.success('已复制分析内容');
};

// 获取已有的分析报告（不自动生成）
const fetchExistingAnalysis = async () => {
  if (!examId.value) {
    error.value = '缺少试卷 ID';
    return;
  }

  loading.value = true;
  error.value = '';

  try {
    const res = await axios.get(`/api/exams/${examId.value}/analysis`);
    analysis.value = res.data;

    // 自动选择第一个模型
    if (analysis.value?.providerAnalyses?.length) {
      selectedProvider.value = analysis.value.providerAnalyses[0].provider;
      // 如果有多个模型，自动切换到对比视图
      if (analysis.value.providerAnalyses.length >= 2) {
        viewMode.value = 'compare';
      }
    }
  } catch (err: any) {
    console.error('Failed to fetch analysis:', err);
    if (err.response?.status === 404) {
      error.value = '暂无分析报告，请先生成';
    } else {
      error.value = err.response?.data?.message || '获取分析报告失败';
    }
  } finally {
    loading.value = false;
  }
};

// 生成新的分析报告
const generateAnalysis = async () => {
  if (!examId.value) return;

  generating.value = true;
  error.value = '';

  try {
    const res = await axios.post(`/api/exams/${examId.value}/analysis/regenerate`);
    analysis.value = res.data;

    // 自动选择第一个模型
    if (analysis.value?.providerAnalyses?.length) {
      selectedProvider.value = analysis.value.providerAnalyses[0].provider;
      // 如果有多个模型，自动切换到对比视图
      if (analysis.value.providerAnalyses.length >= 2) {
        viewMode.value = 'compare';
      }
    }

    ElMessage.success('分析报告生成成功');
  } catch (err: any) {
    console.error('Failed to generate analysis:', err);
    ElMessage.error(err.response?.data?.message || '生成分析报告失败');
  } finally {
    generating.value = false;
  }
};

const exportPDF = () => {
  if (!analysis.value) {
    ElMessage.warning('暂无分析数据可导出');
    return;
  }

  // 创建专门的打印窗口
  const printWindow = window.open('', '_blank', 'width=800,height=600');
  if (!printWindow) {
    ElMessage.error('无法打开打印窗口，请检查浏览器弹窗设置');
    return;
  }

  // 构建打印内容
  const printContent = buildPrintContent();

  // 写入打印窗口
  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <title>${analysis.value.examName} - 试卷分析报告</title>
      <style>
        * {
          margin: 0;
          padding: 0;
          box-sizing: border-box;
        }

        body {
          font-family: 'Microsoft YaHei', 'SimHei', Arial, sans-serif;
          font-size: 12px;
          line-height: 1.6;
          color: #333;
          padding: 20px;
        }

        .print-header {
          text-align: center;
          margin-bottom: 20px;
          padding-bottom: 15px;
          border-bottom: 2px solid #3b82f6;
        }

        .print-header h1 {
          font-size: 20px;
          color: #1f2937;
          margin-bottom: 8px;
        }

        .print-header p {
          font-size: 14px;
          color: #6b7280;
          margin-bottom: 10px;
        }

        .print-info {
          font-size: 11px;
          color: #9ca3af;
        }

        .print-models {
          margin: 15px 0;
          padding: 10px;
          background: #f0f9ff;
          border-left: 3px solid #3b82f6;
        }

        .print-models-label {
          font-size: 11px;
          color: #6b7280;
          margin-bottom: 5px;
          font-weight: bold;
        }

        .print-models-list {
          font-size: 11px;
          color: #1f2937;
        }

        .dimension-section {
          margin-bottom: 20px;
          page-break-inside: avoid;
        }

        .dimension-header {
          background: linear-gradient(to right, #3b82f6, #2563eb);
          color: white;
          padding: 10px 15px;
          font-size: 14px;
          font-weight: bold;
        }

        .dimension-tag {
          display: inline-block;
          background: rgba(255,255,255,0.2);
          padding: 2px 8px;
          border-radius: 4px;
          font-size: 11px;
          margin-left: 8px;
        }

        .dimension-merge {
          display: inline-block;
          background: rgba(245, 158, 11, 0.3);
          padding: 2px 8px;
          border-radius: 4px;
          font-size: 10px;
          margin-left: 8px;
        }

        .provider-section {
          border: 1px solid #e5e7eb;
          border-top: none;
          padding: 12px;
          margin-bottom: 0;
        }

        .provider-section:last-child {
          border-bottom: none;
        }

        .provider-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 10px;
          padding-bottom: 8px;
          border-bottom: 1px solid #f3f4f6;
        }

        .provider-name {
          font-weight: bold;
          font-size: 12px;
        }

        .provider-name-deepseek { color: #22c55e; }
        .provider-name-doubao { color: #f59e0b; }

        .provider-time {
          font-size: 10px;
          color: #9ca3af;
        }

        .provider-content {
          font-size: 11px;
          line-height: 1.6;
          color: #4b5563;
          white-space: pre-wrap;
          word-break: break-word;
        }

        .single-item {
          margin-bottom: 15px;
          padding: 12px;
          background: #f9fafb;
          border-left: 3px solid #4472c4;
          page-break-inside: avoid;
        }

        .single-dimension {
          font-size: 13px;
          font-weight: bold;
          color: #4472c4;
          margin-bottom: 8px;
        }

        .single-content {
          font-size: 11px;
          line-height: 1.6;
          color: #3c3c3c;
          white-space: pre-wrap;
          word-break: break-word;
        }

        @media print {
          body {
            padding: 0;
          }

          .dimension-section {
            page-break-inside: avoid;
          }

          @page {
            size: A4;
            margin: 15mm;
          }
        }
      </style>
    </head>
    <body>
      ${printContent}
    </body>
    </html>
  `);

  printWindow.document.close();

  // 等待内容加载后打印
  setTimeout(() => {
    printWindow.print();
    printWindow.close();
  }, 250);

  ElMessage.success('打印窗口已打开，请选择"另存为 PDF"');
};

// 构建打印内容
const buildPrintContent = () => {
  if (!analysis.value) return '';

  const isCompare = viewMode.value === 'compare' &&
                    analysis.value.providerAnalyses &&
                    analysis.value.providerAnalyses.length >= 2;

  let html = `
    <div class="print-header">
      <h1>${analysis.value.examName}</h1>
      <p>试卷整体分析报告</p>
      <div class="print-info">
        考试日期：${formatDate(analysis.value.examDate)} |
        满分：${analysis.value.totalScore}分 |
        参考人数：${analysis.value.participantCount}人 |
        生成时间：${formatDateTime(analysis.value.createdAt)}
      </div>
    </div>
  `;

  // 模型信息
  if (isCompare) {
    html += `
      <div class="print-models">
        <div class="print-models-label">分析模型：</div>
        <div class="print-models-list">
          ${analysis.value.providerAnalyses.map(pa =>
            `${getProviderLabel(pa.provider, pa.model)} (${(pa.duration / 1000).toFixed(1)}s)`
          ).join('  |  ')}
        </div>
      </div>
    `;
  }

  // 分析内容
  if (isCompare) {
    // 对比模式
    comparisonData.value.forEach(row => {
      html += `
        <div class="dimension-section">
          <div class="dimension-header">
            ${row.dimension}
            <span class="dimension-tag">${row.order}</span>
            ${row.originalNames && row.originalNames.length > 1
              ? `<span class="dimension-merge">合并自: ${row.originalNames.join(' / ')}</span>`
              : ''}
          </div>
      `;

      analysis.value.providerAnalyses.forEach(pa => {
        const content = row[pa.provider]?.content || '暂无此维度的分析';
        html += `
          <div class="provider-section">
            <div class="provider-header">
              <span class="provider-name provider-name-${pa.provider}">
                【${getProviderLabel(pa.provider, pa.model)}】
              </span>
              <span class="provider-time">${pa.duration}ms</span>
            </div>
            <div class="provider-content">${content}</div>
          </div>
        `;
      });

      html += `</div>`;
    });
  } else {
    // 单列模式
    currentAnalyses.value.forEach(item => {
      html += `
        <div class="single-item">
          <div class="single-dimension">${item.order}. ${item.dimension}</div>
          <div class="single-content">${item.content}</div>
        </div>
      `;
    });
  }

  return html;
};

const handleRowClick = (row: AnalysisItem) => {
  navigator.clipboard.writeText(row.content);
  ElMessage.success(`已复制：${row.dimension}`);
};

const tableRowClassName = ({ rowIndex }: { rowIndex: number }) => {
  return rowIndex % 2 === 0 ? 'even-row' : 'odd-row';
};

const formatDate = (dateStr: string) => {
  const date = new Date(dateStr);
  return date.toLocaleDateString('zh-CN');
};

const formatDateTime = (dateStr: string) => {
  const date = new Date(dateStr);
  return date.toLocaleString('zh-CN');
};

// 初始时不自动获取分析，由用户主动操作
onMounted(() => {
  // 可选：自动尝试获取已有分析
  // fetchExistingAnalysis();
});
</script>

<style scoped>
.exam-analysis-report {
  display: flex;
  flex-direction: column;
}

.custom-scrollbar::-webkit-scrollbar {
  width: 6px;
}

.custom-scrollbar::-webkit-scrollbar-thumb {
  background-color: #f3f4f6;
  border-radius: 10px;
}

/* 分析内容包装器 */
.analysis-content-wrapper {
  /* 移除高度限制，完整显示内容 */
  max-height: none;
}

/* 分析内容样式 */
.analysis-content {
  line-height: 1.8;
  font-size: 14px;
  color: #4b5563;
  white-space: pre-wrap;
  word-break: break-word;
}

/* 单列表格样式 */
:deep(.el-table) {
  --el-table-border-color: #e4e7ed;
}

:deep(.even-row) {
  background-color: #ffffff;
}

:deep(.odd-row) {
  background-color: #f0f7ff;
}

:deep(.el-table__row) {
  transition: all 0.3s ease;
  cursor: pointer;
}

:deep(.el-table__row:hover) {
  background-color: #e6f0ff !important;
}

:deep(.el-table td) {
  padding: 14px 16px;
}

:deep(.el-table th) {
  padding: 14px 16px;
}

:deep(.el-table .cell) {
  line-height: 1.8;
  font-size: 14px;
}

:deep(.dimension-column .cell) {
  font-weight: 600;
  color: #374151;
}

/* 响应式布局 */
@media (max-width: 1024px) {
  .grid-cols-2 {
    grid-template-columns: 1fr;
  }

  .grid-cols-2 > div:first-child {
    border-bottom: 1px solid #e5e7eb;
    border-right: none;
  }

  .grid-cols-2 > div:not(:first-child) {
    border-top: 1px solid #e5e7eb;
    border-left: none;
  }
}
</style>
