<template>
  <div class="max-w-7xl  h-[90vh] flex flex-col">
    <div class="flex justify-between items-center mb-6">
      <div>
        <h1 class="text-3xl font-bold text-gray-900">答卷识别上传</h1>
        <p class="text-gray-500 mt-2">上传学生答题卡，AI 智能识别答案</p>
      </div>
    </div>
    <!-- Step Indicator -->
    <StepIndicator :current-step="currentStep" @change="goToStep" />

    <!-- Step 1: Student Selection -->
    <div v-if="currentStep === 1" class="flex-1 flex flex-col overflow-hidden">
      <StudentSelector
        :auto-focus-student-id="urlStudentId"
        @select="handleStudentSelect"
      />
    </div>

    <!-- Step 2: Exam Selection -->
    <div v-else-if="currentStep === 2" class="flex-1 flex flex-col overflow-hidden" style="min-height: 0;">
      <ExamSelector
        v-if="selectedStudent"
        :student="selectedStudent"
        @select="handleExamSelect"
        @back="currentStep = 1"
        @reupload="handleReupload"
      />
    </div>
    <!-- Step 3: Upload & Recognition -->
    <div v-else-if="currentStep === 3" class="flex-1 flex flex-col overflow-hidden">
      <!-- Breadcrumb -->
      <div
        class="bg-gray-50 p-3 rounded-lg mb-4 flex items-center gap-2 text-sm"
      >
        <span class="font-medium">{{ selectedStudent?.name }}</span>
        <el-icon><ArrowRight /></el-icon>
        <span>{{ selectedExam?.name }}</span>
        <el-button class="ml-auto" size="small" @click="currentStep = 2"
          >返回选择考试</el-button
        >
      </div>

      <!-- Original Upload Content -->
      <div class="h-[calc(100%-300px)] overflow-auto">
        <!-- Step 0: Exam & Student Selection (Legacy) -->
        <el-card shadow="never" class="mb-4">
          <el-form :inline="true" class="flex flex-wrap gap-4">
            <el-form-item label="当前试卷" class="w-90">
              <el-select
                v-model="selectedExamId"
                placeholder="选择试卷"
                class="w-80"
                @change="handleExamChange"
                disabled
              >
                <el-option
                  v-for="exam in exams"
                  :key="exam._id"
                  :label="exam.name"
                  :value="exam._id"
                />
              </el-select>
            </el-form-item>
          </el-form>
        </el-card>
        <div class="flex flex-col lg:flex-row gap-8">
          <!-- Left Sidebar: Current Student Info -->
          <div class="w-full lg:w-80 flex-shrink-0">
            <el-card shadow="never">
              <template #header>
                <div class="flex justify-between items-center">
                  <span>当前学生</span>
                  <el-button size="small" @click="currentStep = 1">
                    更换学生
                  </el-button>
                </div>
              </template>

              <div class="flex items-center gap-4">
                <el-avatar :size="56" class="bg-indigo-600 text-white text-xl">
                  {{ selectedStudent?.name?.charAt(0) }}
                </el-avatar>
                <div>
                  <div class="font-bold text-gray-900">{{ selectedStudent?.name }}</div>
                  <div class="text-sm text-gray-500">
                    {{ selectedStudent?.grade }} {{ selectedStudent?.class }}
                  </div>
                  <div class="text-xs text-gray-400">
                    学号: {{ selectedStudent?.studentNumber }}
                  </div>
                </div>
              </div>

              <el-divider />

              <div class="flex items-center justify-between">
                <span class="text-sm text-gray-500">上传状态</span>
                <el-tag
                  :type="submittedStudentIds.has(selectedStudentId) ? 'success' : 'info'"
                  size="small"
                >
                  {{ submittedStudentIds.has(selectedStudentId) ? '已上传' : '未上传' }}
                </el-tag>
              </div>
            </el-card>
          </div>

          <!-- Right Content: Workspace -->
          <div class="flex-1 min-w-0" v-if="selectedStudentId">
            <div class="space-y-8">
              <!-- Step 1: Editor / Upload -->
              <el-card shadow="never" class="overflow-hidden">
                <template #header>
                  <div class="flex justify-between items-center">
                    <div class="flex items-center gap-4">
                      <span>1. 答题卡区域划分</span>
                      <el-switch
                        v-model="useTemplateMode"
                        active-text="使用预设模板"
                        inactive-text="手动框选"
                        :disabled="!examDetail?.templateConfig"
                        @change="handleModeChange"
                      />
                    </div>
                    <div v-if="currentScanImage && !useTemplateMode">
                      <el-button
                        type="primary"
                        plain
                        size="small"
                        @click="triggerFileInput"
                        >更换图片</el-button
                      >
                      <el-button
                        type="danger"
                        plain
                        size="small"
                        @click="resetEditor"
                        >重置</el-button
                      >
                    </div>
                  </div>
                </template>

                <!-- Template Mode UI -->
                <div v-if="useTemplateMode" class="p-6">
                  <div v-if="examDetail?.templateConfig" class="space-y-6">
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div
                        v-for="(page, pIdx) in examDetail.templateConfig.pages"
                        :key="pIdx"
                        class="border rounded-lg p-4 bg-gray-50 flex flex-col"
                      >
                        <div class="flex justify-between items-center mb-3">
                          <span class="font-bold text-gray-700"
                            >第 {{ Number(pIdx) + 1 }} 页 (共
                            {{ page.regions.length }} 个区域)</span
                          >
                          <el-tag
                            v-if="uploadedPages[Number(pIdx)]?.file"
                            type="success"
                            size="small"
                            >已上传</el-tag
                          >
                        </div>

                        <div
                          class="flex-1 min-h-[200px] flex items-center justify-center border-2 border-dashed border-gray-300 rounded bg-white relative overflow-hidden group"
                        >
                          <template v-if="uploadedPages[Number(pIdx)]?.url">
                            <img
                              :src="uploadedPages[Number(pIdx)]!.url"
                              class="max-w-full max-h-[300px] object-contain"
                            />
                            <div
                              class="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2"
                            >
                              <el-button
                                type="primary"
                                size="small"
                                @click="triggerPageUpload(Number(pIdx))"
                                >更换</el-button
                              >
                              <el-button
                                type="danger"
                                size="small"
                                @click="clearPage(Number(pIdx))"
                                >移除</el-button
                              >
                            </div>
                          </template>
                          <template v-else>
                            <div
                              class="text-center cursor-pointer p-8 w-full"
                              @click="triggerPageUpload(Number(pIdx))"
                            >
                              <el-icon class="text-4xl text-gray-300 mb-2"
                                ><Picture
                              /></el-icon>
                              <p class="text-xs text-gray-400">
                                点击上传此页扫描件
                              </p>
                            </div>
                          </template>
                        </div>
                      </div>
                    </div>

                    <div class="flex flex-col items-center pt-4 space-y-4">
                      <div
                        v-if="isProcessing"
                        class="w-full max-w-md space-y-4"
                      >
                        <div class="space-y-1">
                          <div
                            class="flex justify-between text-xs text-gray-500"
                          >
                            <span>切图与拼合进度</span>
                            <span>{{ cropProgress }}%</span>
                          </div>
                          <el-progress
                            :percentage="cropProgress"
                            :status="cropProgress === 100 ? 'success' : ''"
                            :stroke-width="10"
                          />
                        </div>
                        <div class="space-y-1">
                          <div
                            class="flex justify-between text-xs text-gray-500"
                          >
                            <span>AI 智能识别进度</span>
                            <span>{{ recognizeProgress }}%</span>
                          </div>
                          <el-progress
                            :percentage="recognizeProgress"
                            :status="recognizeProgress === 100 ? 'success' : ''"
                            :stroke-width="10"
                            color="#6366f1"
                          />
                        </div>
                      </div>

                      <el-button
                        v-else
                        type="success"
                        size="large"
                        class="w-64 font-bold h-12 shadow-lg hover:shadow-xl transition-all"
                        :disabled="!isAllPagesUploaded"
                        @click="processTemplateSlices"
                      >
                        <el-icon class="mr-2"><MagicStick /></el-icon>
                        自动切图并识别
                      </el-button>
                    </div>
                  </div>
                  <div v-else class="py-12 text-center text-gray-400">
                    <el-icon class="text-4xl mb-2"><Grid /></el-icon>
                    <p class="italic mb-4">该试卷尚未设置答题卡模板</p>
                    <el-button type="primary" @click="goToTemplateSetting">
                      立即前往设置模板
                    </el-button>
                  </div>
                </div>

                <!-- Initial Upload State (Manual Mode) -->
                <div v-else-if="!currentScanImage" class="py-12">
                  <el-upload
                    class="upload-demo"
                    drag
                    action="#"
                    :auto-upload="false"
                    :on-change="handleFileChange"
                    :show-file-list="false"
                    accept="image/*"
                  >
                    <el-icon class="el-icon--upload"><UploadFilled /></el-icon>
                    <div class="el-upload__text">
                      拖拽或点击上传整页答题卡扫描件
                    </div>
                  </el-upload>
                </div>

                <!-- Editor Workspace -->
                <div
                  v-else
                  class="flex flex-col lg:flex-row h-[700px] border-t"
                >
                  <!-- Canvas (Left) -->
                  <div class="flex-1 bg-gray-900 relative overflow-hidden">
                    <div
                      class="absolute top-4 left-1/2 -translate-x-1/2 z-20 flex gap-2"
                    >
                      <div
                        class="bg-gray-800/90 text-white px-4 py-2 rounded-full shadow text-xs backdrop-blur border border-gray-600"
                      >
                        操作指引: 1. 拖拽框选区域 -> 2. 在右侧选择类型并确认 ->
                        3. 重复直到完成 -> 4. 提交识别
                      </div>
                    </div>
                    <SmartBoard
                      ref="boardRef"
                      :image-src="currentScanImage"
                      :regions="tempRegions"
                      :active-id="activeRegionId"
                      :mode="boardMode"
                      @add="handleRegionAdd"
                      @select="activeRegionId = $event"
                    />
                  </div>

                  <!-- Controls (Right) -->
                  <div class="w-80 bg-white border-l flex flex-col z-10">
                    <!-- New Slice Form -->
                    <div
                      v-if="activeRegionId"
                      class="p-4 border-b bg-indigo-50/50"
                    >
                      <div class="text-sm font-bold text-gray-900 mb-3">
                        配置选中区域
                      </div>
                      <el-form label-position="top" size="small">
                        <el-form-item label="区域类型">
                          <el-select v-model="currentSliceType" class="w-full">
                            <el-option label="批量单选" value="batch_single" />
                            <el-option label="批量多选" value="batch_multi" />
                            <el-option label="批量填空" value="batch_fill" />
                            <el-option label="批量解答" value="batch_essay" />
                            <el-option
                              label="单题-单选"
                              value="single_choice"
                            />
                            <el-option
                              label="单题-多选"
                              value="multiple_choice"
                            />
                            <el-option label="单题-填空" value="single_fill" />
                            <el-option label="单题-解答" value="single_essay" />
                          </el-select>
                        </el-form-item>
                        <el-form-item label="对应题号">
                          <el-input
                            v-model="currentSliceQNum"
                            placeholder="例如: 1-5 或 9"
                          />
                          <div class="text-[10px] text-gray-400 mt-1">
                            单选/多选支持范围(1-5)或逗号分隔(1,3,5)
                          </div>
                        </el-form-item>
                        <el-button
                          type="primary"
                          class="w-full mt-2"
                          @click="confirmManualSlice"
                        >
                          确认并添加
                        </el-button>
                      </el-form>
                    </div>
                    <div
                      v-else
                      class="p-8 text-center text-gray-400 text-xs italic"
                    >
                      请在左侧图中拖拽框选题目区域
                    </div>

                    <!-- List of Slices -->
                    <div class="flex-1 overflow-y-auto p-4 space-y-3">
                      <div
                        v-if="slices.length === 0"
                        class="text-center text-gray-400 text-xs py-10"
                      >
                        暂无已确认区域
                      </div>
                      <div
                        v-for="(slice, index) in slices"
                        :key="slice.id"
                        class="relative group border rounded-lg bg-white shadow-sm overflow-hidden flex flex-col"
                      >
                        <div class="h-24 bg-gray-100 relative">
                          <img
                            :src="slice.url"
                            class="w-full h-full object-contain"
                          />
                          <div class="absolute top-1 right-1">
                            <el-button
                              type="danger"
                              circle
                              size="small"
                              @click="removeSlice(index)"
                              ><el-icon><Close /></el-icon
                            ></el-button>
                          </div>
                        </div>
                        <div class="p-2 border-t">
                          <div class="flex items-center justify-between mb-1">
                            <el-tag
                              size="small"
                              effect="dark"
                              :type="getTypeTag(slice.type).type"
                              >{{ getTypeTag(slice.type).label }}</el-tag
                            >
                            <span class="font-bold text-gray-700"
                              >题 {{ slice.questionNumbers }}</span
                            >
                          </div>
                        </div>
                      </div>
                    </div>

                    <!-- Submit Action -->
                    <div class="p-4 border-t bg-gray-50">
                      <div
                        class="flex justify-between items-center text-xs text-gray-500 mb-2"
                      >
                        <span>已就绪 {{ slices.length }} 个区域</span>
                      </div>
                      <el-button
                        type="success"
                        size="large"
                        class="w-full font-bold"
                        :loading="recognizing"
                        :disabled="slices.length === 0"
                        @click="submitSlices"
                      >
                        开始智能识别
                      </el-button>
                    </div>
                  </div>
                </div>
              </el-card>

              <!-- Step 2: Results & Correction (Existing Logic) -->
              <el-card shadow="never" v-if="recognizedAnswer">
                <template #header>
                  <div class="flex justify-between items-center">
                    <span>2. 识别结果核对与修改</span>
                    <el-button
                      type="danger"
                      plain
                      size="small"
                      @click="handleDeleteAll"
                    >
                      <el-icon class="mr-1"><Delete /></el-icon> 清空此生答卷
                    </el-button>
                  </div>
                </template>
                <div class="space-y-6">
                  <div
                    v-for="(answer, index) in recognizedAnswer.answers"
                    :key="index"
                    class="border rounded-lg p-4 bg-gray-50"
                  >
                    <div class="flex justify-between items-center mb-3">
                      <div class="flex items-center gap-2">
                        <span class="font-bold text-indigo-600"
                          >第
                          {{ getQuestionNumber(answer.questionId) }} 题</span
                        >
                        <el-tag size="small">{{
                          getQuestionType(answer.questionId)
                        }}</el-tag>
                      </div>
                      <div class="flex gap-2">
                        <el-button
                          size="small"
                          type="primary"
                          plain
                          @click="triggerSingleUpload(answer.questionId)"
                        >
                          <el-icon class="mr-1"><UploadFilled /></el-icon> 更新
                        </el-button>
                        <el-button
                          size="small"
                          type="warning"
                          plain
                          @click="openReRecognize(answer)"
                        >
                          <el-icon class="mr-1"><Refresh /></el-icon> 重识
                        </el-button>
                        <el-button
                          size="small"
                          type="danger"
                          plain
                          @click="handleDeleteAnswer(answer.questionId)"
                        >
                          <el-icon class="mr-1"><Delete /></el-icon> 删除
                        </el-button>
                      </div>
                    </div>
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <p class="text-xs text-gray-400 uppercase mb-1">
                          答卷原图
                        </p>
                        <div
                          v-if="answer.originalImageUrl"
                          class="rounded border h-32 w-full bg-white overflow-hidden relative group"
                        >
                          <el-image
                            :src="answer.originalImageUrl"
                            fit="contain"
                            class="w-full h-full"
                            :preview-src-list="[answer.originalImageUrl]"
                          />
                        </div>
                        <div
                          v-else
                          class="h-32 w-full bg-gray-100 flex items-center justify-center text-gray-400 text-xs border rounded border-dashed"
                        >
                          无图片
                        </div>
                      </div>
                      <div>
                        <p class="text-xs text-gray-400 uppercase mb-1">
                          识别内容 (可修改)
                        </p>
                        <el-input
                          v-model="answer.content"
                          type="textarea"
                          :rows="4"
                          class="mb-2"
                        />
                        <div
                          class="border rounded p-2 bg-gray-50 min-h-[40px] text-sm"
                        >
                          <p class="text-xs text-gray-400 uppercase mb-1">
                            预览
                          </p>
                          <MarkdownRenderer :content="answer.content || ''" />
                        </div>
                      </div>
                    </div>
                  </div>
                  <div class="flex justify-end pt-4">
                    <el-button
                      type="success"
                      size="large"
                      class="px-10"
                      @click="saveFinalAnswer"
                      >确认提交并存档</el-button
                    >
                  </div>
                </div>
              </el-card>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
  <!-- Re-Recognize Dialog -->
  <el-dialog
    v-model="reRecognizeDialog"
    title="原图重新识别"
    width="450px"
    append-to-body
  >
    <div v-if="currentReRecognizeAnswer" class="mb-4">
      <div class="mb-2 text-sm text-gray-500">
        正在重新识别第
        <span class="font-bold text-indigo-600">{{
          getQuestionNumber(currentReRecognizeAnswer.questionId)
        }}</span>
        题
      </div>
      <div
        class="h-32 w-full border rounded bg-gray-50 flex items-center justify-center overflow-hidden mb-4"
      >
        <el-image
          :src="currentReRecognizeAnswer.originalImageUrl"
          fit="contain"
          class="h-full w-full"
        />
      </div>
      <el-form label-position="top">
        <el-form-item label="题号范围 (可选)">
          <el-input
            v-model="reRecognizeForm.questionNumbers"
            placeholder="例如: 1,8 或 1-8"
          />
          <div class="text-[10px] text-gray-400 mt-1">
            留空则仅识别当前题目。对于“批量”模式建议填入范围。
          </div>
        </el-form-item>
        <el-form-item label="使用识别模式">
          <el-radio-group
            v-model="reRecognizeForm.type"
            class="grid grid-cols-2 gap-2"
          >
            <el-radio label="batch_single" border class="mr-0 mb-2 !w-full"
              >批量单选题</el-radio
            >
            <el-radio label="batch_multi" border class="mr-0 mb-2 !w-full"
              >批量多选题</el-radio
            >
            <el-radio label="batch_fill" border class="mr-0 mb-2 !w-full"
              >批量填空题</el-radio
            >
            <el-radio label="batch_essay" border class="mr-0 mb-2 !w-full"
              >批量解答题</el-radio
            >
            <el-radio label="single_choice" border class="mr-0 mb-2 !w-full"
              >单题-单选</el-radio
            >
            <el-radio label="multiple_choice" border class="mr-0 mb-2 !w-full"
              >单题-多选</el-radio
            >
            <el-radio label="single_fill" border class="mr-0 mb-2 !w-full"
              >单题-填空题</el-radio
            >
            <el-radio label="single_essay" border class="mr-0 mb-2 !w-full"
              >单题-解答题</el-radio
            >
          </el-radio-group>
        </el-form-item>
      </el-form>
    </div>
    <template #footer>
      <div class="flex justify-end">
        <el-button @click="reRecognizeDialog = false">取消</el-button>
        <el-button
          type="primary"
          :loading="reRecognizing"
          @click="confirmReRecognize"
          >开始识别</el-button
        >
      </div>
    </template>
  </el-dialog>
