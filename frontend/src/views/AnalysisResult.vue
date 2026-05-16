<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import {
  analysisApi,
  type AnalysisProgressResponse,
  type AnalysisResultsResponse,
  type QuestionDiagnosis,
} from '../api/analysis';

const route = useRoute();
const router = useRouter();

const studentAnswerId = route.params.studentAnswerId as string;

const progress = ref<AnalysisProgressResponse | null>(null);
const results = ref<AnalysisResultsResponse | null>(null);
const loading = ref(true);
const error = ref('');
let pollTimer: ReturnType<typeof setInterval> | null = null;

const progressPercent = computed(() => {
  if (!progress.value || !progress.value.totalQuestions) return 0;
  return Math.round(
    (progress.value.completedQuestions / progress.value.totalQuestions) * 100,
  );
});

const statusIcon = (status: string) => {
  switch (status) {
    case 'done':
      return '✅';
    case 'analyzing':
      return '🔄';
    default:
      return '⏳';
  }
};

const statusLabel = (status: string) => {
  switch (status) {
    case 'done':
      return '已分析';
    case 'analyzing':
      return '分析中';
    default:
      return '等待中';
  }
};

const confidenceTagType = (level: string) => {
  switch (level) {
    case '确诊':
      return 'danger';
    case '疑似':
      return 'warning';
    case '存疑':
      return 'info';
    default:
      return 'info';
  }
};

const routingPathLabel = (path: string) => {
  switch (path) {
    case 'direct_DO_AO':
      return '直通(Rule1)';
    case 'strong_BK':
      return '强信号(Rule2)';
    case 'standard_backward':
      return '标准倒退诊断(Rule3)';
    case 'precheck_empty':
      return '空答检测';
    default:
      return path;
  }
};

const expandedCards = ref<Set<number>>(new Set());

const toggleExpand = (qNum: number) => {
  if (expandedCards.value.has(qNum)) {
    expandedCards.value.delete(qNum);
  } else {
    expandedCards.value.add(qNum);
  }
};

const isExpanded = (qNum: number) => expandedCards.value.has(qNum);

const goToMistakeBook = () => {
  if (results.value) {
    // Find student ID from route query or results
    const studentId = route.query.studentId as string;
    if (studentId) {
      router.push(`/students/${studentId}/mistakes`);
    } else {
      ElMessage.warning('无法跳转到错题本：缺少学生ID');
    }
  }
};

const startPolling = () => {
  pollTimer = setInterval(async () => {
    try {
      const data = await analysisApi.getProgress(studentAnswerId);
      progress.value = data;

      if (data.status === 'done') {
        stopPolling();
        // Fetch results
        try {
          const res = await analysisApi.getResults(studentAnswerId);
          results.value = res;
          loading.value = false;
        } catch (err: any) {
          error.value = err.message || '获取分析结果失败';
          loading.value = false;
        }
      } else if (data.status === 'error') {
        stopPolling();
        error.value = data.error || '分析失败';
        loading.value = false;
      }
    } catch (err: any) {
      console.error('Poll failed:', err);
    }
  }, 2000);
};

const stopPolling = () => {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
};

const retry = () => {
  error.value = '';
  loading.value = true;
  startPolling();
};

onMounted(async () => {
  try {
    // Check if already done
    const progressData = await analysisApi.getProgress(studentAnswerId);
    progress.value = progressData;

    if (progressData.status === 'done') {
      const res = await analysisApi.getResults(studentAnswerId);
      results.value = res;
      loading.value = false;
    } else if (progressData.status === 'error') {
      error.value = progressData.error || '分析失败';
      loading.value = false;
    } else {
      // Start polling
      startPolling();
    }
  } catch (err: any) {
    error.value = err.message || '初始化失败';
    loading.value = false;
  }
});

onUnmounted(() => {
  stopPolling();
});

const opTypeLabel = (op: string) => {
  const map: Record<string, string> = {
    C1: '代数变形', C2: '数值计算', C3: '方程求解',
    C4: '等价转化', C5: '逻辑分支', C6: '函数性质', C7: '选项排除',
  };
  return map[op] || op;
};

