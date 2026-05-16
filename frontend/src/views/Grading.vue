<template>
  <div class="flex flex-col bg-gray-50/50 h-[calc(100vh-128px)] overflow-hidden overscroll-none rounded-2xl border border-gray-200/50 shadow-sm">
    <!-- Top Header - Fixed within view -->
    <div class="bg-white border-b px-6 py-3 flex-none z-20 select-text">
      <div class="max-w-[1600px] mx-auto flex items-center justify-between">
        <!-- Left: Title -->
        <div class="flex items-center gap-4 shrink-0">
          <div class="bg-indigo-600 p-1.5 rounded-lg">
            <el-icon class="text-white text-lg"><Monitor /></el-icon>
          </div>
          <div>
            <h1 class="text-lg font-black text-gray-900 tracking-tight leading-none">智能判题</h1>
            <p class="text-gray-400 text-[9px] mt-1 uppercase tracking-widest leading-none">Smart Grading</p>
          </div>
        </div>

        <!-- Center: Queue Bar (If active) -->
        <div v-if="activeBatches.length > 0" class="flex-1 mx-6 overflow-hidden">
          <div class="flex items-center gap-3 bg-indigo-50/40 px-3 py-1 rounded-2xl border border-indigo-100/50 max-w-3xl mx-auto shadow-inner">
            <el-icon class="text-indigo-600 animate-spin text-xs shrink-0"><Loading /></el-icon>
            
            <div class="flex-1 flex gap-4 overflow-x-auto no-scrollbar py-0.5">
               <div 
                v-for="batch in activeBatches" 
                :key="batch._id" 
                @click="jumpToBatch(batch)"
                class="flex items-center gap-2 bg-white/80 pl-1.5 pr-1 py-0.5 rounded-lg border border-indigo-100 shadow-sm shrink-0 cursor-pointer hover:bg-white hover:border-indigo-300 transition-all group"
               >
                  <!-- Exam Tag -->
                  <el-tag size="small" effect="dark" class="!border-none !bg-indigo-500 !px-1.5 !h-5 !text-[10px] font-bold">
                    {{ (batch.examId as any)?.name }}
                  </el-tag>
                  
                  <!-- Student Tag -->
                  <el-tooltip placement="top" :fallback-placements="['bottom']">
                    <template #content>
                      考生：{{ (batch.studentAnswerIds as any[])?.map(s => s.studentName).join(', ') }}
                    </template>
                    <el-tag size="small" type="success" effect="plain" class="!border-emerald-200 !text-emerald-700 !bg-emerald-50 !px-1.5 !h-5 !text-[10px]">
                      {{ (batch.studentAnswerIds as any[])?.length }}人
                    </el-tag>
                  </el-tooltip>

                  <!-- Models -->
                  <div class="hidden lg:flex gap-0.5">
                    <el-tag v-for="p in batch.providers" :key="p.model" size="small" type="info" class="!text-[8px] !px-1 !h-4 !leading-[14px] !bg-gray-50 opacity-60">
                      {{ p.name }}
                    </el-tag>
                  </div>

                  <!-- Progress -->
                  <span class="text-[10px] font-black text-indigo-600 ml-1">
                    {{ Math.round((batch.completedJobs / batch.totalJobs) * 100) }}%
                  </span>

                  <!-- Small Cancel -->
                  <el-button type="danger" size="small" link @click="clearQueue({ examId: (batch.examId as any)?._id })" class="!p-0.5 hover:bg-red-50">
                    <el-icon class="text-[10px]"><Close /></el-icon>
                  </el-button>
               </div>
            </div>

            <el-divider direction="vertical" class="!mx-0" />
            
            <el-button type="danger" size="small" link @click="clearQueue({})" class="font-bold text-[10px] shrink-0 px-1">
               清空
            </el-button>
          </div>
        </div>
        <div v-else class="flex-1"></div>

        <!-- Right: Actions & Selectors -->
        <div class="flex items-center gap-2 shrink-0">
          <div class="flex items-center bg-gray-100 p-1 rounded-lg">
            <el-button @click="fetchExams" circle size="small" class="!border-none !bg-transparent hover:!bg-white">
              <el-icon><Refresh /></el-icon>
            </el-button>
            <el-divider direction="vertical" class="!mx-1" />
            <el-select v-model="selectedExamId" placeholder="选择试卷" size="small" class="!w-48 !bg-transparent border-none">
              <el-option v-for="exam in exams" :key="exam._id" :label="exam.name" :value="exam._id" />
            </el-select>
            <el-divider direction="vertical" class="!mx-1" />
            <el-select 
              v-model="selectedStudentAnswerId" 
              placeholder="选择考生" 
              size="small" 
              :disabled="!selectedExamId"
              class="!w-40 !bg-transparent border-none"
            >
              <el-option v-for="answer in studentAnswers" :key="answer._id" :label="answer.studentName" :value="answer._id" />
              <template #empty>
                <div class="p-2 text-center">
                  <el-button type="primary" size="small" @click="mockAnswerDialog = true" link>创建模拟答卷</el-button>
                </div>
              </template>
            </el-select>
          </div>
        </div>
      </div>
    </div>

    <!-- Main Content Layout - Scrollable Area -->
    <div class="flex-1 min-h-0 overflow-hidden w-full flex justify-center select-text" v-if="selectedExamId">
      <div class="w-full max-w-[1600px] h-full flex gap-6 px-6 pt-4 pb-6 overflow-hidden">
        <!-- Left: Grading Area (Independent Scroll) -->
        <div 
          ref="questionListRef"
          class="flex-1 h-full overflow-y-auto pr-2 custom-scrollbar overscroll-contain"
        >
          <!-- Configuration Section -->
          <GradingConfig
            v-model="selectedModelIds"
            v-model:iterations="iterations"
            :available-models="availableModels"
            :loading="gradingInProgress"
            :progress="batchProgress"
          >
            <template #actions>
              <el-button v-if="!selectedStudentAnswerId" type="success" @click="mockAnswerDialog = true" plain>
                 生成模拟数据
              </el-button>
              <template v-else>
                <el-button 
                  type="danger" 
                  plain
                  @click="clearResults"
                  size="default"
                >
                  <el-icon class="mr-1.5"><Delete /></el-icon> 清空记录
                </el-button>
                <el-button 
                  type="primary" 
                  size="default" 
                  :loading="gradingInProgress"
                  @click="startGrading"
                  class="px-6 font-bold"
                  :disabled="selectedModelIds.length === 0"
                >
                  <el-icon class="mr-1.5"><VideoPlay /></el-icon> 开始判题
                </el-button>
              </template>
            </template>
          </GradingConfig>

          <!-- Questions List -->
          <div class="space-y-4 pb-24">
            <div v-if="!currentStudentAnswer" class="text-center py-10 text-gray-400">
              <el-icon class="text-4xl mb-2"><InfoFilled /></el-icon>
              <p>请先选择一位考生查看答题数据</p>
            </div>
            <div v-else-if="currentExam?.questions?.length === 0" class="text-center py-10 text-gray-400">
              <p>该试卷暂无题目</p>
            </div>
            <template v-else>
              <GradingQuestionItem
                v-for="question in currentExam?.questions"
                :key="question._id"
                :question="question"
                :student-answer="getStudentAnswer(question._id)"
                :grading-results="getGradingResults(question._id)"
                :history="getQuestionHistory(question.number)"
                @re-grade="reGrade"
                @grade-single="handleGradeSingle"
              />
            </template>
          </div>
        </div>

        <!-- Right: Annotation & Stats Sidebar -->
        <div class="flex-none h-full min-h-0 overflow-hidden">
          <GradingSidebar
            :exam-name="currentExam?.name"
            :questions="currentExam?.questions || []"
            :current-student-answer="currentStudentAnswer"
            :reports="studentAnswers"
            :selected-report-id="selectedStudentAnswerId"
            @select-report="id => selectedStudentAnswerId = id"
            @scroll-to-question="handleScrollToQuestion"
            class="h-full"
          />
        </div>
      </div>
    </div>

    <!-- Empty State -->
    <div v-else class="flex-1 flex items-center justify-center">
      <div
        class="text-center p-12 bg-white rounded-3xl border border-dashed border-gray-200 shadow-sm"
      >
        <el-empty description="请从右上方开始，先选择一份试卷进行操作" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed, watch, onUnmounted, nextTick } from "vue";
