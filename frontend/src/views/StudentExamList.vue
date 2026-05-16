<template>
  <StudentLayout>
    <div class="space-y-4">
      <!-- Filters & Actions -->
      <el-card shadow="never" class="!rounded-xl !border-0 !bg-transparent">
        <div class="flex flex-wrap items-center justify-between gap-4">
          <div class="flex items-center gap-2 text-sm text-gray-500">
            <span class="font-medium text-gray-900">{{ filteredAnswers.length }}</span> 份试卷
          </div>
          <el-button type="primary" @click="goToUpload">
            <el-icon class="mr-1"><Upload /></el-icon>
            上传答卷
          </el-button>
        </div>
        <div class="mt-4 flex flex-wrap items-center gap-3">
          <el-form :inline="true" class="mb-0">
          <el-form-item label="学科" class="mb-0">
            <el-select
              v-model="filters.subject"
              placeholder="全部学科"
              clearable
              @change="filterAnswers"
              style="width: 140px"
            >
              <el-option label="数学" value="数学" />
              <el-option label="语文" value="语文" />
              <el-option label="英语" value="英语" />
              <el-option label="物理" value="物理" />
              <el-option label="化学" value="化学" />
            </el-select>
          </el-form-item>
          <el-form-item label="时间范围" class="mb-0">
            <el-date-picker
              v-model="filters.dateRange"
              type="daterange"
              range-separator="至"
              start-placeholder="开始日期"
              end-placeholder="结束日期"
              @change="filterAnswers"
              value-format="YYYY-MM-DD"
            />
          </el-form-item>
          <el-form-item class="mb-0">
            <el-button @click="resetFilters">
              <el-icon class="mr-1"><Refresh /></el-icon>
              重置筛选
            </el-button>
          </el-form-item>
        </el-form>
        </div>
      </el-card>

      <!-- Exam List -->
      <div v-if="loading" class="py-20 text-center">
        <el-icon class="text-5xl mb-4 is-loading text-indigo-600"><Loading /></el-icon>
        <p class="text-gray-500">加载试卷数据中...</p>
      </div>

      <div v-else-if="filteredAnswers.length === 0" class="py-20 text-center">
        <el-empty description="暂无试卷记录">
          <template #image>
            <div class="text-6xl mb-4">📚</div>
          </template>
          <p class="text-gray-400 mb-4">该学生还没有上传过答卷</p>
          <el-button type="primary" @click="goToUpload">
            <el-icon class="mr-2"><Upload /></el-icon>
            上传第一份答卷
          </el-button>
        </el-empty>
      </div>

      <div v-else class="grid gap-3">
        <div
          v-for="answer in filteredAnswers"
          :key="answer._id"
          class="bg-white rounded-xl border border-gray-100 p-5 hover:shadow-md hover:border-indigo-100 transition-all duration-200 group"
        >
          <div class="flex flex-col lg:flex-row gap-4">
            <!-- Left: Exam Info -->
            <div class="flex-1 min-w-0">
              <!-- Title Row -->
              <div class="flex items-start justify-between mb-3">
                <div class="flex items-center gap-3">
                  <h3 class="text-base font-semibold text-gray-900">
                    {{ answer.exam?.name || '未命名试卷' }}
                  </h3>
                  <div class="flex items-center gap-1.5">
                    <el-tag size="small" type="primary" effect="light" class="!rounded-md">
                      {{ answer.exam?.subject || '-' }}
                    </el-tag>
                    <el-tag size="small" effect="light" class="!rounded-md" v-if="answer.exam?.grade">
                      {{ answer.exam.grade }}
                    </el-tag>
                    <el-tag
                      size="small"
                      :type="getStatusType(answer.status)"
                      effect="light"
                      class="!rounded-md"
                    >
                      {{ getStatusLabel(answer.status) }}
                    </el-tag>
                  </div>
                </div>
                <div class="text-right flex items-center gap-3">
                  <div class="text-2xl font-bold" :class="getScoreClass(answer)">
                    {{ answer.score?.toFixed(1) || '0.0' }}
                  </div>
                  <div class="text-xs text-gray-400">
                    / {{ answer.totalScore || answer.exam?.totalScore || 0 }} 分
                  </div>
                </div>
              </div>

              <!-- Info Row -->
              <div class="flex flex-wrap items-center gap-4 text-xs text-gray-500 mb-3">
                <span class="flex items-center gap-1.5">
                  <el-icon class="text-gray-400"><Calendar /></el-icon>
                  {{ formatDate(answer.exam?.examDate) || '未设置' }}
                </span>
                <span class="flex items-center gap-1.5">
                  <el-icon class="text-gray-400"><Timer /></el-icon>
                  提交 {{ formatDateTime(answer.createdAt) }}
                </span>
                <span class="flex items-center gap-1.5">
                  <el-icon class="text-gray-400"><DocumentChecked /></el-icon>
                  {{ answer.answers?.length || 0 }} 题
                </span>
              </div>

              <!-- Progress Bar -->
              <div class="flex items-center gap-3">
                <el-progress
                  :percentage="getScorePercentage(answer)"
                  :status="getScoreStatus(answer)"
                  :stroke-width="6"
                  class="flex-1"
                  :show-text="false"
                />
                <el-tag
                  :type="getScoreTagType(answer)"
                  size="small"
                  effect="light"
                  class="!text-xs !rounded-md min-w-[52px] text-center"
                >
                  {{ getScoreLevel(answer) }}
                </el-tag>
              </div>
            </div>

            <!-- Right: Actions -->
            <div class="flex lg:flex-col justify-end gap-1.5 lg:min-w-[120px] lg:border-l lg:border-gray-100 lg:pl-5">
              <el-button
                type="primary"
                size="small"
                @click="viewAnswerDetail(answer)"
                class="flex-1 lg:flex-none !rounded-lg"
              >
                <el-icon class="mr-1"><View /></el-icon>
                查看
              </el-button>
              <el-button
                type="success"
                size="small"
                plain
                @click="viewAnalysis(answer)"
                :disabled="answer.status !== 'completed'"
                class="flex-1 lg:flex-none !rounded-lg"
              >
                <el-icon class="mr-1"><TrendCharts /></el-icon>
                分析
              </el-button>
              <el-button
                type="warning"
                size="small"
                plain
                @click="viewMistakes(answer)"
                class="flex-1 lg:flex-none !rounded-lg"
              >
                <el-icon class="mr-1"><DocumentDelete /></el-icon>
                错题
              </el-button>
              <el-button
                type="danger"
                size="small"
                link
                @click="deleteAnswer(answer)"
                class="opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <el-icon><Delete /></el-icon>
              </el-button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </StudentLayout>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import axios from 'axios';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  Upload,
  Calendar,
  Timer,
  DocumentChecked,
  Loading,
  Refresh,
  View,
  TrendCharts,
  DocumentDelete,
  Delete
} from '@element-plus/icons-vue';
import StudentLayout from '../components/StudentLayout.vue';