</template>
<script setup lang="ts">
import { ref, onMounted, computed } from "vue";
import axios from "axios";
import { ElMessage, ElMessageBox } from "element-plus";
import { useRouter, useRoute } from "vue-router";
import {
  UploadFilled,
  Close,
  Delete,
  Refresh,
  Grid,
  Picture,
  MagicStick,
  ArrowRight,
} from "@element-plus/icons-vue";
import { ImageKit } from "../utils/image-kit";
import SmartBoard from "../components/smart-board/SmartBoard.vue";
import type { IRegion, RegionType } from "../shared/types/image-schema";
import StepIndicator from "../components/upload/StepIndicator.vue";
import StudentSelector from "../components/upload/StudentSelector.vue";
import ExamSelector from "../components/upload/ExamSelector.vue";

const router = useRouter();
const route = useRoute();

// Wizard State
const currentStep = ref(1);
const selectedStudent = ref<any>(null);
const selectedExam = ref<any>(null);
const urlStudentId = computed(() => route.query.studentId as string);
const urlExamId = computed(() => route.query.examId as string);

// Type Definitions
interface Slice {
  id: string;
  blob: Blob;
  url: string;
  type: string;
  questionNumbers: string;
}

// Data
const exams = ref<any[]>([]);
const students = ref<any[]>([]); // Keep for backward compatibility
const studentPagination = ref({
  data: [],
  total: 0,
  page: 1,
  pageSize: 20,
  totalPages: 0,
});
const selectedExamId = ref("");
const selectedStudentId = ref("");
const examDetail = ref<any>(null);
const submittedStudentIds = ref<Set<string>>(new Set());

