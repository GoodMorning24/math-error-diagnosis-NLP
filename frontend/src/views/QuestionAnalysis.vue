<template>
  <div class="p-8 max-w-7xl mx-auto">
    <!-- Header -->
    <div class="flex justify-between items-center mb-8">
      <div>
        <div class="flex items-center gap-3">
          <el-button link @click="goBack">
            <el-icon><ArrowLeft /></el-icon>
          </el-button>
          <h1 class="text-3xl font-bold text-gray-900">题目分析</h1>
        </div>
        <p class="text-gray-500 mt-2 ml-10" v-if="exam">
          {{ exam.name }} - 第{{ question?.number }}题
        </p>
      </div>
      <el-button type="primary" @click="saveAnalysis" :loading="saving">
        <el-icon class="mr-2"><Check /></el-icon> 保存分析
      </el-button>
    </div>

    <div v-if="loading" class="py-10 text-center text-gray-400">
      <el-icon class="text-4xl mb-2 is-loading"><Loading /></el-icon>
      <p>加载中...</p>
    </div>

    <div v-else-if="!question" class="py-10 text-center text-gray-400">
      <el-icon class="text-4xl mb-2"><Document /></el-icon>
      <p>题目未找到</p>
    </div>

    <div v-else class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <!-- Left: Question Content -->
      <el-card shadow="never" class="h-fit">
        <template #header>
          <div class="font-medium">题目内容</div>
        </template>
        <div class="prose max-w-none">
          <div class="bg-gray-50 p-4 rounded mb-4" v-if="question.imageUrl">
            <el-image :src="question.imageUrl" fit="contain" class="max-h-60" />
          </div>
          <div class="text-base leading-relaxed">{{ question.content }}</div>
        </div>
        <div class="mt-4 pt-4 border-t">
          <div class="flex items-center gap-4 text-sm text-gray-500">
            <span>类型: {{ formatQuestionType(question.type) }}</span>
            <span>分值: {{ question.maxScore }}分</span>
          </div>
        </div>
      </el-card>

      <!-- Right: Analysis Form -->
      <div class="space-y-6">
        <!-- AI Analysis Section (Real-time) -->
        <el-card shadow="never">
          <template #header>
            <div class="flex justify-between items-center">
              <span class="font-medium">🤖 AI 智能分析</span>
              <el-button type="primary" plain size="small" @click="runAIAnalysis" :loading="aiAnalyzing">
                运行分析
              </el-button>
            </div>
          </template>
          <div class="space-y-4">
            <el-form-item label="⑤ 题眼 (解题关键)">
              <el-input
                v-model="aiAnalysis.keyInsight"
                type="textarea"
                :rows="2"
                placeholder="点击运行分析获取..."
                readonly
              />
            </el-form-item>
            <el-form-item label="⑧ 条件转化">
              <el-input
                v-model="aiAnalysis.conditionTransform"
                type="textarea"
                :rows="2"
                placeholder="点击运行分析获取..."
                readonly
              />
            </el-form-item>
            <el-form-item label="⑬ 相似障碍/陷阱">
              <el-input
                v-model="aiAnalysis.similarObstacles"
                type="textarea"
                :rows="2"
                placeholder="点击运行分析获取..."
                readonly
              />
            </el-form-item>
          </div>
        </el-card>

        <!-- Stored Metadata Section -->
        <el-card shadow="never">
          <template #header>
            <span class="font-medium">📊 元数据 (存储)</span>
          </template>
          <el-form label-position="top" class="space-y-4">
            <div class="grid grid-cols-2 gap-4">
              <el-form-item label="② 难度评分 (1-10)">
                <el-slider v-model="extension.difficultyScore" :min="1" :max="10" show-stops />
              </el-form-item>
              <el-form-item label="⑭ 置信度 (0-1)">
                <el-slider v-model="extension.confidenceLevel" :min="0" :max="1" :step="0.1" />
              </el-form-item>
            </div>
            <div class="grid grid-cols-2 gap-4">
              <el-form-item label="③ 总题型">
                <el-input v-model="extension.mainType" placeholder="如: 函数、几何、代数..." />
              </el-form-item>
              <el-form-item label="③ 细分题型">
                <el-input v-model="extension.subType" placeholder="如: 复合函数求值..." />
              </el-form-item>
            </div>
            <el-form-item label="④ 题型特征">
              <el-input
                v-model="extension.typeFeatures"
                type="textarea"
                :rows="2"
                placeholder="描述题目的条件特征、问题特征..."
              />
            </el-form-item>
            <el-form-item label="⑥ 解题模板与方法">
              <el-input
                v-model="extension.solutionTemplate"
                type="textarea"
                :rows="3"
                placeholder="描述解题主线、核心技巧..."
              />
            </el-form-item>
            <el-form-item label="⑦ 考察知识点">
              <el-select
                v-model="extension.knowledgePoints"
                multiple
                filterable
                allow-create
                placeholder="输入知识点标签"
                class="w-full"
              />
            </el-form-item>
            <el-form-item label="⑨ 易错点/常设陷阱">
              <el-input
                v-model="extension.commonTraps"
                type="textarea"
                :rows="2"
                placeholder="描述常见错误、陷阱..."
              />
            </el-form-item>
            <div class="grid grid-cols-2 gap-4">
              <el-form-item label="⑩ 考察能力">
                <el-select
                  v-model="extension.testedAbilities"
                  multiple
                  filterable
                  allow-create
                  placeholder="如: 分析能力、推理能力..."
                  class="w-full"
                />
              </el-form-item>
              <el-form-item label="⑪ 思想方法">
                <el-select
                  v-model="extension.thinkingMethods"
                  multiple
                  filterable
                  allow-create
                  placeholder="如: 数形结合、分类讨论..."
                  class="w-full"
                />
              </el-form-item>
            </div>
            <el-form-item label="⑫ 错误原因">
              <el-input
                v-model="extension.errorCauses"
                type="textarea"
                :rows="2"
                placeholder="描述典型错误原因..."
              />
            </el-form-item>
            <el-form-item label="⑮ 考题频率">
              <el-input v-model="extension.examFrequency" placeholder="如: 高频、中频、低频..." />
            </el-form-item>
          </el-form>
        </el-card>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import axios from 'axios';
