<template>
  <div v-loading="loading" class="min-h-screen bg-gray-100">
    <div v-if="exam" class="p-4">
      <!-- 顶部控制栏 -->
      <div class="max-w-[1000px] mx-auto mb-4">
        <!-- 第一行：返回和编辑按钮 -->
        <div class="flex justify-between items-center mb-3">
          <el-button @click="goBack">
            <el-icon class="mr-1"><ArrowLeft /></el-icon>
            返回试卷列表
          </el-button>
          <div class="space-x-2">
            <el-button @click="goToEdit">
              <el-icon class="mr-1"><Edit /></el-icon>
              编辑题目
            </el-button>
            <el-button type="primary" @click="handlePrint">
              <el-icon class="mr-1"><Printer /></el-icon>
              打印试卷
            </el-button>
          </div>
        </div>

        <!-- 第二行：AI 解答模型选择 -->
        <div
          class="bg-white rounded-lg shadow p-3 flex items-center justify-between"
        >
          <div class="flex items-center gap-3">
            <span class="font-medium text-gray-700">AI 解答模型：</span>
            <el-checkbox-group v-model="selectedModels">
              <el-checkbox-button
                v-for="model in availableModels"
                :key="model.provider"
                :label="model.provider"
              >
                {{ model.name }}
              </el-checkbox-button>
            </el-checkbox-group>
          </div>
          <div class="flex items-center gap-2">
            <el-tag size="small" type="info"
              >已选: {{ selectedModels.length }} 个</el-tag
            >
            <el-button size="small" @click="selectAllModels">全选</el-button>
            <el-button size="small" @click="clearModelSelection"
              >清空</el-button
            >
          </div>
        </div>

        <!-- 第三行：图片传入配置 -->
        <div
          class="bg-white rounded-lg shadow p-3 flex items-center justify-between"
        >
          <div class="flex items-center gap-3">
            <span class="font-medium text-gray-700">传入图片给 AI：</span>
            <el-switch
              v-model="includeImage"
              active-text="是"
              inactive-text="否"
            />
            <span class="text-xs text-gray-500"
              >开启后会将题目图片传给支持视觉的 AI 模型</span
            >
          </div>
        </div>
      </div>

      <ExamPreview
        :exam="exam"
        :selectedModels="selectedModels"
        :includeImage="includeImage"
        @saved="handleExamSaved"
      />
    </div>
    <el-empty v-else-if="!loading" description="试卷加载失败" />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import axios from "axios";
import ExamPreview from "../components/ExamPreview.vue";
import { ElMessage } from "element-plus";
import { ArrowLeft, Edit, Printer } from "@element-plus/icons-vue";

const route = useRoute();
const router = useRouter();
const examId = route.params.id as string;
const exam = ref<any>(null);
const loading = ref(true);

// 可用的 AI 模型列表
const availableModels = ref([
  { provider: "deepseek", name: "DeepSeek-V3" },
  // { provider: 'qwen', name: '通义千问' },
  { provider: "doubao", name: "豆包-Doubao" },
  { provider: "bigmodel", name: "智谱智能体" },
  // { provider: 'openai', name: 'OpenAI GPT-4o' },
  // { provider: 'gemini', name: 'Google Gemini' },
]);

// 选中的模型列表（默认全选）
const selectedModels = ref<string[]>(["doubao"]);

// 是否传入图片给 AI（默认开启）
const includeImage = ref(true);

// 从 localStorage 加载用户之前的配置
const loadSettings = () => {
  const savedModels = localStorage.getItem("exam-preview-selected-models");
  if (savedModels) {
    try {
      const parsed = JSON.parse(savedModels);
      selectedModels.value = parsed.filter((p: string) =>
        availableModels.value.some((m) => m.provider === p),
      );
    } catch (e) {
      console.error("Failed to load model selection:", e);
    }
  }

  const savedSettings = localStorage.getItem("exam-preview-settings");
  if (savedSettings) {
    try {
      const parsed = JSON.parse(savedSettings);
      includeImage.value = parsed.includeImage ?? true;
    } catch (e) {
      console.error("Failed to load settings:", e);
    }
  }
};

// 保存模型选择到 localStorage
const saveModelSelection = () => {
  localStorage.setItem(
    "exam-preview-selected-models",
    JSON.stringify(selectedModels.value),
  );
};

// 保存设置到 localStorage
const saveSettings = () => {
  localStorage.setItem(
    "exam-preview-settings",
    JSON.stringify({
      includeImage: includeImage.value,
    }),
  );
};

// 监听模型选择变化，自动保存
watch(
  selectedModels,
  () => {
    saveModelSelection();
  },
  { deep: true },
);

// 监听图片设置变化，自动保存
watch(
  includeImage,
  () => {
    saveSettings();
  },
  { deep: true },
);

const selectAllModels = () => {
  selectedModels.value = availableModels.value.map((m) => m.provider);
};

const clearModelSelection = () => {
  selectedModels.value = [];
};

const fetchExam = async () => {
  loading.value = true;
  try {
    const res = await axios.get(`/api/exams/${examId}`);
    exam.value = res.data;
  } catch (error) {
    console.error("Fetch exam failed", error);
    ElMessage.error("加载试卷失败");
  } finally {
    loading.value = false;
  }
};

const handleExamSaved = (updatedExam: any) => {
  exam.value = updatedExam;
};

const handlePrint = () => {
  window.print();
};

const goBack = () => {
  router.push({ name: "Exams" });
};

const goToEdit = () => {
  router.push({
    name: "Exams",
    query: { editExam: examId },
  });
};

onMounted(() => {
  loadSettings();
  fetchExam();
});
</script>

<style>
@media print {
  .no-print {
    display: none !important;
  }
  .el-button {
    display: none !important;
  }
  body {
    background-color: white !important;
  }
  .min-h-screen {
    background-color: white !important;
  }
  .p-4 {
    padding: 0 !important;
  }
}
</style>