const gridLabelName = (label: string) => {
  const map: Record<string, string> = {
    'D×O': '审题失误', 'A×O': '态度问题', 'B×O': '考试倦怠',
    'B×K': '知识空白', 'B×L': '知识薄弱',
    'C×O': '计算失误', 'C×L': '逻辑错误',
    'S-Select': '策略选择', '未确定': '未确定', '时间不足': '时间不足',
  };
  return map[label] || label;
};

const fmt = (label: string, value: string) =>
  `<div class="diag-line"><strong class="diag-label">${label}：</strong>${value}</div>`;

const formatDiagnosisHtml = (detail: Record<string, any> | undefined) => {
  if (!detail) return '<span class="text-gray-400">暂无详细诊断说明</span>';

  const inner = detail.detail || detail;
  const parts: string[] = [];
  const label = inner.label || detail.grid_label || '';

  // Rule 1 direct path
  if (inner.rule === 'Rule 1') {
    parts.push(fmt('判定方式', '尖子生直通诊断（Rule 1）'));
    parts.push(fmt('错因分类', `${gridLabelName(label)}（${label}）`));
    if (label === 'D×O') {
      parts.push(fmt('诊断依据', '学生答案与正确答案在答题卡上相邻，判定为涂错答题卡'));
    } else if (label === 'A×O') {
      parts.push(fmt('诊断依据', '非相邻选项且同类知识点有做对记录，判定为态度或专注问题'));
    } else if (label === 'B×O') {
      parts.push(fmt('诊断依据', '同类知识点全部做对，判定为考试倦怠或偶然失误'));
    }
    return parts.join('');
  }

  // Rule 2 strong signal
  if (inner.signal && inner.knowledge_point) {
    parts.push(fmt('判定方式', '强信号直通（Rule 2）'));
    parts.push(fmt('错因分类', `${gridLabelName(label)}（${label}）`));
    parts.push(fmt('触发条件', `${inner.signal}（知识点：${inner.knowledge_point}）`));
    if (inner.history) {
      parts.push(fmt('历史统计', `共错 ${inner.history.wrong || 0} 次`));
    }
    return parts.join('');
  }

  // B×L pending
  if (inner.note && inner.note.includes('仲裁')) {
    return fmt('待确认', inner.note);
  }

  // 未确定 / 时间不足
  if (inner.note) {
    return `<div class="diag-line">${inner.note}</div>`;
  }

  // C-stage
  if (inner.divergence_operation_type) {
    parts.push(fmt('错误类型', `${opTypeLabel(inner.divergence_operation_type)}（${inner.divergence_operation_type}）`));
  }
  if (inner.divergence_step_index !== undefined) {
    parts.push(fmt('出错步骤', `第 ${inner.divergence_step_index + 1} 步`));
  }
  if (inner.plausibility_score !== undefined) {
    parts.push(fmt('路径可信度', `${(inner.plausibility_score * 100).toFixed(0)}%`));
  }
  if (inner.steps && inner.steps.length > 0) {
    parts.push(fmt('错误路径', inner.steps.join(' → ')));
  }
  // B-stage B×K
  if (inner.signal_match) {
    parts.push(fmt('命中信号', JSON.stringify(inner.signal_match)));
  }
  if (inner.first_step_content) {
    parts.push(fmt('第一步内容', inner.first_step_content));
  }
  if (inner.depth) {
    parts.push(fmt('知识深度', inner.depth));
  }

  return parts.length > 0 ? parts.join('') : `<div class="diag-line">${JSON.stringify(detail)}</div>`;
};

const trailStageLabel = (stage: string) => {
  const labels: Record<string, string> = {
    D: 'D环节(审题错误)',
    C: 'C环节(计算错误)',
    B: 'B环节(知识错误)',
    B_Reverse: 'B环节(反向排查)',
    fallback: 'A环节(未确定)',
  };
  return labels[stage] || stage;
};
</script>