import { ElMessage } from 'element-plus';
import { ArrowLeft, Check, Loading, Document } from '@element-plus/icons-vue';

const route = useRoute();
const router = useRouter();
const examId = route.params.examId as string;
const questionId = route.params.questionId as string;

// State
const loading = ref(true);
const saving = ref(false);
const aiAnalyzing = ref(false);
const exam = ref<any>(null);
const question = ref<any>(null);

// Extension data (stored fields)
const extension = ref({
  difficultyScore: 5,
  mainType: '',
  subType: '',
  typeFeatures: '',
  solutionTemplate: '',
  knowledgePoints: [] as string[],
  commonTraps: '',
  testedAbilities: [] as string[],
  thinkingMethods: [] as string[],
  errorCauses: '',
  confidenceLevel: 0.8,
  examFrequency: ''
});

// AI Analysis data (real-time fields)
const aiAnalysis = ref({
  keyInsight: '',
  conditionTransform: '',
  similarObstacles: ''
});

// Methods
const fetchData = async () => {
  loading.value = true;
  try {
    const res = await axios.get(`/api/exams/${examId}`);
    exam.value = res.data;
    question.value = exam.value.questions.find((q: any) => q._id === questionId);
    if (question.value?.extension) {
      extension.value = { ...extension.value, ...question.value.extension };
    }
  } catch (error) {
    ElMessage.error('加载数据失败');
  } finally {
    loading.value = false;
  }
};

const runAIAnalysis = async () => {
  if (!question.value) return;
  aiAnalyzing.value = true;
  try {
    const res = await axios.post(`/api/exams/${examId}/questions/${question.value.number}/analyze`, {
      questionContent: question.value.content,
      standardAnswer: question.value.standardAnswer
    });
    aiAnalysis.value = res.data;
    ElMessage.success('AI 分析完成');
  } catch (error) {
    ElMessage.error('AI 分析失败');
  } finally {
    aiAnalyzing.value = false;
  }
};

const saveAnalysis = async () => {
  if (!question.value) return;
  saving.value = true;
  try {
    await axios.put(`/api/exams/${examId}/questions/${question.value.number}/extension`, {
      extension: extension.value
    });
    ElMessage.success('保存成功');
  } catch (error) {
    ElMessage.error('保存失败');
  } finally {
    saving.value = false;
  }
};

const formatQuestionType = (type: string) => {
  const typeMap: Record<string, string> = {
    choice: '单选题',
    multiple_choice: '多选题',
    fill: '填空题',
    short_answer: '简答题',
    essay: '解答题',
    calculation: '计算题'
  };
  return typeMap[type] || type;
};

const goBack = () => {
  router.back();
};

onMounted(fetchData);
</script>
