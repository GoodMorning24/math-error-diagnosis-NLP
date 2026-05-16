<template>
  <div class="analysis-panel h-full flex flex-col bg-gray-50 rounded-lg">
    <!-- Header -->
    <div class="px-4 py-3 border-b bg-white rounded-t-lg">
      <div class="flex items-center justify-between">
        <h3 class="font-semibold">试卷分析</h3>
        <div class="flex items-center gap-2">
          <!-- 视图切换 -->
          <el-radio-group
            v-if="analysis && analysis.providerAnalyses && analysis.providerAnalyses.length > 1"
            v-model="viewMode"
            size="small"
          >
            <el-radio-button value="single">单列</el-radio-button>
            <el-radio-button value="compare">对比</el-radio-button>
          </el-radio-group>

          <!-- 模型选择器（仅单列模式显示） -->
          <el-select
            v-if="analysis && analysis.providerAnalyses && analysis.providerAnalyses.length > 0 && viewMode === 'single'"
            v-model="selectedProvider"
            placeholder="选择模型"
            size="small"
            style="width: 140px"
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
        </div>
      </div>
    </div>

    <!-- Content -->
    <div class="flex-1 overflow-y-auto p-4">
      <!-- 加载状态 -->
      <div v-if="loading || generating" class="flex items-center justify-center h-64">
        <div class="text-center">
          <el-icon class="is-loading text-4xl text-blue-600"><Loading /></el-icon>
          <p class="ml-3 text-gray-600 mt-3">
            {{ generating ? '正在调用 AI 生成分析报告...' : '加载中...' }}
          </p>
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
          <el-button @click="fetchExistingAnalysis" type="info" plain size="small">查看已有</el-button>
          <el-button @click="generateAnalysis" type="primary" plain size="small">生成新分析</el-button>
        </div>
      </div>

      <!-- 单列视图 -->
      <div v-else-if="analysis && viewMode === 'single' && currentAnalyses" class="space-y-4">
        <!-- Exam Info Card -->
        <div class="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div class="flex items-center justify-between mb-3">
            <h4 class="text-lg font-bold text-gray-900">{{ reviewName }}</h4>
            <div class="flex items-center gap-2">
              <el-tag type="info" size="small">分析报告</el-tag>
              <el-tag v-if="selectedProvider" :type="getProviderTagType(selectedProvider)" size="small">
                {{ getProviderLabel(selectedProvider, currentProviderData?.model) }}
              </el-tag>
            </div>
          </div>
          <div class="flex flex-wrap gap-3 text-xs text-gray-600">
            <div class="flex items-center gap-1">
              <el-icon><Calendar /></el-icon>
              <span>科目：{{ reviewSubject }}</span>
            </div>
            <div class="flex items-center gap-1">
              <el-icon><Document /></el-icon>
              <span>切片：{{ sliceCount }} 个</span>
            </div>
            <div v-if="currentProviderData" class="flex items-center gap-1">
              <el-icon><Timer /></el-icon>
              <span>耗时：{{ currentProviderData.duration }}ms</span>
            </div>
          </div>
        </div>

        <!-- Analysis Table -->
        <div class="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
          <el-table
            :data="currentAnalyses"
            border
            stripe
            size="small"
            :header-cell-style="{ background: '#4A90E2', color: '#fff', fontWeight: 'bold' }"
            @row-click="handleRowClick"
          >
            <el-table-column
              prop="dimension"
              label="分析维度"
              width="120"
              align="center"
            />
            <el-table-column
              prop="content"
              label="AI 评语"
              min-width="300"
            />
          </el-table>
        </div>
      </div>

      <!-- 对比视图 -->
      <div v-else-if="analysis && viewMode === 'compare' && analysis.providerAnalyses && analysis.providerAnalyses.length >= 2" class="space-y-4">
        <!-- Exam Info Card -->
        <div class="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div class="flex items-center justify-between mb-3">
            <h4 class="text-lg font-bold text-gray-900">{{ reviewName }}</h4>
            <el-tag type="info" size="small">模型对比分析</el-tag>
          </div>
          <div class="flex flex-wrap gap-3 text-xs text-gray-600">
            <div class="flex items-center gap-1">
              <el-icon><Calendar /></el-icon>
              <span>科目：{{ reviewSubject }}</span>
            </div>
            <div class="flex items-center gap-1">
              <el-icon><Document /></el-icon>
              <span>切片：{{ sliceCount }} 个</span>
            </div>
          </div>
        </div>

        <!-- 对比卡片列表 -->
        <div class="space-y-3">
          <div
            v-for="row in comparisonData"
            :key="row.dimension"
            class="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden"
          >
            <!-- 维度标题行 -->
            <div class="bg-gradient-to-r from-blue-500 to-blue-600 px-4 py-2 flex items-center justify-between">
              <div class="flex items-center gap-2">
                <span class="text-white font-bold text-sm">{{ row.dimension }}</span>
                <el-tag size="small" type="info">{{ row.order }}</el-tag>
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
                class="p-4"
              >
                <!-- 模型标题 -->
                <div class="flex items-center justify-between mb-2 pb-2 border-b border-gray-100">
                  <div class="flex items-center gap-2">
                    <el-tag :type="getProviderTagType(pa.provider)" size="small">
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
                  </el-button>
                </div>

                <!-- 分析内容 -->
                <div class="analysis-content-wrapper">
                  <div
                    v-if="row[pa.provider]"
                    class="analysis-content text-gray-700 whitespace-pre-wrap break-words leading-relaxed text-xs"
                  >
                    {{ row[pa.provider].content }}
                  </div>
                  <div v-else class="text-gray-400 italic text-xs">
                    暂无此维度的分析
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 空状态 -->
      <div v-else class="text-center py-12">
        <el-empty description="暂无分析数据" :image-size="80">
          <template #extra>
            <div class="mt-3 flex justify-center gap-2">
              <el-button @click="fetchExistingAnalysis" type="info" plain size="small">
                查看已有分析
              </el-button>
              <el-button @click="generateAnalysis" type="primary" size="small">
                生成分析报告
              </el-button>
            </div>
          </template>
        </el-empty>
      </div>
    </div>

    <!-- Footer Actions -->
    <div class="px-4 py-3 border-t bg-white rounded-b-lg">
      <div class="flex items-center justify-between">
        <div class="text-xs text-gray-500">
          <span v-if="analysis">
            置信度: {{ (analysis.confidenceScore * 100).toFixed(0) }}%
          </span>
        </div>
        <div class="flex gap-2">
          <el-button
            v-if="!analysis && !loading"
            @click="fetchExistingAnalysis"
            type="info"
            plain
            size="small"
          >
            查看已有
          </el-button>
          <el-button
            @click="generateAnalysis"
            :loading="generating"
            type="primary"
            size="small"
          >
            {{ analysis ? '重新分析' : '生成分析' }}
          </el-button>
          <el-button
            v-if="analysis"
            @click="exportPDF"
            type="success"
            plain
            size="small"
          >
            导出 PDF
          </el-button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { ElMessage } from 'element-plus';