<template>
  <div class="analysis-result-page">
    <!-- Loading state -->
    <div v-if="loading && !progress" class="loading-container">
      <el-icon class="is-loading" :size="32">
        <component is="Loading" />
      </el-icon>
      <p>正在初始化…</p>
    </div>

    <!-- Error state -->
    <div v-else-if="error" class="error-container">
      <el-result icon="error" title="分析失败">
        <template #sub-title>{{ error }}</template>
        <template #extra>
          <el-button type="primary" @click="retry">重试</el-button>
          <el-button @click="router.back()">返回</el-button>
        </template>
      </el-result>
    </div>

    <!-- Progress stage -->
    <div
      v-else-if="progress && progress.status !== 'done' && progress.status !== 'error'"
      class="progress-container"
    >
      <div class="progress-header">
        <h2>正在分析错因…</h2>
        <p class="progress-subtitle">AI 正在逐题诊断错误原因，请耐心等待</p>
      </div>

      <div class="progress-bar-wrapper">
        <el-progress
          :percentage="progressPercent"
          :stroke-width="12"
          :show-text="true"
        >
          <template #default="{ percentage }">
            <span class="progress-text">{{ percentage }}%</span>
          </template>
        </el-progress>
        <p class="progress-count">
          {{ progress.completedQuestions }} / {{ progress.totalQuestions }} 题已完成
        </p>
      </div>

      <!-- Per-question status list -->
      <div class="question-status-list">
        <div
          v-for="(qStatus, qNum) in progress.questionStatus"
          :key="qNum"
          class="question-status-item"
          :class="qStatus.status"
        >
          <span class="status-icon">{{ statusIcon(qStatus.status) }}</span>
          <span class="status-label">第{{ qNum }}题</span>
          <span class="status-badge">{{ statusLabel(qStatus.status) }}</span>
        </div>
      </div>
    </div>

    <!-- Results stage -->
    <div v-else-if="results" class="results-container">
      <!-- Summary bar -->
      <div class="summary-bar">
        <div class="summary-left">
          <h2>{{ results.examName }}</h2>
          <span class="summary-badge">
            错题 {{ results.wrongCount }} / {{ results.totalQuestions }}
          </span>
        </div>
        <div class="summary-right">
          <el-tag type="danger">确诊 {{ results.confirmedCount }} 题</el-tag>
          <el-tag type="warning">疑似 {{ results.suspectedCount }} 题</el-tag>
          <el-tag type="info">存疑 {{ results.uncertainCount }} 题</el-tag>
          <el-button type="primary" link @click="goToMistakeBook">
            查看全部错题本 →
          </el-button>
        </div>
      </div>

      <!-- Question cards -->
      <div class="question-cards">
        <el-card
          v-for="q in results.questions"
          :key="q.questionNumber"
          class="question-card"
          shadow="hover"
        >
          <template #header>
            <div class="card-header">
              <div class="card-header-left">
                <span class="question-number">第{{ q.questionNumber }}题</span>
                <el-tag
                  v-for="kp in q.knowledgePoints"
                  :key="kp"
                  size="small"
                  type="info"
                  class="kp-tag"
                >
                  {{ kp }}
                </el-tag>
              </div>
              <div class="card-header-right">
                <el-tag v-if="q.gridLabel" size="large" effect="dark">
                  {{ q.gridLabel }}
                </el-tag>
                <el-tag
                  v-if="q.confidenceLevel"
                  :type="confidenceTagType(q.confidenceLevel)"
                  size="large"
                >
                  {{ q.confidenceLevel }} ({{ (q.confidence * 100).toFixed(0) }}%)
                </el-tag>
              </div>
            </div>
          </template>

          <div class="card-answer-row">
            <span class="answer-label">你的答案：</span>
            <span class="answer-value wrong">{{ q.studentAnswer || '未作答' }}</span>
            <span class="answer-divider">|</span>
            <span class="answer-label">正确答案：</span>
            <span class="answer-value correct">{{ q.correctAnswer }}</span>
          </div>

          <div class="card-path-row">
            <span class="path-label">诊断路径：</span>
            <el-tag size="small" effect="plain">
              {{ routingPathLabel(q.routingPath) }}
            </el-tag>
          </div>

          <div class="card-diagnosis-text" v-html="formatDiagnosisHtml(q.diagnosisDetail)" />

          <!-- Expand toggle -->
          <div class="card-expand-toggle">
            <el-button
              text
              type="primary"
              @click="toggleExpand(q.questionNumber)"
            >
              {{ isExpanded(q.questionNumber) ? '收起详情 ▲' : '展开详情 ▼' }}
            </el-button>
          </div>

          <!-- Expanded detail -->
          <div v-if="isExpanded(q.questionNumber)" class="card-detail">
            <!-- Confidence breakdown -->
            <div v-if="q.confidenceBreakdown && q.confidenceBreakdown.c_base !== undefined" class="detail-section">
              <h4>置信度分解</h4>
              <div class="breakdown-list">
                <div class="breakdown-row">
                  <span class="breakdown-label">基础置信度</span>
                  <span class="breakdown-value">{{ (q.confidenceBreakdown.c_base * 100).toFixed(0) }}%</span>
                  <span class="breakdown-hint">（{{ q.gridLabel }} · {{ gridLabelName(q.gridLabel) }}）</span>
                </div>
                <div v-for="item in q.confidenceBreakdown.w_e_items" :key="'e-' + item.name" class="breakdown-row positive">
                  <span class="breakdown-label">正面证据</span>
                  <span class="breakdown-value">{{ item.weight > 0 ? '+' : '' }}{{ (item.weight * 100).toFixed(0) }}%</span>
                  <span class="breakdown-hint">{{ item.name }}</span>
                </div>
                <div v-for="item in q.confidenceBreakdown.w_c_items" :key="'c-' + item.name" class="breakdown-row negative">
                  <span class="breakdown-label">反面证据</span>
                  <span class="breakdown-value">−{{ (item.weight * 100).toFixed(0) }}%</span>
                  <span class="breakdown-hint">{{ item.name }}</span>
                </div>
                <div v-if="q.confidenceBreakdown.w_level" class="breakdown-row" :class="q.confidenceBreakdown.w_level > 0 ? 'positive' : 'negative'">
                  <span class="breakdown-label">层次修正</span>
                  <span class="breakdown-value">{{ q.confidenceBreakdown.w_level > 0 ? '+' : '' }}{{ (q.confidenceBreakdown.w_level * 100).toFixed(0) }}%</span>
                  <span class="breakdown-hint">（学生层次 × 题目难度）</span>
                </div>
                <div class="breakdown-row final">
                  <span class="breakdown-label">最终置信度</span>
                  <span class="breakdown-value">{{ (q.confidence * 100).toFixed(0) }}%</span>
                  <span class="breakdown-hint">（{{ q.confidenceLevel }}）</span>
                </div>
              </div>
            </div>

            <!-- Diagnostic trail -->
            <div v-if="q.diagnosticTrail && q.diagnosticTrail.length > 0" class="detail-section">
              <h4>诊断轨迹</h4>
              <div
                v-for="(entry, index) in q.diagnosticTrail"
                :key="index"
                class="trail-entry"
              >
                <div class="trail-stage">
                  <el-tag size="small" type="primary">
                    {{ trailStageLabel(entry.stage) }}
                  </el-tag>
                </div>
                <div v-if="entry.candidates && entry.candidates.length > 0" class="trail-candidates">
                  <div
                    v-for="cand in entry.candidates"
                    :key="cand.grid_label"
                    class="candidate-item"
                  >
                    <span class="candidate-label">{{ cand.grid_label }}</span>
                    <span class="candidate-conf">
                      ({{ typeof cand.confidence === 'number' ? (cand.confidence * 100).toFixed(0) + '%' : cand.confidence }})
                    </span>
                    <span v-if="cand.reasoning" class="candidate-reason">
                      - {{ cand.reasoning }}
                    </span>
                  </div>
                </div>
                <div v-else class="trail-skipped">跳过</div>
              </div>
            </div>
          </div>
        </el-card>
      </div>
    </div>
  </div>
