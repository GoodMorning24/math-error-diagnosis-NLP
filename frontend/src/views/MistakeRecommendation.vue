<template>
  <StudentLayout>
    <div class="h-full flex flex-col font-sans">
      <!-- Header -->
      <div class="flex items-center justify-between mb-6">
        <div>
          <h1 class="text-2xl font-bold text-slate-900">错题变式练习</h1>
          <p class="text-slate-500 mt-1">基于错题智能推荐相似题目，针对性巩固薄弱知识点</p>
        </div>
        <div class="flex gap-3">
          <el-select v-model="selectedExam" placeholder="选择考试" clearable class="w-48">
            <el-option
              v-for="exam in exams"
              :key="exam._id"
              :label="exam.name"
              :value="exam._id"
            />
          </el-select>
          <el-button type="primary" :loading="generating" @click="generateRecommendations">
            <el-icon class="mr-1"><MagicStick /></el-icon>
            生成变式题目
          </el-button>
        </div>
      </div>

      <!-- Loading State -->
      <div v-if="generating" class="flex-1 flex flex-col items-center justify-center">
        <el-icon class="animate-spin text-4xl text-teal-500 mb-4"><Loading /></el-icon>
        <p class="text-slate-500">正在分析错题并生成相似题目...</p>
        <p class="text-slate-400 text-sm mt-2">预计需要 10-30 秒</p>
      </div>

      <!-- Empty State -->
      <div v-else-if="recommendations.length === 0" class="flex-1 flex flex-col items-center justify-center">
        <div class="text-6xl mb-4 opacity-50">📝</div>
        <p class="text-slate-500 font-medium mb-2">暂无推荐题目</p>
        <p class="text-slate-400 text-sm max-w-md text-center mb-6">
          选择一场考试，系统将分析该学生的错题，并智能生成相似的练习题
        </p>
        <el-button type="primary" @click="generateRecommendations">
          <el-icon class="mr-1"><MagicStick /></el-icon>
          开始生成
        </el-button>
      </div>

      <!-- Recommendations List -->
      <div v-else class="flex-1 overflow-y-auto space-y-6">
        <div
          v-for="(rec, index) in recommendations"
          :key="rec.originalMistakeId"
          class="bg-white rounded-2xl border border-slate-200 overflow-hidden"
        >
          <!-- Original Mistake Header -->
          <div class="bg-slate-50 px-6 py-4 border-b border-slate-200">
            <div class="flex items-center gap-2 mb-2">
              <el-tag type="danger" size="small">原题 {{ index + 1 }}</el-tag>
              <span class="text-slate-500 text-sm">错题内容</span>
            </div>
            <p class="text-slate-700 line-clamp-2">{{ rec.originalQuestionContent }}</p>
          </div>

          <!-- Similar Problems -->
          <div class="p-6">
            <div class="flex items-center justify-between mb-4">
              <h3 class="font-semibold text-slate-900">推荐变式题目</h3>
              <el-tag type="success" size="small">{{ rec.similarProblems.length }} 道</el-tag>
            </div>

            <div class="space-y-4">
              <div
                v-for="(problem, pIndex) in rec.similarProblems"
                :key="pIndex"
                class="border border-slate-200 rounded-xl p-4 hover:shadow-md transition-shadow"
              >
                <div class="flex items-start justify-between gap-4">
                  <div class="flex-1">
                    <div class="flex items-center gap-2 mb-2">
                      <span class="text-sm font-medium text-slate-500">变式 {{ pIndex + 1 }}</span>
                      <el-tag size="small" :type="getDifficultyType(problem.difficulty)">
                        难度 {{ problem.difficulty }}/5
                      </el-tag>
                    </div>
                    <p class="text-slate-800 mb-3">{{ problem.content }}</p>

                    <!-- Knowledge Points -->
                    <div class="flex flex-wrap gap-1 mb-3">
                      <el-tag
                        v-for="kp in problem.knowledgePoints"
                        :key="kp"
                        size="small"
                        type="info"
                        effect="plain"
                      >
                        {{ kp }}
                      </el-tag>
                    </div>

                    <!-- Collapsible Solution -->
                    <el-collapse class="mt-3">
                      <el-collapse-item title="查看解答" name="solution">
                        <div class="text-slate-600 text-sm bg-slate-50 p-3 rounded-lg">
                          <p class="font-medium mb-1">解答：</p>
                          <p class="whitespace-pre-line">{{ problem.solution }}</p>
                        </div>
                      </el-collapse-item>
                      <el-collapse-item title="查看提示" name="hints">
                        <div class="text-slate-600 text-sm">
                          <ul class="list-disc list-inside space-y-1">
                            <li v-for="hint in problem.hints" :key="hint">{{ hint }}</li>
                          </ul>
                        </div>
                      </el-collapse-item>
                    </el-collapse>
                  </div>

                  <!-- Actions -->
                  <div class="flex flex-col gap-2">
                    <el-button size="small" @click="addToPractice(problem)">
                      <el-icon class="mr-1"><Plus /></el-icon>
                      加入练习
                    </el-button>
                    <el-button size="small" type="primary" @click="printProblem(problem)">
                      <el-icon class="mr-1"><Printer /></el-icon>
                      打印
                    </el-button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Batch Actions -->
      <div v-if="recommendations.length > 0" class="mt-4 flex justify-end gap-3">
        <el-button @click="clearRecommendations">
          <el-icon class="mr-1"><Delete /></el-icon>
          清空
        </el-button>
        <el-button type="primary" @click="printAll">
          <el-icon class="mr-1"><Printer /></el-icon>
          打印全部
        </el-button>
      </div>
    </div>
  </StudentLayout>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import { ElMessage } from 'element-plus';
import { MagicStick, Loading, Plus, Printer, Delete } from '@element-plus/icons-vue';
import StudentLayout from '../components/StudentLayout.vue';
import axios from 'axios';

const route = useRoute();
const studentId = route.params.id as string;

const exams = ref<any[]>([]);
const selectedExam = ref('');
const generating = ref(false);
const recommendations = ref<any[]>([]);

// Load student's exams
onMounted(async () => {
  try {
    const res = await axios.get(`/api/student-answers/student/${studentId}`);
    exams.value = res.data.map((item: any) => ({
      _id: item.examId,
      name: item.exam?.name || '未知试卷',
    }));
    if (exams.value.length > 0) {
      selectedExam.value = exams.value[0]._id;
    }
  } catch (error) {
    console.error('Failed to load exams:', error);
  }
});

const generateRecommendations = async () => {
  if (!selectedExam.value) {
    ElMessage.warning('请选择一场考试');
    return;
  }

  generating.value = true;
  try {
    const res = await axios.post('/api/mistake-book/recommend/similar-problems', {
      studentId,
      examId: selectedExam.value,
      count: 3,
      difficultyAdjustment: 'same',
    });
    recommendations.value = res.data;
    ElMessage.success('生成成功！');
  } catch (error) {
    console.error('Failed to generate recommendations:', error);
    ElMessage.error('生成失败，请重试');
  } finally {
    generating.value = false;
  }
};

const getDifficultyType = (difficulty: number) => {
  if (difficulty <= 2) return 'success';
  if (difficulty <= 3) return 'warning';
  return 'danger';
};

const addToPractice = (problem: any) => {
  ElMessage.success('已加入练习列表');
};

const printProblem = (problem: any) => {
  window.print();
};

const printAll = () => {
  window.print();
};

const clearRecommendations = () => {
  recommendations.value = [];
};
</script>

<style scoped>
.line-clamp-2 {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
