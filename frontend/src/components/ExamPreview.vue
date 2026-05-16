<template>
  <div class="exam-preview-container bg-gray-100 min-h-screen py-6 px-4">
    <div
      class="exam-preview-wrapper mx-auto flex gap-4"
      v-if="examData"
    >
      <!-- Left: Exam Content -->
      <div class="exam-content flex-1 bg-white shadow-xl rounded-lg p-8 min-w-0">
        <!-- Header Actions -->
        <div class="flex justify-between items-center mb-3 no-print">
          <div class="flex items-center space-x-2">
            <el-switch
              v-model="showAnnotations"
              active-text="AI批注"
              inactive-text="仅试卷"
              @change="handleToggleAnnotations"
              size="small"
            />
          </div>
          <div class="flex items-center space-x-2">
            <el-button
              type="info"
              @click="handleShowSummaryDialog"
              :loading="loadingAllHistory"
            >
              <el-icon class="mr-1"><DocumentCopy /></el-icon>
              AI 批注汇总
            </el-button>
            <el-button
              type="success"
              @click="saveChanges"
              :loading="saving"
              size="default"
            >
              <el-icon class="mr-1"><Checked /></el-icon> 保存试卷修改
            </el-button>
          </div>
        </div>

        <!-- Exam Header -->
        <header class="text-center border-b border-gray-200 pb-6 mb-8">
          <h1 class="text-2xl font-serif font-bold text-gray-900">
            {{ examData.name }}
          </h1>
          <div
            class="flex justify-center items-center space-x-6 mt-4 text-gray-600 text-sm"
          >
            <div class="flex items-center">
              <span class="text-gray-400 mr-1">科目:</span>{{ examData.subject }}
            </div>
            <div class="flex items-center">
              <span class="text-gray-400 mr-1">年级:</span>{{ examData.grade }}
            </div>
            <div class="flex items-center">
              <span class="text-gray-400 mr-1">总分:</span
              >{{ examData.totalScore }}分
            </div>
          </div>
        </header>

        <!-- Questions List -->
        <QuestionList
          :questions="filteredQuestions"
          :current-number="currentAnnotationQuestion?.number"
          :annotations="questionAnnotations"
          :exam-id="examId"
          @update:score="handleUpdateScore"
          @edit="handleEditQuestion"
          @toggle-annotation="handleToggleQuestionAnnotation"
          @refresh-ai="handleRefreshAI"
          @re-recognize="handleReRecognize"
          @analyze-difficulty="handleAnalyzeDifficulty"
          @analyze-extension="handleAnalyzeExtension"
          @sync-to-bank="handleSyncToBank"
          @edit-answer="handleEditAnswer"
        />
      </div>

      <!-- Right: Annotation Panel -->
      <AIAnnotationPanel
        v-if="showAnnotations"
        :exam-id="examId"
        :current-question="currentAnnotationQuestion"
        :all-questions="examData.questions"
        :annotations="questionAnnotations"
        :available-models="availableAIModels"
        :history-loading="loadingQuestionHistory"
        :history-results="currentHistoryResults"
        @close="closeAnnotationPanel"
        @select-question="handleSelectQuestion"
        @solve-question="handleSolveQuestion"
        @apply-answer="handleApplyAnswer"
        @retry="handleRetry"
        @delete="handleDelete"
        @delete-history="handleDeleteHistory"
      />
    </div>

    <!-- Summary Dialog -->
    <el-dialog
      v-model="summaryDialogVisible"
      title="AI 批注汇总"
      width="95%"
      top="5vh"
      :close-on-click-modal="false"
      destroy-on-close
      class="summary-dialog"
      :close-on-press-escape="false"
    >
      <div style="height: 75vh; display: flex;">
        <AISummaryDialog
          v-if="summaryDialogVisible"
          :exam-id="examId"
          :questions="examData.questions"
          :all-questions-history="allQuestionsHistory"
          :selected-question="selectedSummaryQuestion"
          :loading-all-history="loadingAllHistory"
          @select-question="selectedSummaryQuestion = $event"
          @refresh="loadAllHistory"
          @close="summaryDialogVisible = false"
        />
      </div>
    </el-dialog>

    <!-- Edit Question Dialog -->
    <el-dialog v-model="editQuestionDialog" title="编辑题目" width="600px" destroy-on-close>
      <el-form v-if="editingQuestion" :model="editingQuestion" label-width="100px">
        <el-form-item label="题号">
          <el-input-number v-model="editingQuestion.number" :controls="false" />
        </el-form-item>
        <el-form-item label="题目类型">
          <el-select v-model="editingQuestion.type" placeholder="请选择题目类型" style="width: 100%">
            <el-option label="单选题" value="choice" />
            <el-option label="多选题" value="multiple_choice" />
            <el-option label="填空题" value="fill" />
            <el-option label="解答题" value="essay" />
            <el-option label="计算题" value="calculation" />
          </el-select>
        </el-form-item>
        <el-form-item label="分值">
          <el-input-number v-model="editingQuestion.maxScore" :min="0" />
        </el-form-item>
        <el-form-item label="题目内容">
          <el-input v-model="editingQuestion.content" type="textarea" :rows="4" />
        </el-form-item>
        <el-form-item label="标准答案">
          <el-input v-model="editingQuestion.standardAnswer" type="textarea" :rows="2" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="editingQuestion.remark" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editQuestionDialog = false">取消</el-button>
        <el-button type="primary" @click="handleSaveQuestionEdit" :loading="savingQuestion">确定</el-button>
      </template>
    </el-dialog>

    <!-- Edit Answer Dialog -->
    <el-dialog v-model="editAnswerDialog" title="编辑标准答案" width="500px" destroy-on-close>
      <el-form v-if="editingAnswerQuestion" label-width="80px">
        <el-form-item label="题目">
          <div class="text-sm text-gray-600">第 {{ editingAnswerQuestion.number }} 题</div>
        </el-form-item>
        <el-form-item label="答案">
          <el-input
            v-model="tempAnswer"
            type="textarea"
            :rows="4"
            placeholder="请输入标准答案..."
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editAnswerDialog = false">取消</el-button>
        <el-button type="primary" @click="handleSaveAnswer">确定</el-button>
      </template>
    </el-dialog>

    <!-- Difficulty Analysis Dialog -->
    <DifficultyAnalysisDialog
      v-model:visible="difficultyDialogVisible"
      :question="analyzingQuestion"
      :loading="analyzingDifficulty"
      :analysis="currentDifficultyAnalysis"
      @analyze="handleAnalyzeDifficulty"
    />

    <!-- Extension Info Dialog -->
    <ExtensionInfoDialog
      v-model:visible="extensionDialogVisible"
      :question="analyzingQuestion"
      :loading="analyzingExtension"
      :extension="currentExtensionInfo"
      @analyze="handleAnalyzeExtension"
      @ai-analyze="handleAIAnalyzeExtension"
      @save="handleSaveExtension"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { DocumentCopy, Checked } from '@element-plus/icons-vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import axios from 'axios';
