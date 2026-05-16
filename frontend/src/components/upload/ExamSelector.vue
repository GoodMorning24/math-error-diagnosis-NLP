<template>
  <div class="h-full flex flex-col min-h-0">
    <!-- Student Info Banner -->
    <div class="bg-indigo-50 p-4 rounded-xl mb-4 flex items-center gap-4 flex-shrink-0">
      <el-avatar :size="48" class="bg-indigo-600 text-white">
        {{ student.name?.charAt(0) }}
      </el-avatar>
      <div>
        <h3 class="font-bold text-gray-900">{{ student.name }}</h3>
        <p class="text-sm text-gray-500">{{ student.grade }} {{ student.class }} | 学号: {{ student.studentNumber }}</p>
      </div>
      <el-button class="ml-auto" @click="$emit('back')">重新选择学生</el-button>
    </div>

    <!-- Exam List -->
    <div class="flex-1 overflow-y-auto min-h-0">
      <h4 class="text-sm font-medium text-gray-500 mb-3">选择要上传答卷的考试</h4>

      <div v-if="loading" class="flex justify-center py-20">
        <el-icon class="animate-spin text-4xl text-indigo-500"><Loading /></el-icon>
      </div>

      <div v-else-if="exams.length === 0" class="text-center py-20 text-gray-400">
        <el-icon class="text-6xl mb-4 opacity-50"><Document /></el-icon>
        <p>该学生暂无关联的考试</p>
      </div>

      <div v-else class="space-y-3">
        <div
          v-for="exam in exams"
          :key="exam._id"
          class="p-4 rounded-xl border-2 cursor-pointer transition-all"
          :class="selectedId === exam._id ? 'border-indigo-600 bg-indigo-50' : 'border-gray-200 hover:border-indigo-300'"
          @click="handleSelect(exam)"
        >
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-3">
              <el-radio :model-value="selectedId" :label="exam._id" />
              <div>
                <h5 class="font-medium text-gray-900">{{ exam.name }}</h5>
                <p class="text-sm text-gray-500">{{ formatDate(exam.examDate) }}</p>
              </div>
            </div>

            <div class="flex items-center gap-3">
              <el-tag
                :type="exam.hasUploaded ? 'success' : 'info'"
                effect="plain"
              >
                {{ exam.hasUploaded ? '已上传 ✓' : '未上传' }}
              </el-tag>

              <el-button
                v-if="exam.hasUploaded"
                type="warning"
                size="small"
                plain
                @click.stop="handleReupload(exam)"
              >
                重新上传
              </el-button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Actions -->
    <div class="mt-4 flex justify-end gap-3 border-t pt-4 bg-white flex-shrink-0">
      <el-button @click="$emit('back')">上一步</el-button>
      <el-button
        type="primary"
        size="large"
        :disabled="!selectedId"
        @click="handleConfirm"
      >
        下一步：上传答卷
      </el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { Loading, Document } from '@element-plus/icons-vue';
import axios from 'axios';
import dayjs from 'dayjs';

const props = defineProps<{
  student: any;
}>();

const emit = defineEmits<{
  (e: 'select', data: any): void;
  (e: 'back'): void;
  (e: 'reupload', data: any): void;
}>();

const exams = ref<any[]>([]);
const loading = ref(false);
const selectedId = ref('');

const formatDate = (date: string) => {
  return dayjs(date).format('YYYY年MM月DD日');
};

const fetchExams = async () => {
  loading.value = true;
  try {
    const res = await axios.get(`/api/student-answers/student/${props.student._id}`);
    exams.value = res.data.map((item: any) => {
      // Convert ObjectId to string to ensure type consistency
      const examId = item.examId?.toString ? item.examId.toString() : item.examId;
      return {
        _id: examId,
        name: item.exam?.name || '未知试卷',
        examDate: item.exam?.examDate,
        hasUploaded: item.hasUploaded || item.answers?.length > 0
      };
    });
    console.log('[DEBUG] fetchExams loaded:', exams.value.map(e => ({ _id: e._id, name: e.name })));
  } catch (error) {
    console.error('Failed to fetch exams:', error);
  } finally {
    loading.value = false;
  }
};

const handleSelect = (exam: any) => {
  console.log('[DEBUG] handleSelect called, exam:', exam);
  // Convert ObjectId to string if needed
  const id = exam._id?.toString ? exam._id.toString() : exam._id;
  console.log('[DEBUG] Setting selectedId to:', id, 'type:', typeof id);
  selectedId.value = id;
};

const handleReupload = (exam: any) => {
  const examId = exam._id?.toString ? exam._id.toString() : exam._id;
  selectedId.value = examId;
  emit('reupload', { ...exam, _id: examId, examId: examId, student: props.student });
};

const handleConfirm = () => {
  console.log('[DEBUG] handleConfirm called, selectedId:', selectedId.value);
  const exam = exams.value.find(e => e._id === selectedId.value);
  console.log('[DEBUG] found exam:', exam);
  if (exam) {
    // Ensure exam._id is a string
    const examId = exam._id?.toString ? exam._id.toString() : exam._id;
    const data = { ...exam, _id: examId, examId: examId, student: props.student };
    console.log('[DEBUG] emitting select event with:', data);
    emit('select', data);
  } else {
    console.error('[DEBUG] No exam found for selectedId:', selectedId.value);
    console.log('[DEBUG] Available exams:', exams.value.map(e => ({ _id: e._id, name: e.name })));
  }
};

onMounted(fetchExams);
</script>