</template>

<style scoped>
.analysis-result-page {
  max-width: 900px;
  margin: 0 auto;
  padding: 24px;
}

.loading-container,
.error-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 400px;
}

/* Progress */
.progress-header {
  text-align: center;
  margin-bottom: 32px;
}
.progress-header h2 {
  font-size: 24px;
  font-weight: 700;
  color: #303133;
  margin-bottom: 8px;
}
.progress-subtitle {
  color: #909399;
  font-size: 14px;
}
.progress-bar-wrapper {
  max-width: 500px;
  margin: 0 auto 32px;
}
.progress-text {
  font-size: 18px;
  font-weight: 700;
  color: #409eff;
}
.progress-count {
  text-align: center;
  margin-top: 8px;
  color: #606266;
}

.question-status-list {
  max-width: 500px;
  margin: 0 auto;
}
.question-status-item {
  display: flex;
  align-items: center;
  padding: 8px 12px;
  border-radius: 8px;
  margin-bottom: 6px;
  background: #f5f7fa;
}
.question-status-item.analyzing {
  background: #ecf5ff;
  border: 1px solid #b3d8ff;
}
.question-status-item.done {
  background: #f0f9eb;
}
.status-icon {
  margin-right: 8px;
}
.status-label {
  flex: 1;
  font-weight: 500;
}
.status-badge {
  font-size: 12px;
  color: #909399;
}