import QuestionList from './exam-preview/QuestionList.vue';
import AIAnnotationPanel from './exam-preview/AIAnnotationPanel.vue';
import DifficultyAnalysisDialog from './exam-preview/DifficultyAnalysisDialog.vue';
import ExtensionInfoDialog from './exam-preview/ExtensionInfoDialog.vue';
import AISummaryDialog from '@/components/shared/AISummaryDialog.vue';
import type { Question } from '@/shared/types';
import type { QuestionAnnotation, AIModel } from '@/types/ai';
import type { DifficultyAnalysis, QuestionExtensionInfo } from '@/types/extension';
import { AI_MODEL_REGISTRY } from '@/utils/model-registry';
import { useAIModel } from '@/composables/useAIModel';
import { useQuestionRecognition } from '@/composables/useQuestionRecognition';
import { useQuestionAnalysis } from '@/composables/useQuestionAnalysis';

// Props
const props = defineProps<{
  exam: any;
  questionNumber?: number;
  selectedModels?: string[];
  includeImage?: boolean;
}>();

const emit = defineEmits<{
  'update:exam': [exam: any];
  'saved': [exam: any];
}>();

// Computed
const examData = computed(() => props.exam);
const examId = computed(() => examData.value?._id);

// Composables
const { solveQuestion: aiSolveQuestion } = useAIModel(examId);
const { reRecognizeQuestion, recognitionError } = useQuestionRecognition(examId);
const { analyzeDifficulty, analyzeExtension, saveExtension } = useQuestionAnalysis(examId);