import { useRoute, useRouter } from "vue-router";
import axios from "axios";
import { ElMessage, ElMessageBox } from "element-plus";
import {
  Refresh,
  VideoPlay,
  InfoFilled,
  Delete,
  Loading,
  CircleClose,
  Monitor,
  Close,
} from "@element-plus/icons-vue";

// Sub-components
import GradingConfig from "../components/GradingConfig.vue";
import GradingQuestionItem from "../components/GradingQuestionItem.vue";
import GradingSidebar from "../components/GradingSidebar.vue";

// Router
const route = useRoute();
const router = useRouter();

interface ModelOption {
  id: string;
  name: string;
  provider: string;
}

const exams = ref<any[]>([]);
const studentAnswers = ref<any[]>([]);
const selectedExamId = ref("");
const selectedStudentAnswerId = ref("");
const iterations = ref(1);
const gradingInProgress = ref(false);
const activeBatchId = ref<string | null>(null);
const batchProgress = ref({ completed: 0, total: 0, failed: 0 });
const activeBatches = ref<any[]>([]);
const questionListRef = ref<HTMLElement | null>(null);

const handleScrollToQuestion = (number: number) => {
  const el = document.getElementById(`question-${number}`);
  if (el && questionListRef.value) {
    const container = questionListRef.value;
    const top = el.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop;
    container.scrollTo({ top: top - 10, behavior: 'smooth' });
  }
};