// Filter state
const studentFilters = ref({
  search: "",
  status: "unsubmitted",
  school: "",
  grade: "",
  class: "",
});

// Available filter options
const availableSchools = ref<string[]>([]);
const availableGrades = ref<string[]>([]);
const availableClasses = ref<string[]>([]);

// Template Mode State
const useTemplateMode = ref(false);
const uploadedPages = ref<Array<{ file: File | null; url: string }>>([]);
const cropProgress = ref(0);
const recognizeProgress = ref(0);
const isProcessing = ref(false);

// Manual Editor State
const currentScanImage = ref("");
const tempRegions = ref<IRegion[]>([]);
const activeRegionId = ref<string | null>(null);
const boardMode = ref<"draw" | "edit">("draw");
const slices = ref<Slice[]>([]);
const currentSliceType = ref<string>("student_answer");
const currentSliceQNum = ref("");

// Recognition Results
const recognizing = ref(false);
const recognizedAnswer = ref<any>(null);

// Re-Recognize State
const reRecognizeDialog = ref(false);
const reRecognizing = ref(false);
const currentReRecognizeAnswer = ref<any>(null);
const reRecognizeForm = ref({ type: "batch_single", questionNumbers: "" });

// --- Wizard Step Control ---
const goToStep = (step: number) => {
  if (step < 1 || step > 3) return;
  currentStep.value = step;
};