// UI State
const showAnnotations = ref(true);
const saving = ref(false);
const savingQuestion = ref(false);
const loadingAllHistory = ref(false);
const loadingQuestionHistory = ref(false);

// Dialog States
const summaryDialogVisible = ref(false);
const editQuestionDialog = ref(false);
const editAnswerDialog = ref(false);
const difficultyDialogVisible = ref(false);
const extensionDialogVisible = ref(false);

// Current editing states
const currentAnnotationQuestion = ref<Question | null>(null);
const editingQuestion = ref<Question | null>(null);
const editingAnswerQuestion = ref<Question | null>(null);
const analyzingQuestion = ref<Question | null>(null);
const selectedSummaryQuestion = ref<number | null>(null);
const tempAnswer = ref('');

// Analysis states
const analyzingDifficulty = ref(false);
const analyzingExtension = ref(false);
const currentDifficultyAnalysis = ref<DifficultyAnalysis | null>(null);
const currentExtensionInfo = ref<QuestionExtensionInfo | null>(null);

// History states
const allQuestionsHistory = ref<Record<number, QuestionAnnotation>>({});
const currentHistoryResults = ref<any[]>([]);

// Per-question annotation data
const questionAnnotations = ref<Record<number, QuestionAnnotation>>({});

// Available AI Models
const availableAIModels = computed<AIModel[]>(() => AI_MODEL_REGISTRY);

// Filtered questions
const filteredQuestions = computed(() => {
  if (!examData.value || !examData.value.questions) return [];
  if (props.questionNumber) {
    return examData.value.questions.filter((q: Question) => q.number === props.questionNumber);
  }
  return examData.value.questions;
});

/**
 * Get or create annotation for a question
 */
function getAnnotation(questionNumber: number): QuestionAnnotation {
  if (!questionAnnotations.value[questionNumber]) {
    questionAnnotations.value[questionNumber] = {
      questionNumber,
      expanded: false,
      loading: false,
      singleModelLoading: false,
      retryingProviders: [],
      results: [],
    };
  }
  return questionAnnotations.value[questionNumber];
}

/**
 * Handle toggle annotations
 */
function handleToggleAnnotations(value: boolean) {
  if (!value) {
    currentAnnotationQuestion.value = null;
    Object.keys(questionAnnotations.value).forEach(key => {
      const annotation = questionAnnotations.value[Number(key)];
      if (annotation) annotation.expanded = false;
    });
  }
}

/**
 * Handle toggle question annotation
 */