// Mock Answer State
const mockAnswerDialog = ref(false);
const mockStudentName = ref("示例考生");
const creatingMock = ref(false);

// AI History / Annotation state
const allHistory = ref<Record<number, any[]>>({});

const jumpToBatch = async (batch: any) => {
  const examId = (batch.examId as any)?._id || batch.examId;
  const students = (batch.studentAnswerIds as any[]) || [];

  if (!examId) return;

  // 1. Switch Exam
  selectedExamId.value = examId;

  // 2. Wait for students list to be fetched (lightweight summaries)
  await fetchStudentAnswerSummaries();

  // 3. Select the first student from the batch if available
  // This will trigger fetchStudentAnswerDetail via watch
  if (students.length > 0) {
    const firstStudentId = students[0]._id || students[0];
    selectedStudentAnswerId.value = firstStudentId;
  }

  ElMessage.success({
    message: `已跳转至: ${(batch.examId as any)?.name || '试卷'}`,
    duration: 1000
  });
};

const fetchActiveBatches = async () => {
  try {
    const res = await axios.get("/api/grading/active-batches");
    activeBatches.value = res.data;
  } catch (error) {
    console.error("Failed to fetch active batches", error);
  }
};

const clearQueue = async (
  filters: { examId?: string; studentAnswerId?: string; model?: string } = {}
) => {
  try {
    const isGlobal = Object.keys(filters).length === 0;
    const message = isGlobal
      ? "确定要清空后台所有正在进行的判题队列吗？这将停止所有未完成的任务。"
      : "确定要取消选中范围内的判题任务吗？";

    await ElMessageBox.confirm(message, "风险警告", {
      confirmButtonText: "确定取消",
      cancelButtonText: "取消",
      type: "error",
    });

    await axios.post("/api/grading/clear-queue", filters);
    ElMessage.success("任务已取消");
    fetchActiveBatches();
    if (isGlobal) {
      gradingInProgress.value = false;
    }
  } catch (error) {
    if (error !== "cancel") {
      console.error(error);
      ElMessage.error("操作失败");
    }
  }
};

const fetchExamHistory = async () => {
  if (!selectedExamId.value || !currentExam.value) return;

  const questions = currentExam.value.questions || [];
  if (questions.length === 0) return;

  const questionsToFetch = questions.filter((q: any) => {
    if (!q?.number || !q?._id) return false;
    const historyForQ = allHistory.value[q.number];
    const hasHistory = historyForQ && historyForQ.length > 0;
    const hasGrading = getGradingResults(q._id).length > 0;
    return !hasHistory && !hasGrading;
  });

  if (questionsToFetch.length === 0) return;

  try {
    await Promise.all(
      questionsToFetch.map(async (q: any) => {
        if (!q?.number) return;
        try {
          const hRes = await axios.get(
            `/api/exams/${selectedExamId.value}/questions/${q.number}/history`
          );
          allHistory.value[q.number] = hRes.data.history || [];
        } catch (e) {
          console.error(`Failed to fetch history for Q${q.number}`, e);
        }
      })
    );
  } catch (error) {
    console.error("Failed to fetch exam history in batch", error);
  }
};

