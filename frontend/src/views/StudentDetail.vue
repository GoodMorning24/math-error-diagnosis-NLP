<template>
  <div class="p-8 max-w-7xl mx-auto">
    <div v-if="student" class="mb-8">
      <el-breadcrumb separator="/" class="mb-4">
        <el-breadcrumb-item :to="{ path: '/students' }">学生管理</el-breadcrumb-item>
        <el-breadcrumb-item>{{ student.name }} 详情</el-breadcrumb-item>
      </el-breadcrumb>
      
      <div class="flex justify-between items-end">
        <div>
          <h1 class="text-3xl font-bold text-gray-900">{{ student.name }}</h1>
          <p class="text-gray-500 mt-1">{{ student.studentNumber }} | {{ student.grade }}{{ student.class }}</p>
        </div>
        <div class="space-x-2">
          <el-button type="primary" @click="generateReport(null)" :loading="generating">
            生成全阶段学习报告
          </el-button>
        </div>
      </div>
    </div>

    <el-tabs v-model="activeTab">
      <!-- Exam History Tab -->
      <el-tab-pane label="考试历史" name="exams">
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <el-card v-for="answer in examAnswers" :key="answer._id" shadow="hover" class="cursor-pointer" @click="viewAnswer(answer)">
            <template #header>
              <div class="flex justify-between items-start">
                <span class="font-bold">{{ getExamName(answer.examId) }}</span>
                <el-tag :type="getStatusTag(answer.status)">{{ answer.status }}</el-tag>
              </div>
            </template>
            <div class="text-sm text-gray-600 space-y-2">
              <div class="flex justify-between">
                <span>平均得分:</span>
                <span class="font-bold text-indigo-600">{{ calculateScore(answer) }}分</span>
              </div>
              <div class="flex justify-between">
                <span>考试时间:</span>
                <span>{{ formatDate(answer.createdAt) }}</span>
              </div>
            </div>
            <div class="mt-4 pt-4 border-t flex justify-end">
              <el-button size="small" type="success" plain @click.stop="generateReport(answer.examId)">
                单次分析报告
              </el-button>
            </div>
          </el-card>
        </div>
      </el-tab-pane>

      <!-- Knowledge Reports Tab -->
      <el-tab-pane label="知识点地图 & 报告" name="reports">
        <div v-if="reports.length === 0" class="py-20 text-center text-gray-400">
          <el-empty description="暂无报告，请点击上方按钮生成" />
        </div>
        <div v-else class="space-y-8">
          <el-card v-for="report in reports" :key="report._id" shadow="never" class="border-gray-200">
            <template #header>
              <div class="flex justify-between items-center">
                <div class="flex items-center gap-4">
                  <span class="font-bold">
                    {{ report.type === 'single' ? '单次考试分析' : '阶段性分析报告' }}
                    <span class="text-gray-400 font-normal text-sm ml-2">({{ formatDate(report.createdAt) }})</span>
                  </span>
                  <el-tag v-if="report.score !== undefined" type="success" effect="dark">
                    得分: {{ report.score }} / {{ report.totalScore }}
                  </el-tag>
                </div>
                <el-button type="primary" link @click="printReport(report)">打印报告</el-button>
              </div>
            </template>
            
            <div class="grid grid-cols-1 lg:grid-cols-2 gap-8">
              <!-- Knowledge Map (Visualization Placeholder) -->
              <div>
                <h4 class="font-bold mb-4">知识点得分分布</h4>
                <div class="space-y-4">
                  <div v-for="(data, kpId) in report.knowledgeMap" :key="kpId" class="space-y-1">
                    <div class="flex justify-between text-xs">
                      <span>{{ data.name || kpId }}</span>
                      <span>{{ data.score }}/{{ data.total }} ({{ Math.round(data.score/data.total*100) }}%)</span>
                    </div>
                    <el-progress :percentage="Math.round(data.score/data.total*100)" :color="getProgressColor(data.score/data.total)" />
                  </div>
                </div>
              </div>

              <!-- AI Analysis -->
              <div class="space-y-6">
                <div>
                  <h4 class="font-bold text-red-600 flex items-center mb-2">
                    <el-icon class="mr-1"><Warning /></el-icon> 薄弱环节
                  </h4>
                  <div class="flex flex-wrap gap-2">
                    <el-tag v-for="w in report.weaknesses" :key="w" type="danger" effect="plain">{{ w }}</el-tag>
                  </div>
                </div>
                <div>
                  <h4 class="font-bold text-emerald-600 flex items-center mb-2">
                    <el-icon class="mr-1"><Checked /></el-icon> 优势知识点
                  </h4>
                  <div class="flex flex-wrap gap-2">
                    <el-tag v-for="s in report.strengths" :key="s" type="success" effect="plain">{{ s }}</el-tag>
                  </div>
                </div>
                <div>
                  <h4 class="font-bold text-indigo-600 mb-2">AI 深度分析</h4>
                  <p class="text-sm text-gray-700 leading-relaxed bg-indigo-50 p-4 rounded-lg">
                    {{ report.analysis }}
                  </p>
                </div>
              </div>
            </div>
          </el-card>
        </div>
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import axios from 'axios';
import { ElMessage } from 'element-plus';
import { Warning, Checked } from '@element-plus/icons-vue';
import dayjs from 'dayjs';