async function handleToggleQuestionAnnotation(question: Question) {
  const annotation = getAnnotation(question.number);

  // Close previous annotation
  Object.keys(questionAnnotations.value).forEach(key => {
    if (Number(key) !== question.number) {
      const annotation = questionAnnotations.value[Number(key)];
      if (annotation) annotation.expanded = false;
    }
  });

  annotation.expanded = !annotation.expanded;

  if (annotation.expanded) {
    currentAnnotationQuestion.value = question;

    // Load history if not loaded yet
    if (!annotation.historyList || annotation.historyList.length === 0) {
      await fetchAnnotationHistory(question);
    }

    // Scroll question into view
    setTimeout(() => {
      const el = document.getElementById(`question-${question.number}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 100);
  } else {
    currentAnnotationQuestion.value = null;
  }
}

/**
 * Fetch annotation history for a question
 */
async function fetchAnnotationHistory(question: Question) {
  const annotation = getAnnotation(question.number);
  annotation.loading = true;

  try {
    const res = await axios.get(
      `/api/exams/${examId.value}/questions/${question.number}/history`
    );
    console.log(`[History] Question ${question.number}:`, res.data);

    annotation.historyList = res.data.history || [];
    annotation.historyStats = res.data.agreementStats || [];

    // Use latest results as current results
    if (annotation.historyList && annotation.historyList.length > 0) {
      const latestByProvider = new Map<string, any>();
      annotation.historyList.forEach((h: any) => {
        if (!latestByProvider.has(h.provider) || new Date(h.createdAt) > new Date(latestByProvider.get(h.provider).createdAt)) {
          latestByProvider.set(h.provider, h);
        }
      });
      annotation.results = Array.from(latestByProvider.values());
      console.log(`[History] Question ${question.number} results:`, annotation.results);
    } else {
      annotation.results = [];
    }
  } catch (error) {
    console.error("Fetch history failed", error);
    annotation.results = [];
  } finally {
    annotation.loading = false;
  }
}

/**
 * Handle solve question with AI
 */
async function handleSolveQuestion(question: Question, provider: string) {
  const annotation = getAnnotation(question.number);
  annotation.singleModelLoading = true;

  // Create placeholder result
  const tempResult = {
    provider,
    success: true,
    answer: '',
    reasoning: '',
    isStreaming: true,
  };

  // Remove existing result from same provider
  annotation.results = annotation.results.filter(r => r.provider !== provider);
  annotation.results.push(tempResult);

  try {
    await new Promise<void>((resolve, reject) => {
      const eventSource = aiSolveQuestion(
        question,
        provider,
        (chunk, prov) => {
          // Update reasoning during streaming
          const result = annotation.results.find(r => r.provider === prov);
          if (result) {
            result.reasoning += chunk;
          }
        },
        (result) => {
          // Complete
          annotation.singleModelLoading = false;
          const idx = annotation.results.findIndex(r => r.provider === provider);
          if (idx !== -1) {
            annotation.results[idx] = result;
          }
          ElMessage.success(`${provider} 解答生成完成`);
          fetchAnnotationHistory(question);
          resolve();
        },
        (error) => {
          // Error
          annotation.singleModelLoading = false;
          const idx = annotation.results.findIndex(r => r.provider === provider);
          if (idx !== -1) {
            annotation.results[idx] = {
              provider,
              success: false,
              error,
            };
          }
          reject(error);
        }
      );

      // Store for cleanup if needed
      annotation.eventSource = eventSource;
    });
  } catch (error: any) {
    ElMessage.error(`生成失败: ${error.message || error}`);
  }
}

/**
 * Handle refresh AI results for a question
 */
async function handleRefreshAI(question: Question) {
  const providers = props.selectedModels || ['deepseek', 'doubao', 'bigmodel'];
  const annotation = getAnnotation(question.number);
  annotation.loading = true;
  annotation.results = [];

  try {
    await Promise.all(
      providers.map(provider => handleSolveQuestion(question, provider))
    );
  } finally {
    annotation.loading = false;
  }
}

/**
 * Handle select question from navigator
 */
function handleSelectQuestion(questionNumber: number) {
  const question = examData.value.questions.find((q: Question) => q.number === questionNumber);
  if (question) {
    handleToggleQuestionAnnotation(question);
  }
}

/**
 * Handle close annotation panel
 */
function closeAnnotationPanel() {
  if (currentAnnotationQuestion.value) {
    const annotation = getAnnotation(currentAnnotationQuestion.value.number);
    annotation.expanded = false;
  }
  currentAnnotationQuestion.value = null;
}

/**
 * Handle apply answer
 */
async function handleApplyAnswer(question: Question, answer: string) {
  question.standardAnswer = answer;

  try {
    await axios.put(`/api/exams/${examId.value}`, examData.value);
    ElMessage.success("已采纳 AI 答案并自动保存");
    emit("saved", examData.value);
  } catch (error) {
    console.error(error);
    ElMessage.error("自动保存失败");
  }
}

/**
 * Handle retry failed generation
 */
function handleRetry(provider: string) {
  if (!currentAnnotationQuestion.value) return;
  handleSolveQuestion(currentAnnotationQuestion.value, provider);
}

/**
 * Handle delete solution
 */
async function handleDelete(provider: string) {
  try {
    await ElMessageBox.confirm('确定删除此解答记录吗?', '确认删除', {
      type: 'warning',
    });

    const annotation = getAnnotation(currentAnnotationQuestion.value!.number);
    annotation.results = annotation.results.filter(r => r.provider !== provider);

    ElMessage.success("已删除");
  } catch {
    // User cancelled
  }
}

/**
 * Handle delete history record
 */
async function handleDeleteHistory(provider: string, timestamp: number) {
  try {
    await ElMessageBox.confirm('确定删除此历史记录吗?', '确认删除', {
      type: 'warning',
    });

    const annotation = getAnnotation(currentAnnotationQuestion.value!.number);
    if (annotation.historyList) {
      annotation.historyList = annotation.historyList.filter(
        (h: any) => !(h.provider === provider && new Date(h.createdAt).getTime() === timestamp)
      );
    }

    currentHistoryResults.value = annotation.historyList || [];
    ElMessage.success("已删除");
  } catch {
    // User cancelled
  }
}

/**
 * Handle update question score
 */
function handleUpdateScore(question: Question, score: number) {
  question.maxScore = score;
}

/**
 * Handle edit question
 */
function handleEditQuestion(question: Question) {
  editingQuestion.value = { ...question };
  editQuestionDialog.value = true;
}

/**
 * Handle save question edit
 */
async function handleSaveQuestionEdit() {
  if (!editingQuestion.value || !examData.value?._id) return;

  savingQuestion.value = true;
  try {
    const questionIndex = examData.value.questions.findIndex(
      (q: Question) => q.number === editingQuestion.value!.number
    );

    if (questionIndex !== -1) {
      Object.assign(examData.value.questions[questionIndex], {
        number: editingQuestion.value.number,
        type: editingQuestion.value.type,
        maxScore: editingQuestion.value.maxScore,
        content: editingQuestion.value.content,
        standardAnswer: editingQuestion.value.standardAnswer,
        remark: editingQuestion.value.remark,
      });
    }

    await axios.put(`/api/exams/${examId.value}`, examData.value);
    ElMessage.success("题目修改已保存");
    editQuestionDialog.value = false;
    emit("saved", examData.value);

    // Clear annotation cache
    if (questionAnnotations.value[editingQuestion.value.number]) {
      delete questionAnnotations.value[editingQuestion.value.number];
    }
  } catch (error) {
    console.error(error);
    ElMessage.error("保存失败");
  } finally {
    savingQuestion.value = false;
  }
}

/**
 * Handle edit answer
 */
function handleEditAnswer(question: Question) {
  editingAnswerQuestion.value = question;
  tempAnswer.value = question.standardAnswer || '';
  editAnswerDialog.value = true;
}

/**
 * Handle save answer
 */
async function handleSaveAnswer() {
  if (!editingAnswerQuestion.value) return;

  editingAnswerQuestion.value.standardAnswer = tempAnswer.value;

  try {
    await axios.put(`/api/exams/${examId.value}`, examData.value);
    ElMessage.success("标准答案已保存");
    editAnswerDialog.value = false;
    emit("saved", examData.value);
  } catch (error) {
    console.error(error);
    ElMessage.error("保存失败");
  }
}

/**
 * Handle re-recognize question
 * Note: The actual recognition is handled by QuestionCard's useQuestionRecognition composable
 * This function is kept for compatibility but may be called from QuestionList
 */
async function handleReRecognize(question: Question) {
  // The re-recognition is now handled within QuestionCard component
  // This is a no-op function kept for event compatibility
  console.log('handleReRecognize called for question', question.number);
}

/**
 * Handle analyze difficulty
 */
async function handleAnalyzeDifficulty(question?: Question) {
  if (question) analyzingQuestion.value = question;
  if (!analyzingQuestion.value) return;

  analyzingDifficulty.value = true;
  difficultyDialogVisible.value = true;

  try {
    const result = await analyzeDifficulty(analyzingQuestion.value);
    if (result) {
      currentDifficultyAnalysis.value = result;
    }
  } catch (error: any) {
    ElMessage.error(error.message || "难度分析失败");
  } finally {
    analyzingDifficulty.value = false;
  }
}

/**
 * Handle analyze extension
 */
async function handleAnalyzeExtension(question?: Question) {
  if (question) analyzingQuestion.value = question;
  if (!analyzingQuestion.value) return;

  analyzingExtension.value = true;
  extensionDialogVisible.value = true;

  try {
    const result = await analyzeExtension(analyzingQuestion.value);
    if (result) {
      currentExtensionInfo.value = result;
    }
  } catch (error: any) {
    ElMessage.error(error.message || "拓展信息分析失败");
  } finally {
    analyzingExtension.value = false;
  }
}

/**
 * Handle AI analyze extension
 */
async function handleAIAnalyzeExtension() {
  if (!analyzingQuestion.value) return;
  await handleAnalyzeExtension(analyzingQuestion.value);
}

/**
 * Handle save extension
 */
async function handleSaveExtension(extension: QuestionExtensionInfo) {
  if (!analyzingQuestion.value) return;

  analyzingExtension.value = true;
  try {
    const success = await saveExtension(analyzingQuestion.value, extension);
    if (success) {
      ElMessage.success("拓展信息已保存");
      extensionDialogVisible.value = false;
    }
  } finally {
    analyzingExtension.value = false;
  }
}

/**
 * Handle sync to bank
 */
async function handleSyncToBank(question: Question) {
  try {
    await ElMessageBox.confirm(
      `确定将第 ${question.number} 题同步到题库吗?`,
      '确认同步',
      { type: 'info' }
    );

    const latestSolution = questionAnnotations.value[question.number]?.results?.[0];

    const payload = {
      content: question.content,
      type: question.type,
      answer: question.standardAnswer || (latestSolution?.answer || ''),
      analysis: latestSolution?.reasoning || '',
      knowledgePoints: question.knowledgePoints?.map((kp: any) => kp._id || kp) || [],
      difficulty: question.difficulty || 3,
      source: {
        year: new Date().getFullYear(),
        region: '试卷同步',
        school: examData.value.name
      }
    };

    await axios.post('/api/bank-questions', payload);
    ElMessage.success('成功同步到题库');
  } catch (error: any) {
    if (error !== 'cancel') {
      console.error(error);
      ElMessage.error('同步失败');
    }
  }
}

/**
 * Save changes
 */
async function saveChanges() {
  if (!examData.value?._id) return;

  saving.value = true;
  try {
    const totalScore = examData.value.questions.reduce(
      (sum: number, q: Question) => sum + (q.maxScore || 0),
      0
    );
    const dataToSave = { ...examData.value, totalScore };

    await axios.put(`/api/exams/${examId.value}`, dataToSave);
    ElMessage.success("试卷修改已成功保存");
    emit("saved", dataToSave);
  } catch (error) {
    console.error(error);
    ElMessage.error("保存失败");
  } finally {
    saving.value = false;
  }
}

/**
 * Load all history for summary dialog
 */
async function loadAllHistory() {
  loadingAllHistory.value = true;
  console.log('[loadAllHistory] Starting to load history for all questions');
  try {
    const promises = examData.value.questions.map(async (q: Question) => {
      const annotation = getAnnotation(q.number);
      await fetchAnnotationHistory(q);
      allQuestionsHistory.value[q.number] = annotation;
    });
    await Promise.all(promises);
    console.log('[loadAllHistory] All questions loaded:', allQuestionsHistory.value);
  } finally {
    loadingAllHistory.value = false;
  }
}

/**
 * Handle show summary dialog - load history first
 */
async function handleShowSummaryDialog() {
  await loadAllHistory();
  // Auto-select first question if none selected
  if (!selectedSummaryQuestion.value && examData.value?.questions?.length > 0) {
    selectedSummaryQuestion.value = examData.value.questions[0].number;
  }
  summaryDialogVisible.value = true;
}

// Initialize on mount
onMounted(async () => {
  // Preload history counts if needed
  if (props.questionNumber) {
    const question = examData.value.questions.find((q: Question) => q.number === props.questionNumber);
    if (question) {
      await fetchAnnotationHistory(question);
    }
  }
});
</script>

<style scoped>
.exam-preview-container {
  font-family: system-ui, -apple-system, sans-serif;
}

.exam-preview-wrapper {
  max-width: 1400px;
}

.exam-content {
  min-height: 500px;
}

/* Responsive */
@media (max-width: 1280px) {
  .exam-preview-wrapper {
    flex-direction: column;
  }
}

/* Scrollbar styling */
:deep(.overflow-y-auto::-webkit-scrollbar) {
  width: 4px;
}

:deep(.overflow-y-auto::-webkit-scrollbar-track) {
  background: #f1f1f1;
  border-radius: 2px;
}

:deep(.overflow-y-auto::-webkit-scrollbar-thumb) {
  background: #d1d5db;
  border-radius: 2px;
}

:deep(.overflow-y-auto::-webkit-scrollbar-thumb:hover) {
  background: #9ca3af;
}
</style>