const availableModels: ModelOption[] = [
  { id: "deepseek-chat", name: "DeepSeek-V3", provider: "deepseek" },
  { id: "doubao-seed-1-8-251228", name: "Doubao-Pro", provider: "doubao" },
  { id: "qwen-max", name: "Qwen-Max", provider: "qwen" },
  { id: "gemini-1.5-flash", name: "Gemini-1.5-Flash", provider: "gemini" },
  {
    id: "intelligent_education_solve_agent",
    name: "BigModel-Agent",
    provider: "bigmodel",
  },
];

const selectedModelIds = ref([
  "doubao-seed-1-8-251228"
]);

// Cache computed values to avoid recalculation
const currentExam = computed(() =>
  exams.value.find((e) => e._id === selectedExamId.value)
);
const currentStudentAnswer = computed(() =>
  studentAnswers.value.find((a) => a._id === selectedStudentAnswerId.value)
);

const fetchExams = async () => {
  try {
    const res = await axios.get("/api/exams");
    exams.value = res.data;
  } catch (error) {
    console.error("Failed to fetch exams", error);
    ElMessage.error("无法加载试卷列表");
  }
};

const fetchExamDetail = async (examId: string) => {
  try {
    const res = await axios.get(`/api/exams/${examId}`);
    // Update the exam in the list with full details
    const index = exams.value.findIndex(e => e._id === examId);
    if (index >= 0) {
      exams.value[index] = res.data;
    } else {
      exams.value.push(res.data);
    }
  } catch (error) {
    console.error("Failed to fetch exam detail", error);
    ElMessage.error("无法加载试卷详情");
  }
};

// Fetch lightweight student list (summary only) for an exam
const fetchStudentAnswerSummaries = async () => {
  if (!selectedExamId.value) {
    studentAnswers.value = [];
    return;
  }
  try {
    const res = await axios.get(`/api/student-answers?examId=${selectedExamId.value}&summaryOnly=true`);
    studentAnswers.value = res.data;
  } catch (error) {
    console.error("Failed to fetch student answer summaries", error);
  }
};

// Fetch full student answer details for a specific student
const fetchStudentAnswerDetail = async (studentAnswerId: string) => {
  if (!selectedExamId.value || !studentAnswerId) return;
  try {
    const res = await axios.get(`/api/student-answers?examId=${selectedExamId.value}&studentId=${studentAnswerId}`);
    // Update the specific student answer in the list with full details
    const index = studentAnswers.value.findIndex(sa => sa._id === studentAnswerId || sa.studentId === studentAnswerId);
    if (index >= 0 && res.data && res.data.length > 0) {
      studentAnswers.value[index] = res.data[0];
    }
  } catch (error) {
    console.error("Failed to fetch student answer detail", error);
  }
};

// Legacy method - kept for compatibility
const fetchStudentAnswers = async (studentIdFromQuery?: string) => {
  if (!selectedExamId.value) {
    studentAnswers.value = [];
    return;
  }
  try {
    let url = `/api/student-answers?examId=${selectedExamId.value}`;
    if (studentIdFromQuery) {
      url += `&studentId=${studentIdFromQuery}`;
    }
    const res = await axios.get(url);
    studentAnswers.value = res.data;
  } catch (error) {
    console.error("Failed to fetch student answers", error);
  }
};

const createMockAnswer = async () => {
  if (!currentExam.value) return;
  creatingMock.value = true;
  try {
    const mockData = {
      examId: currentExam.value._id,
      studentId: "STU_" + Date.now(),
      studentName: mockStudentName.value,
      answers: currentExam.value.questions.map((q: any) => ({
        questionId: q._id,
        content:
          q.type === "choice"
            ? "C"
            : "这是模拟的学生解答内容，包含了公式如 $x^2 + y^2 = r^2$ 的详细推导过程。",
      })),
    };

    const res = await axios.post("/api/student-answers", mockData);
    ElMessage.success("模拟考生答卷生成并导入成功");
    mockAnswerDialog.value = false;
    // Refresh summaries first, then select the new answer
    await fetchStudentAnswerSummaries();
    selectedStudentAnswerId.value = res.data._id;
  } catch (error) {
    console.error(error);
    ElMessage.error("模拟数据生成失败");
  } finally {
    creatingMock.value = false;
  }
};