const route = useRoute();
const router = useRouter();
const studentId = route.params.id as string;
const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001';

// State
const loading = ref(true);
const studentAnswers = ref<any[]>([]);
const filters = ref({
  subject: '',
  dateRange: null as [string, string] | null
});

// Computed
const filteredAnswers = computed(() => {
  let result = [...studentAnswers.value];

  // Filter by subject
  if (filters.value.subject) {
    result = result.filter(a => a.exam?.subject === filters.value.subject);
  }

  // Filter by date range
  if (filters.value.dateRange) {
    const [start, end] = filters.value.dateRange;
    result = result.filter(a => {
      const examDate = a.exam?.examDate;
      return examDate && examDate >= start && examDate <= end;
    });
  }

  // Sort by exam date (desc)
  return result.sort((a, b) => {
    const dateA = a.exam?.examDate ? new Date(a.exam.examDate).getTime() : 0;
    const dateB = b.exam?.examDate ? new Date(b.exam.examDate).getTime() : 0;
    return dateB - dateA;
  });
});

// Methods
const fetchStudentAnswers = async () => {
  loading.value = true;
  try {
    const res = await axios.get(`${BASE_URL}/api/student-answers/student/${studentId}?uploadedOnly=true`);
    studentAnswers.value = res.data || [];
  } catch (error: any) {
    console.error('获取试卷列表失败:', error);
    if (error.response?.status === 404) {
      studentAnswers.value = [];
    } else {
      ElMessage.error('获取试卷列表失败: ' + (error.response?.data?.message || error.message));
    }
  } finally {
    loading.value = false;
  }
};

