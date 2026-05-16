<template>
  <div class="min-h-screen bg-gray-50">
    <!-- Student Header Info -->
    <div class="bg-white shadow-sm border-b sticky top-0 z-50">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <!-- Top Row: Back Button + Student Info -->
        <div class="flex items-center justify-between h-16">
          <div class="flex items-center gap-4">
            <el-button link @click="$router.push('/students')">
              <el-icon size="20"><ArrowLeft /></el-icon>
              <span class="ml-1">返回学生列表</span>
            </el-button>
            <div class="h-6 w-px bg-gray-200"></div>
            <div v-if="student" class="flex items-center gap-3">
              <el-avatar :size="36" class="bg-indigo-600 text-white font-medium">
                {{ student.name?.charAt(0) }}
              </el-avatar>
              <div>
                <div class="flex items-center gap-2">
                  <span class="font-semibold text-gray-900">{{ student.name }}</span>
                  <el-tag size="small" type="info">{{ student.studentNumber }}</el-tag>
                </div>
                <div class="text-xs text-gray-500">
                  {{ student.grade }} · {{ student.class }} · {{ student.school || '未设置学校' }}
                </div>
              </div>
            </div>
          </div>

          <!-- Quick Stats -->
          <div v-if="studentStats" class="hidden md:flex items-center gap-6 text-sm">
            <div class="flex items-center gap-2">
              <span class="text-gray-500">考试次数:</span>
              <span class="font-semibold text-indigo-600">{{ studentStats.examCount }}</span>
            </div>
            <div class="flex items-center gap-2">
              <span class="text-gray-500">平均分:</span>
              <span class="font-semibold" :class="getScoreColor(studentStats.averageScore)">
                {{ studentStats.averageScore?.toFixed(1) }}
              </span>
            </div>
          </div>
        </div>

        <!-- Navigation Tabs -->
        <div class="flex space-x-1 -mb-px">
          <router-link
            v-for="tab in tabs"
            :key="tab.name"
            :to="tab.path"
            :class="[
              'group inline-flex items-center gap-2 px-6 py-4 text-sm font-medium border-b-2 transition-colors',
              isActive(tab.path)
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            ]"
          >
            <span>{{ tab.label }}</span>
          </router-link>
        </div>
      </div>
    </div>

    <!-- Main Content -->
    <main class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <slot />
    </main>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import axios from 'axios';

const route = useRoute();
const router = useRouter();
const studentId = route.params.id as string;
const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001';

const student = ref<any>(null);
const studentStats = ref<any>({ examCount: 0, averageScore: 0 });

const tabs = [
  {
    name: 'exams',
    label: '试卷管理',
    path: `/students/${studentId}/exams`
  },
  {
    name: 'mistakes',
    label: '错题诊断',
    path: `/students/${studentId}/mistakes`
  },
  {
    name: 'recommend',
    label: '变式推荐',
    path: `/students/${studentId}/recommend`
  },
  {
    name: 'strategy',
    label: '备考规划',
    path: `/students/${studentId}/strategy`
  },
  {
    name: 'print',
    label: '打印下载',
    path: `/students/${studentId}/print`
  }
];

const isActive = (path: string) => {
  return route.path === path;
};

const getScoreColor = (score: number) => {
  if (score >= 90) return 'text-green-600';
  if (score >= 75) return 'text-blue-600';
  if (score >= 60) return 'text-orange-600';
  return 'text-red-600';
};

const fetchStudent = async () => {
  try {
    const res = await axios.get(`${BASE_URL}/api/students/${studentId}`);
    student.value = res.data;
  } catch (error) {
    console.error('获取学生信息失败:', error);
  }
};

const fetchStudentStats = async () => {
  try {
    const res = await axios.get(`${BASE_URL}/api/student-answers/student/${studentId}`);
    const answers = res.data || [];
    const examCount = answers.length;
    const averageScore = examCount > 0
      ? answers.reduce((sum: number, a: any) => sum + (a.score || 0), 0) / examCount
      : 0;
    studentStats.value = { examCount, averageScore };
  } catch (error) {
    console.error('获取学生统计失败:', error);
  }
};

onMounted(() => {
  fetchStudent();
  fetchStudentStats();
});

// Reload stats when route changes
watch(() => route.path, () => {
  fetchStudentStats();
});
</script>