const startGrading = async () => {
  if (!selectedStudentAnswerId.value || selectedModelIds.value.length === 0) {
    ElMessage.warning('请选择考生答卷和至少一个模型');
    return;
  }

  gradingInProgress.value = true;
  try {
    const providers = selectedModelIds.value
      .map((id) => {
        const model = availableModels.find((m) => m.id === id);
        return model ? { name: model.provider, model: model.id } : null;
      })
      .filter((p): p is { name: string; model: string } => p !== null);

    const res = await axios.post("/api/grading/batch-start", {
      examId: selectedExamId.value,
      studentAnswerIds: [selectedStudentAnswerId.value],
      providers,
      iterations: iterations.value
    });

    activeBatchId.value = res.data._id;
    ElMessage.success('智能判题队列已启动，正在后台处理中');
    
    startPollingProgress();
  } catch (error) {
    console.error(error);
    ElMessage.error('智能判题任务启动失败');
    gradingInProgress.value = false;
  }
};

const handleGradeSingle = async (questionId: string) => {
  if (!selectedStudentAnswerId.value || selectedModelIds.value.length === 0) {
    ElMessage.warning('请确保已选择考生及至少一个模型');
    return;
  }

  try {
    const providers = selectedModelIds.value
      .map((id) => {
        const model = availableModels.find((m) => m.id === id);
        return model ? { name: model.provider, model: model.id } : null;
      })
      .filter((p): p is { name: string; model: string } => p !== null);

    // 针对单题发起判题任务
    const res = await axios.post('/api/grading/start', {
      answerId: selectedStudentAnswerId.value,
      questionIds: [questionId],
      providers,
      iterations: 1 // 单题重试通常不需要稳定性测试
    });

    ElMessage.success('该题判题任务已提交');
    
    // 如果返回了 batch 信息，则启动轮询
    if (res.data && res.data._id) {
      activeBatchId.value = res.data._id;
      startPollingProgress();
    } else {
      // 兼容逻辑
      setTimeout(refreshResults, 3000);
    }
    
    fetchActiveBatches();
  } catch (error) {
    console.error(error);
    ElMessage.error('单题判题启动失败');
  }
};

let pollInterval: any = null;

const startPollingProgress = () => {
  if (pollInterval) clearInterval(pollInterval);

  pollInterval = setInterval(async () => {
    if (!activeBatchId.value) return;

    try {
      const res = await axios.get(
        `/api/grading/batch-status/${activeBatchId.value}`
      );
      const batch = res.data;

      batchProgress.value = {
        completed: batch.completedJobs,
        total: batch.totalJobs,
        failed: batch.failedJobs,
      };

      if (batch.status === "completed" || batch.status === "failed") {
        clearInterval(pollInterval);
        gradingInProgress.value = false;
        activeBatchId.value = null;
        ElMessage.success("判题批次处理完成");
        await refreshResults();
        // Jump to error analysis page
        if (batch.status === "completed" && selectedStudentAnswerId.value) {
          setTimeout(() => {
            router.push(`/analysis/${selectedStudentAnswerId.value}`);
          }, 1000);
        }
      } else {
        await refreshResults();
      }
    } catch (error) {
      console.error("Failed to poll progress", error);
    }
  }, 3000);
};

const reGrade = async (questionId: string, provider: string, model: string) => {
  try {
    await axios.post("/api/grading/re-grade", {
      answerId: selectedStudentAnswerId.value,
      questionId,
      provider,
      model,
    });
    ElMessage.success("已触发重新判题");
    setTimeout(refreshResults, 3000);
  } catch (error) {
    console.error(error);
    ElMessage.error("重新判题失败");
  }
};

const clearResults = async () => {
  if (!selectedStudentAnswerId.value) return;

  try {
    await ElMessageBox.confirm(
      "确定要清空当前考生的所有 AI 判题记录吗？此操作不可撤销。",
      "警告",
      {
        confirmButtonText: "确定清空",
        cancelButtonText: "取消",
        type: "warning",
        confirmButtonClass: "el-button--danger",
      }
    );

    await axios.post("/api/grading/clear-results", {
      answerId: selectedStudentAnswerId.value,
    });

    ElMessage.success("已清空判题记录");
    await refreshResults();
  } catch (error) {
    if (error !== "cancel") {
      console.error(error);
      ElMessage.error("清空失败");
    }
  }
};