const filterAnswers = () => {
  // Computed property handles filtering
};

const resetFilters = () => {
  filters.value = { subject: '', dateRange: null };
};

const formatDate = (date: string | Date) => {
  if (!date) return '';
  return new Date(date).toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
};

const formatDateTime = (date: string | Date) => {
  if (!date) return '';
  return new Date(date).toLocaleString('zh-CN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

const getScorePercentage = (answer: any) => {
  const total = answer.totalScore || answer.exam?.totalScore || 100;
  return Math.round(((answer.score || 0) / total) * 100);
};

const getScoreStatus = (answer: any) => {
  const percentage = getScorePercentage(answer);
  if (percentage >= 90) return 'success';
  if (percentage >= 60) return '';
  return 'exception';
};

const getScoreClass = (answer: any) => {
  const percentage = getScorePercentage(answer);
  if (percentage >= 90) return 'text-green-600';
  if (percentage >= 75) return 'text-blue-600';
  if (percentage >= 60) return 'text-orange-600';
  return 'text-red-600';
};

const getScoreTagType = (answer: any): any => {
  const percentage = getScorePercentage(answer);
  if (percentage >= 90) return 'success';
  if (percentage >= 75) return 'primary';
  if (percentage >= 60) return 'warning';
  return 'danger';
};

const getScoreLevel = (answer: any) => {
  const percentage = getScorePercentage(answer);
  if (percentage >= 90) return '优秀';
  if (percentage >= 75) return '良好';
  if (percentage >= 60) return '及格';
  return '不及格';
};

const getStatusType = (status: string) => {
  const map: Record<string, string> = {
    pending: 'info',
    grading: 'warning',
    completed: 'success',
    failed: 'danger'
  };
  return map[status] || 'info';
};

const getStatusLabel = (status: string) => {
  const map: Record<string, string> = {
    pending: '待批改',
    grading: '批改中',
    completed: '已完成',
    failed: '失败'
  };
  return map[status] || status;
};

const goToUpload = () => {
  router.push({
    name: 'UploadAnswers',
    query: { studentId }
  });
};

const viewAnswerDetail = (answer: any) => {
  router.push({
    name: 'Grading',
    query: { examId: answer.examId, studentId }
  });
};

const viewAnalysis = (answer: any) => {
  router.push({
    name: 'StudentDetail',
    params: { id: studentId },
    query: { examId: answer.examId }
  });
};

const viewMistakes = (answer: any) => {
  router.push({
    name: 'StudentMistakeBook',
    params: { id: studentId }
  });
};

const deleteAnswer = (answer: any) => {
  ElMessageBox.confirm(
    '确定要删除这份答卷吗？此操作不可恢复。',
    '删除确认',
    { type: 'warning', confirmButtonText: '确认删除' }
  ).then(async () => {
    try {
      await axios.delete(`${BASE_URL}/api/student-answers/${answer.examId}/${studentId}`);
      ElMessage.success('删除成功');
      fetchStudentAnswers();
    } catch (error) {
      ElMessage.error('删除失败');
    }
  });
};

onMounted(() => {
  fetchStudentAnswers();
});
</script>