import {
  Loading,
  WarningFilled,
  Calendar,
  Document,
  Timer,
  CopyDocument,
} from '@element-plus/icons-vue';
import { examReviewApi } from '@/api/exam-review';
import type { AnalysisResults, ReviewAnalysisItem } from '@/types/exam-review';

const props = defineProps<{
  reviewId: string;
  reviewName: string;
  reviewSubject: string;
  sliceCount: number;
}>();

const loading = ref(false);
const generating = ref(false);
const error = ref('');
const analysis = ref<AnalysisResults | null>(null);
const selectedProvider = ref<string>('');
const viewMode = ref<'single' | 'compare'>('single');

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
  // 降级到 mergedAnalysis 字段
  return analysis.value?.mergedAnalysis?.map(item => ({
    dimension: item.dimension,
    content: item.content || item.model1Content || item.model2Content || '',
    order: item.order,
  })) || [];
});

// 维度名称归一化映射表
const normalizeDimension = (dimension: string): { normalized: string; original: string } => {
  const normalized = dimension.trim();
  const mappings: Record<string, string> = {
    '梯度结构': '梯度与结构',
    '梯度与结构': '梯度与结构',
    '结构梯度': '梯度与结构',
    '综合性新颖性': '综合性/新颖性',
    '综合性/新颖性': '综合性/新颖性',
    '新颖性': '综合性/新颖性',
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

      dimensionMap.get(normalized)!.originalNames.add(original);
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
const getProviderLabel = (provider: string, _model?: string) => {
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

// 复制内容
const copyContent = (content?: string) => {
  if (!content) return;
  navigator.clipboard.writeText(content);
  ElMessage.success('已复制分析内容');
};

// 获取已有的分析报告
const fetchExistingAnalysis = async () => {
  if (!props.reviewId) {
    error.value = '缺少试卷 ID';
    return;
  }

  loading.value = true;
  error.value = '';

  try {
    const data = await examReviewApi.findOne(props.reviewId, true);
    if (data.analysisResults && data.analysisResults.providerAnalyses?.length > 0) {
      analysis.value = data.analysisResults;

      // 自动选择第一个模型
      const firstProvider = analysis.value?.providerAnalyses?.[0];
      if (firstProvider) {
        selectedProvider.value = firstProvider.provider;
        // 如果有多个模型，自动切换到对比视图
        if (analysis.value.providerAnalyses && analysis.value.providerAnalyses.length >= 2) {
          viewMode.value = 'compare';
        }
      }
    } else {
      error.value = '暂无分析报告，请先生成';
    }
  } catch (err: any) {
    console.error('Failed to fetch analysis:', err);
    error.value = err.response?.data?.message || '获取分析报告失败';
  } finally {
    loading.value = false;
  }
};

// 生成新的分析报告
const generateAnalysis = async () => {
  if (!props.reviewId) return;

  generating.value = true;
  error.value = '';

  try {
    const data = await examReviewApi.regenerateAnalysis(props.reviewId);
    if (data.analysisResults) {
      analysis.value = data.analysisResults;

      // 自动选择第一个模型
      const firstProvider = analysis.value?.providerAnalyses?.[0];
      if (firstProvider) {
        selectedProvider.value = firstProvider.provider;
        // 如果有多个模型，自动切换到对比视图
        if (analysis.value.providerAnalyses && analysis.value.providerAnalyses.length >= 2) {
          viewMode.value = 'compare';
        }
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

// 导出 PDF
const exportPDF = () => {
  if (!analysis.value) {
    ElMessage.warning('暂无分析数据可导出');
    return;
  }

  const printWindow = window.open('', '_blank', 'width=800,height=600');
  if (!printWindow) {
    ElMessage.error('无法打开打印窗口，请检查浏览器弹窗设置');
    return;
  }

  const printContent = buildPrintContent();

  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <title>${props.reviewName} - 试卷分析报告</title>
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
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
        .print-header h1 { font-size: 20px; color: #1f2937; margin-bottom: 8px; }
        .print-header p { font-size: 14px; color: #6b7280; margin-bottom: 10px; }
        .print-info { font-size: 11px; color: #9ca3af; }
        .dimension-section { margin-bottom: 20px; page-break-inside: avoid; }
        .dimension-header {
          background: linear-gradient(to right, #3b82f6, #2563eb);
          color: white;
          padding: 10px 15px;
          font-size: 14px;
          font-weight: bold;
        }
        .provider-section {
          border: 1px solid #e5e7eb;
          border-top: none;
          padding: 12px;
        }
        .provider-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 10px;
          padding-bottom: 8px;
          border-bottom: 1px solid #f3f4f6;
        }
        .provider-name { font-weight: bold; font-size: 12px; }
        .provider-name-deepseek { color: #22c55e; }
        .provider-name-doubao { color: #f59e0b; }
        .provider-time { font-size: 10px; color: #9ca3af; }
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
          body { padding: 0; }
          .dimension-section { page-break-inside: avoid; }
          @page { size: A4; margin: 15mm; }
        }
      </style>
    </head>
    <body>
      ${printContent}
    </body>
    </html>
  `);

  printWindow.document.close();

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
      <h1>${props.reviewName}</h1>
      <p>试卷整体分析报告</p>
      <div class="print-info">
        科目：${props.reviewSubject} | 切片数：${props.sliceCount} |
        置信度：${((analysis.value.confidenceScore || 0) * 100).toFixed(0)}%
      </div>
    </div>
  `;

  if (isCompare) {
    comparisonData.value.forEach(row => {
      html += `
        <div class="dimension-section">
          <div class="dimension-header">${row.dimension}</div>
      `;

      analysis.value!.providerAnalyses.forEach(pa => {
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

const handleRowClick = (row: ReviewAnalysisItem) => {
  navigator.clipboard.writeText(row.content);
  ElMessage.success(`已复制：${row.dimension}`);
};

// 初始化时自动尝试获取已有分析
watch(() => props.reviewId, (newId) => {
  if (newId) {
    fetchExistingAnalysis();
  }
}, { immediate: true });
</script>

<style scoped>
.analysis-panel {
  min-height: 0;
}

.analysis-content-wrapper {
  max-height: none;
}

.analysis-content {
  line-height: 1.6;
  font-size: 12px;
  color: #4b5563;
  white-space: pre-wrap;
  word-break: break-word;
}

:deep(.el-table) {
  --el-table-border-color: #e4e7ed;
}

:deep(.el-table__row) {
  transition: all 0.3s ease;
  cursor: pointer;
}

:deep(.el-table__row:hover) {
  background-color: #e6f0ff !important;
}

:deep(.el-table td) {
  padding: 10px 12px;
}

:deep(.el-table .cell) {
  line-height: 1.6;
  font-size: 12px;
}

@media (max-width: 1024px) {
  .grid-cols-2 {
    grid-template-columns: 1fr;
  }
}
</style>