const refreshResults = async () => {
  if (!selectedExamId.value) return;
  try {
    // If a student is selected, refresh their detail; otherwise refresh summaries
    if (selectedStudentAnswerId.value) {
      const studentIdToFetch = currentStudentAnswer.value?.studentId || selectedStudentAnswerId.value;
      await fetchStudentAnswerDetail(studentIdToFetch);
    } else {
      await fetchStudentAnswerSummaries();
    }
    await fetchExamHistory();
  } catch (error) {
    console.error("Failed to refresh results", error);
  }
};

const getStudentAnswer = (questionId: string) => {
  return currentStudentAnswer.value?.answers?.find(
    (a: any) => a.questionId === questionId
  );
};

const getGradingResults = (questionId: string) => {
  const answer = getStudentAnswer(questionId);
  return answer ? answer.gradingResults : [];
};

const getQuestionHistory = (qNum: number) => {
  return allHistory.value[qNum] || [];
};

onMounted(async () => {
  await fetchExams();
  fetchActiveBatches();

  // Handle URL query parameters for auto-selection
  const queryExamId = route.query.examId as string;
  const queryStudentId = route.query.studentId as string;

  if (queryExamId) {
    await nextTick();

    const examExists = exams.value.some(e => e._id === queryExamId);
    if (examExists) {
      // Fetch full exam details including questions
      await fetchExamDetail(queryExamId);

      // Set the exam ID (triggers fetchStudentAnswers via watch)
      selectedExamId.value = queryExamId;

      // Wait for student answers to load
      await new Promise<void>((resolve) => {
        const unwatch = watch(
          studentAnswers,
          (newVal) => {
            if (newVal) {
              unwatch();
              resolve();
            }
          },
          { immediate: false }
        );
        setTimeout(() => { unwatch(); resolve(); }, 3000);
      });

      // Select student if provided
      if (queryStudentId) {
        const studentAnswer = studentAnswers.value.find(
          sa => sa.studentId === queryStudentId || sa._id === queryStudentId
        );
        if (studentAnswer) {
          selectedStudentAnswerId.value = studentAnswer._id;
        } else {
          ElMessage.warning('未找到指定的学生答卷，该学生可能尚未上传答卷');
        }
      }
    } else {
      ElMessage.error('URL 中的试卷 ID 不存在');
    }
  }

  const timer = setInterval(() => {
    if (selectedExamId.value && !gradingInProgress.value) refreshResults();
    fetchActiveBatches();
  }, 15000);

  onUnmounted(() => {
    clearInterval(timer);
    if (pollInterval) clearInterval(pollInterval);
  });
});

watch(selectedExamId, async (newId) => {
  if (newId) {
    // Fetch full exam details if not already loaded
    const exam = exams.value.find(e => e._id === newId);
    if (!exam?.questions || exam.questions.length === 0) {
      await fetchExamDetail(newId);
    }
    // Load lightweight student summaries first
    await fetchStudentAnswerSummaries();
    fetchExamHistory();
    selectedStudentAnswerId.value = "";
    allHistory.value = {};
    // Update URL query parameter
    router.replace({
      query: { ...route.query, examId: newId, studentId: undefined }
    });
  }
});

// Sync selected student to URL and load detail if needed
watch(selectedStudentAnswerId, async (newId) => {
  if (newId && selectedExamId.value) {
    const studentAnswer = studentAnswers.value.find(sa => sa._id === newId);
    if (studentAnswer) {
      // Update URL
      router.replace({
        query: {
          ...route.query,
          examId: selectedExamId.value,
          studentId: studentAnswer.studentId || studentAnswer._id
        }
      });

      // Load full detail if not already loaded (check if answers array exists)
      if (!studentAnswer.answers || studentAnswer.answers.length === 0) {
        await fetchStudentAnswerDetail(studentAnswer.studentId);
      }
    }
  }
});
</script>

<style scoped>
.custom-scrollbar::-webkit-scrollbar {
  width: 6px;
}
.custom-scrollbar::-webkit-scrollbar-thumb {
  background-color: #f3f4f6;
  border-radius: 10px;
}
.no-scrollbar::-webkit-scrollbar {
  display: none;
}
.no-scrollbar {
  -ms-overflow-style: none;
  scrollbar-width: none;
}
</style>