const route = useRoute();
const router = useRouter();
const studentId = route.params.id as string;

const student = ref<any>(null);
const examAnswers = ref<any[]>([]);
const exams = ref<any[]>([]);
const reports = ref<any[]>([]);
const activeTab = ref('exams');
const generating = ref(false);

const fetchStudent = async () => {
  const res = await axios.get(`/api/students`);
  student.value = res.data.find((s: any) => s._id === studentId);
};

const fetchExams = async () => {
  const res = await axios.get('/api/exams');
  exams.value = res.data;
};

const fetchAnswers = async () => {
  const res = await axios.get(`/api/student-answers?examId=`); // Need endpoint to get all answers for a student
  // Mocking for now as existing endpoint requires examId
  // In reality, we'd add /api/student-answers/student/:id
  const allAnswers = await axios.get('/api/student-answers'); // This is a bit slow but okay for MVP
  examAnswers.value = allAnswers.data.filter((a: any) => a.studentId === studentId);
};

const fetchReports = async () => {
  const res = await axios.get(`/api/students/${studentId}/reports`);
  reports.value = res.data;
};

const generateReport = async (examId: string | null) => {
  generating.value = true;
  try {
    await axios.post(`/api/students/${studentId}/reports`, { examId });
    ElMessage.success('报告生成成功');
    fetchReports();
    activeTab.value = 'reports';
  } catch (error) {
    ElMessage.error('生成失败');
  } finally {
    generating.value = false;
  }
};

const getExamName = (id: string) => exams.value.find(e => e._id === id)?.name || '未知考试';
const getStatusTag = (s: string) => s === 'completed' ? 'success' : 'info';
const formatDate = (d: string) => dayjs(d).format('YYYY-MM-DD HH:mm');
const getProgressColor = (p: number) => {
  if (p < 0.6) return '#F56C6C';
  if (p < 0.8) return '#E6A23C';
  return '#67C23A';
};

const calculateScore = (answer: any) => {
  let total = 0;
  answer.answers.forEach((a: any) => {
    if (a.gradingResults?.length > 0) {
      total += Math.max(...a.gradingResults.map((r: any) => r.score));
    }
  });
  return total;
};

const viewAnswer = (answer: any) => {
  router.push({ path: '/grading', query: { examId: answer.examId, studentAnswerId: answer._id } });
};

const printReport = (report: any) => {
  window.print();
};

onMounted(() => {
  fetchStudent();
  fetchExams();
  fetchAnswers();
  fetchReports();
});
</script>

<style scoped>
@media print {
  .no-print { display: none; }
  .el-card { border: none !important; }
}
</style>