/* Results */
.summary-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 20px;
  background: #fff;
  border-radius: 12px;
  margin-bottom: 20px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
  flex-wrap: wrap;
  gap: 12px;
}
.summary-left {
  display: flex;
  align-items: center;
  gap: 12px;
}
.summary-left h2 {
  font-size: 18px;
  font-weight: 700;
  margin: 0;
}
.summary-badge {
  background: #fef0f0;
  color: #f56c6c;
  padding: 2px 10px;
  border-radius: 12px;
  font-size: 13px;
  font-weight: 600;
}
.summary-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

/* Question cards */
.question-cards {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.question-card {
  border-radius: 12px;
}
.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.card-header-left {
  display: flex;
  align-items: center;
  gap: 8px;
}
.card-header-right {
  display: flex;
  align-items: center;
  gap: 8px;
}
.question-number {
  font-weight: 700;
  font-size: 16px;
}
.kp-tag {
  opacity: 0.7;
}

.card-answer-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
  font-size: 14px;
}
.answer-label {
  color: #909399;
}
.answer-value.wrong {
  color: #f56c6c;
  font-weight: 600;
}
.answer-value.correct {
  color: #67c23a;
  font-weight: 600;
}
.answer-divider {
  color: #dcdfe6;
}

.card-path-row {
  margin-bottom: 10px;
}
.path-label {
  color: #909399;
  font-size: 13px;
  margin-right: 6px;
}

.card-diagnosis-text {
  margin-bottom: 8px;
}
.card-diagnosis-text :deep(.diag-line) {
  color: #606266;
  font-size: 14px;
  line-height: 1.8;
}
.card-diagnosis-text :deep(.diag-label) {
  color: #303133;
  font-weight: 600;
}

.card-expand-toggle {
  text-align: center;
}

.card-detail {
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid #ebeef5;
}
.detail-section {
  margin-bottom: 16px;
}
.detail-section h4 {
  font-size: 14px;
  font-weight: 600;
  color: #303133;
  margin-bottom: 8px;
}
.breakdown-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.breakdown-row {
  display: flex;
  align-items: center;
  padding: 6px 10px;
  background: #f5f7fa;
  border-radius: 6px;
  font-size: 13px;
}
.breakdown-row.positive {
  background: #f0f9eb;
}
.breakdown-row.negative {
  background: #fef0f0;
}
.breakdown-row.final {
  background: #ecf5ff;
  border: 1px solid #b3d8ff;
}
.breakdown-row .breakdown-label {
  font-weight: 600;
  color: #303133;
  min-width: 80px;
}
.breakdown-row .breakdown-value {
  font-weight: 700;
  color: #409eff;
  min-width: 50px;
  margin: 0 8px;
}
.breakdown-row.positive .breakdown-value { color: #67c23a; }
.breakdown-row.negative .breakdown-value { color: #f56c6c; }
.breakdown-row.final .breakdown-value { color: #409eff; font-size: 15px; }
.breakdown-row .breakdown-hint {
  color: #909399;
  font-size: 12px;
}

.trail-entry {
  margin-bottom: 10px;
  padding: 8px 12px;
  background: #fafafa;
  border-radius: 8px;
}
.trail-stage {
  margin-bottom: 6px;
}
.trail-candidates {
  padding-left: 8px;
}
.candidate-item {
  padding: 3px 0;
  font-size: 13px;
  color: #606266;
}
.candidate-label {
  font-weight: 600;
  color: #303133;
}
.candidate-conf {
  color: #909399;
}
.candidate-reason {
  color: #a0a4ab;
  font-style: italic;
}
.trail-skipped {
  font-size: 12px;
  color: #c0c4cc;
  padding-left: 8px;
}
</style>