const handleStudentSelect = (student: any) => {
  selectedStudent.value = student;
  selectedStudentId.value = student._id;
  // Update URL parameter without page reload
  router.replace({ query: { ...route.query, studentId: student._id } });
  currentStep.value = 2;
};

// Global debug to verify module loading
console.log("[DEBUG] StudentAnswerUpload.vue module loaded");

const handleExamSelect = async (data: any) => {
  console.log("[DEBUG] ===== handleExamSelect CALLED =====");
  console.log("[DEBUG] data:", JSON.parse(JSON.stringify(data)));
  selectedExam.value = data;
  selectedExamId.value = data._id;
  console.log("[DEBUG] selectedExamId set to:", selectedExamId.value);
  // Load exam detail and proceed to step 3
  try {
    console.log("[DEBUG] Loading exam detail for:", data._id);
    await loadExamDetail(data._id);
    console.log("[DEBUG] Exam detail loaded successfully");
  } catch (e) {
    console.error("[DEBUG] Error loading exam detail:", e);
  } finally {
    console.log("[DEBUG] Setting currentStep to 3");
    currentStep.value = 3;
    console.log("[DEBUG] currentStep is now:", currentStep.value);
  }
};

const handleReupload = async (data: any) => {
  selectedExam.value = data;
  selectedExamId.value = data._id;
  try {
    await loadExamDetail(data._id);
  } catch (e) {
    // Error already shown in loadExamDetail
  } finally {
    currentStep.value = 3;
  }
};

const loadExamDetail = async (examId: string) => {
  try {
    const res = await axios.get(`/api/exams/${examId}`);
    examDetail.value = res.data;
    // Load existing answer if any (don't block on error)
    try {
      await loadExistingAnswer();
    } catch (e) {
      console.log("No existing answer found or failed to load");
    }
  } catch (error) {
    console.error("Failed to load exam detail:", error);
    ElMessage.error("加载试卷信息失败");
    throw error;
  }
};

const loadExistingAnswer = async () => {
  if (!selectedStudentId.value || !selectedExamId.value) return;
  try {
    const res = await axios.get("/api/student-answers", {
      params: {
        examId: selectedExamId.value,
        studentId: selectedStudentId.value,
      },
    });
    if (res.data && res.data.length > 0) {
      recognizedAnswer.value = res.data[0];
    }
  } catch (error) {
    console.error("Failed to load existing answer:", error);
  }
};

// --- Initialization ---
onMounted(async () => {
  // Handle URL examId parameter: auto-select the specified exam
  if (urlExamId.value) {
    try {
      const examRes = await axios.get(`/api/exams/${urlExamId.value}`);
      selectedExam.value = examRes.data;
      selectedExamId.value = examRes.data._id;
    } catch {
      ElMessage.error("URL 中的试卷 ID 不存在");
    }
  }

  await fetchExams();

  // Handle URL studentId parameter
  if (urlStudentId.value) {
    axios
      .get(`/api/students/${urlStudentId.value}`)
      .then((res) => {
        selectedStudent.value = res.data;
        selectedStudentId.value = res.data._id;
        currentStep.value = 2;
      })
      .catch(() => {
        ElMessage.error("URL 中的学生 ID 不存在");
      });
  }
});

const fetchExams = async () => {
  const res = await axios.get("/api/exams");
  exams.value = res.data;
  // If exam already selected via URL param, don't override
  if (!selectedExamId.value && exams.value.length > 0) {
    selectedExamId.value = (exams.value[0] as any)._id;
    await handleExamChange();
  }
};

const fetchStudents = async () => {
  const params: any = {
    ...studentFilters.value,
    page: studentPagination.value.page,
    pageSize: studentPagination.value.pageSize,
    examId: selectedExamId.value,
  };

  // Don't send empty values
  Object.keys(params).forEach((key) => {
    if (params[key] === "" || params[key] === undefined) delete params[key];
  });

  try {
    const res = await axios.get("/api/students", { params });

    // Check if response is paginated
    if (res.data.data !== undefined) {
      studentPagination.value = res.data;
      students.value = res.data.data;
    } else {
      // Legacy format - convert
      studentPagination.value = {
        data: res.data,
        total: res.data.length,
        page: 1,
        pageSize: res.data.length,
        totalPages: 1,
      };
      students.value = res.data;
    }

    // Extract unique values for filter dropdowns
    updateFilterOptions();
  } catch (e) {
    console.error(e);
    ElMessage.error("加载学生列表失败");
  }
};

const updateFilterOptions = () => {
  const all = studentPagination.value.data;
  availableSchools.value = [
    ...new Set(all.map((s: any) => s.school).filter(Boolean)),
  ];
  availableGrades.value = [
    ...new Set(all.map((s: any) => s.grade).filter(Boolean)),
  ];
  availableClasses.value = [
    ...new Set(all.map((s: any) => s.class).filter(Boolean)),
  ];
};

const handleExamChange = async () => {
  selectedStudentId.value = "";
  recognizedAnswer.value = null;
  resetEditor();
  await Promise.all([fetchExamDetail(), fetchExamAnswers(), fetchStudents()]);

  // Initialize uploadedPages based on template pages
  if (examDetail.value?.templateConfig?.pages) {
    uploadedPages.value = examDetail.value.templateConfig.pages.map(() => ({
      file: null,
      url: "",
    }));
  } else {
    uploadedPages.value = [];
  }
};

const handleModeChange = (val: boolean) => {
  if (val) {
    resetEditor();
  }
};

const goToTemplateSetting = () => {
  if (selectedExamId.value) {
    router.push({
      name: "AnswerSheetTemplate",
      params: { id: selectedExamId.value },
    });
  }
};

const triggerPageUpload = (index: number) => {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/*";
  input.onchange = (e: any) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      uploadedPages.value[index] = {
        file,
        url: URL.createObjectURL(file),
      };
    }
  };
  input.click();
};

const clearPage = (index: number) => {
  const page = uploadedPages.value[index];
  if (page?.url) {
    URL.revokeObjectURL(page.url);
  }
  uploadedPages.value[index] = { file: null, url: "" };
};

const isAllPagesUploaded = computed(() => {
  if (!examDetail.value?.templateConfig?.pages) return false;
  return uploadedPages.value.every((p) => p.file !== null);
});

const processTemplateSlices = async () => {
  if (!examDetail.value?.templateConfig) return;

  isProcessing.value = true;
  recognizing.value = true;
  cropProgress.value = 0;
  recognizeProgress.value = 0;

  try {
    // 1. Group all regions by question numbers
    const questionToBlobs = new Map<number, { blobs: Blob[]; type: string }>();
    const allRegions: { pageIdx: number; region: any }[] = [];

    examDetail.value.templateConfig.pages.forEach((page: any, pIdx: number) => {
      page.regions.forEach((region: any) => {
        allRegions.push({ pageIdx: pIdx, region });
      });
    });

    // 2. Local Slicing
    for (let i = 0; i < allRegions.length; i++) {
      const regionItem = allRegions[i];
      if (!regionItem) continue;
      const { pageIdx, region } = regionItem;
      const uploadedPage = uploadedPages.value[pageIdx];
      if (!uploadedPage?.file) continue;

      // Map old region format to IRegion
      const iRegion: IRegion = {
        id: region.id || `reg_${i}`,
        type: region.regionType as RegionType,
        x: region.x,
        y: region.y,
        w: region.w,
        h: region.h,
        meta: { questionNumbers: region.questionNumbers },
      };

      const regionSlices = await ImageKit.sliceImage(uploadedPage.file, [
        iRegion,
      ]);
      if (regionSlices.length > 0) {
        const slice = regionSlices[0]!;
        region.questionNumbers.forEach((qNum: number) => {
          if (!questionToBlobs.has(qNum)) {
            // Default to 'batch_essay' if regionType is not defined
            questionToBlobs.set(qNum, {
              blobs: [],
              type: region.regionType || "batch_essay",
            });
          }
          questionToBlobs.get(qNum)!.blobs.push(slice.blob);
        });
      }
      cropProgress.value = Math.round(((i + 1) / allRegions.length) * 40);
    }

    // 3. Merging and Preparation Upload
    const finalSlices: { blob: Blob; qNums: number[]; type: string }[] = [];
    const processedQNums = new Set<number>();

    for (const [qNum, data] of questionToBlobs.entries()) {
      if (processedQNums.has(qNum)) continue;

      const sharingQNums = Array.from(questionToBlobs.keys()).filter(
        (otherQ) => {
          const otherData = questionToBlobs.get(otherQ)!;
          return (
            otherData.blobs.length === data.blobs.length &&
            otherData.blobs.every((b, idx) => b === data.blobs[idx])
          );
        },
      );

      const mergedBlob = await ImageKit.mergeSlices(data.blobs);
      finalSlices.push({
        blob: mergedBlob,
        qNums: sharingQNums,
        type: data.type,
      });
      sharingQNums.forEach((n) => processedQNums.add(n));
    }

    const formData = new FormData();
    const finalMetadata: any[] = [];
    finalSlices.forEach((slice, idx) => {
      formData.append("files", slice.blob, `q_${slice.qNums.join("_")}.png`);
      finalMetadata.push({
        fileIndex: idx,
        type: slice.type,
        questionNumbers: slice.qNums.join(","),
      });
    });

    formData.append("examId", selectedExamId.value);
    formData.append("studentId", selectedStudentId.value);
    formData.append("metadata", JSON.stringify(finalMetadata));

    // Upload phase
    const prepRes = await axios.post(
      "/api/student-answers/prepare-slices",
      formData,
      {
        headers: { "Content-Type": "multipart/form-data" },
        onUploadProgress: (p) => {
          if (p.total)
            cropProgress.value = 40 + Math.round((p.loaded / p.total) * 60);
        },
      },
    );

    // Step 1 Complete: Show images in UI immediately
    recognizedAnswer.value = prepRes.data;
    cropProgress.value = 100;
    recognizeProgress.value = 0;

    // 4. Step 2: Incremental AI Recognition
    const totalSlices = finalSlices.length;
    for (let i = 0; i < totalSlices; i++) {
      const slice = finalSlices[i]!;
      const metadata = finalMetadata[i]!;

      // Update UI state for current questions
      slice.qNums.forEach((qNum) => {
        const ans = recognizedAnswer.value.answers.find(
          (a: any) => getQuestionNumber(a.questionId) == qNum,
        );
        if (ans) ans.content = "AI 正在识别中...";
      });

      // Call re-recognize for this specific slice
      // We'll use the URL returned in recognizedAnswer
      const sampleQuestionId = recognizedAnswer.value.answers.find(
        (a: any) => getQuestionNumber(a.questionId) == slice.qNums[0],
      )?.questionId;

      const recRes = await axios.post("/api/student-answers/re-recognize", {
        examId: selectedExamId.value,
        studentId: selectedStudentId.value,
        questionId: sampleQuestionId,
        type: metadata.type,
        questionNumbers: metadata.questionNumbers,
      });

      // Update the whole answer record with new data for these questions
      if (recRes.data) {
        recognizedAnswer.value = recRes.data;
      }

      recognizeProgress.value = Math.round(((i + 1) / totalSlices) * 100);
    }

    submittedStudentIds.value.add(selectedStudentId.value);
    ElMessage.success("自动切图与识别完成");
  } catch (error) {
    console.error("Auto processing failed", error);
    ElMessage.error("处理过程发生错误");
  } finally {
    isProcessing.value = false;
    recognizing.value = false;
  }
};

const fetchExamDetail = async () => {
  if (!selectedExamId.value) return;
  const res = await axios.get(`/api/exams/${selectedExamId.value}`);
  examDetail.value = res.data;
};

const fetchExamAnswers = async () => {
  if (!selectedExamId.value) return;
  try {
    const res = await axios.get(
      `/api/student-answers?examId=${selectedExamId.value}`,
    );
    submittedStudentIds.value = new Set(res.data.map((a: any) => a.studentId));
  } catch (e) {
    console.error(e);
  }
};

// --- Editor Logic ---
const handleFileChange = (file: any) => {
  if (!file.raw) return;
  const url = URL.createObjectURL(file.raw);
  currentScanImage.value = url;
};

const triggerFileInput = () => {
  resetEditor();
};

const handleRegionAdd = (region: IRegion) => {
  tempRegions.value.push(region);
  activeRegionId.value = region.id;
};

const confirmManualSlice = async () => {
  if (!activeRegionId.value) return;
  const region = tempRegions.value.find((r) => r.id === activeRegionId.value);
  if (!region) return;

  try {
    const results = await ImageKit.sliceImage(currentScanImage.value, [region]);
    if (results.length > 0) {
      const result = results[0]!;
      slices.value.push({
        id: `slice_${Date.now()}`,
        blob: result.blob,
        url: URL.createObjectURL(result.blob),
        type: currentSliceType.value,
        questionNumbers: currentSliceQNum.value,
      });
      // Remove region from board after confirmation to avoid clutter
      tempRegions.value = tempRegions.value.filter(
        (r) => r.id !== activeRegionId.value,
      );
      activeRegionId.value = null;
      currentSliceQNum.value = "";
      ElMessage.success("区域已确认并添加");
    }
  } catch (e) {
    ElMessage.error("切图失败");
  }
};

const resetEditor = () => {
  currentScanImage.value = "";
  slices.value.forEach((s) => URL.revokeObjectURL(s.url));
  slices.value = [];
  tempRegions.value = [];
  activeRegionId.value = null;

  // Clear template mode pages
  uploadedPages.value.forEach((p) => {
    if (p.url) URL.revokeObjectURL(p.url);
  });
  if (examDetail.value?.templateConfig?.pages) {
    uploadedPages.value = examDetail.value.templateConfig.pages.map(() => ({
      file: null,
      url: "",
    }));
  }
};

const removeSlice = (index: number) => {
  const slice = slices.value[index];
  if (slice) {
    URL.revokeObjectURL(slice.url);
    slices.value.splice(index, 1);
  }
};

const getTypeTag = (type: string) => {
  switch (type) {
    case "batch_single":
      return { label: "批量单选", type: "primary" };
    case "batch_multi":
      return { label: "批量多选", type: "warning" };
    case "batch_fill":
      return { label: "批量填空", type: "success" };
    case "batch_essay":
      return { label: "批量解答", type: "danger" };
    case "single_choice":
      return { label: "单题-单选", type: "primary" };
    case "multiple_choice":
      return { label: "单题-多选", type: "warning" };
    case "single_fill":
      return { label: "填空", type: "success" };
    case "single_essay":
      return { label: "解答", type: "danger" };
    default:
      return { label: "未知", type: "info" };
  }
};

// --- Recognition Submission ---
const submitSlices = async () => {
  if (slices.value.length === 0) return;
  recognizing.value = true;

  const formData = new FormData();

  const metadataArray = slices.value.map((slice, index) => {
    formData.append("files", slice.blob, `slice_${index}.png`);
    return {
      fileIndex: index,
      type: slice.type,
      questionNumbers: slice.questionNumbers,
    };
  });

  formData.append("examId", selectedExamId.value);
  formData.append("studentId", selectedStudentId.value);
  formData.append("metadata", JSON.stringify(metadataArray));

  try {
    const res = await axios.post(
      "/api/student-answers/recognize-slices",
      formData,
      {
        headers: { "Content-Type": "multipart/form-data" },
      },
    );
    recognizedAnswer.value = res.data;
    submittedStudentIds.value.add(selectedStudentId.value);

    // Optionally clear slices after successful recognition?
    // slices.value = [];
    // resetEditor();
    // Or keep them for reference until user leaves student? Keeping is safer.

    ElMessage.success("AI 识别完成");
  } catch (error) {
    console.error(error);
    ElMessage.error("识别失败");
  } finally {
    recognizing.value = false;
  }
};

// --- Results & Correction (Existing) ---
const triggerSingleUpload = (questionId: string) => {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/*";
  input.onchange = (e: any) => {
    if (e.target.files && e.target.files[0]) {
      handleSingleQuestionUpload(questionId, e.target.files[0]);
    }
  };
  input.click();
};

const handleSingleQuestionUpload = async (questionId: string, file: File) => {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("examId", selectedExamId.value);
  formData.append("studentId", selectedStudentId.value);
  formData.append("questionId", questionId);

  const loadingInstance = ElMessage.info({
    message: "正在识别单题...",
    duration: 0,
  });

  try {
    const res = await axios.post(
      "/api/student-answers/recognize-question",
      formData,
    );
    recognizedAnswer.value = res.data;
    loadingInstance.close();
    ElMessage.success("单题识别更新成功");
  } catch (e) {
    loadingInstance.close();
    ElMessage.error("更新失败");
  }
};

const openReRecognize = (answer: any) => {
  if (!answer.originalImageUrl) {
    ElMessage.warning("该题没有原图，无法重新识别");
    return;
  }
  currentReRecognizeAnswer.value = answer;
  reRecognizeForm.value.type = "batch_single"; // default safe
  reRecognizeDialog.value = true;
};

const confirmReRecognize = async () => {
  if (!currentReRecognizeAnswer.value) return;

  reRecognizing.value = true;
  try {
    const res = await axios.post("/api/student-answers/re-recognize", {
      examId: selectedExamId.value,
      studentId: selectedStudentId.value,
      questionId: currentReRecognizeAnswer.value.questionId,
      type: reRecognizeForm.value.type,
      imageUrl: currentReRecognizeAnswer.value.originalImageUrl,
      questionNumbers: reRecognizeForm.value.questionNumbers,
    });

    if (recognizedAnswer.value && res.data) {
      recognizedAnswer.value = res.data;
    }

    ElMessage.success("重新识别成功");
    reRecognizeDialog.value = false;
  } catch (e) {
    console.error(e);
    ElMessage.error("识别失败");
  } finally {
    reRecognizing.value = false;
  }
};

const handleDeleteAll = async () => {
  try {
    await ElMessageBox.confirm(
      "确定要清空该考生的所有答卷数据吗？",
      "严重警告",
      {
        type: "warning",
        confirmButtonText: "确定清空",
        cancelButtonText: "取消",
        confirmButtonClass: "el-button--danger",
      },
    );

    await axios.delete(
      `/api/student-answers/${selectedExamId.value}/${selectedStudentId.value}`,
    );
    recognizedAnswer.value = null;
    submittedStudentIds.value.delete(selectedStudentId.value);
    ElMessage.success("已清空");
  } catch (e) {
    if (e !== "cancel") ElMessage.error("操作失败");
  }
};

const handleDeleteAnswer = async (questionId: string) => {
  try {
    await ElMessageBox.confirm("确定要删除这道题的识别结果吗？", "警告", {
      type: "warning",
      confirmButtonText: "删除",
      cancelButtonText: "取消",
    });

    await axios.delete(
      `/api/student-answers/${selectedExamId.value}/${selectedStudentId.value}/${questionId}`,
    );
    if (recognizedAnswer.value) {
      recognizedAnswer.value.answers = recognizedAnswer.value.answers.filter(
        (a: any) => a.questionId !== questionId,
      );
    }
    ElMessage.success("删除成功");
  } catch (e) {
    if (e !== "cancel") ElMessage.error("删除失败");
  }
};

const saveFinalAnswer = async () => {
  try {
    await axios.put(
      `/api/student-answers/${recognizedAnswer.value._id}`,
      recognizedAnswer.value,
    );
    try {
      await ElMessageBox.confirm(
        "答卷已成功存档。是否立即启动 AI 智能判题？",
        "存档成功",
        {
          confirmButtonText: "立即判题",
          cancelButtonText: "稍后",
          type: "success",
        },
      );

      const questionIds = examDetail.value.questions.map((q: any) => q._id);
      await axios.post("/api/grading/start", {
        answerId: recognizedAnswer.value._id,
        questionIds,
        providers: [
          { name: "doubao", model: "doubao-seed-1-8-251228" },
          { name: "qwen", model: "qwen-max" },
          // { name: 'gemini', model: 'gemini-1.5-flash' }
        ],
        iterations: 1,
      });

      ElMessage.success("智能判题任务已启动");
      router.push("/grading");
    } catch (e) {
      if (e !== "cancel") {
        console.error(e);
        ElMessage.error("判题启动失败");
      } else {
        ElMessage.info("已保存");
      }
    }
  } catch (error) {
    ElMessage.error("存档失败");
  }
};

const getQuestionNumber = (qId: string) => {
  return (
    examDetail.value?.questions.find((q: any) => q._id === qId)?.number || "?"
  );
};

const getQuestionType = (qId: string) => {
  const typeMap: any = {
    choice: "单选题",
    multiple_choice: "多选题",
    fill: "填空题",
    essay: "解答题",
  };
  const type = examDetail.value?.questions.find(
    (q: any) => q._id === qId,
  )?.type;
  return typeMap[type] || type || "";
};
</script>

<style scoped>
/* Ensure cropper fills container */
:deep(.cropper-container) {
  width: 100%;
  height: 100%;
}
</style>
