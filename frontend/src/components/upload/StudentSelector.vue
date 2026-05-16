<template>
  <div class="h-full flex flex-col">
    <!-- Filter Bar -->
    <div class="bg-white p-4 rounded-xl shadow-sm mb-4">
      <div class="flex flex-wrap gap-3">
        <el-input
          v-model="filters.search"
          placeholder="搜索姓名或学号"
          clearable
          class="w-64"
          @input="debouncedFilter"
        >
          <template #prefix><el-icon><Search /></el-icon></template>
        </el-input>

        <el-select v-model="filters.grade" placeholder="年级" clearable @change="handleGradeChange">
          <el-option v-for="g in grades" :key="g" :label="g" :value="g" />
        </el-select>

        <el-select v-model="filters.class" placeholder="班级" clearable :disabled="!filters.grade">
          <el-option v-for="c in availableClasses" :key="c" :label="c" :value="c" />
        </el-select>

        <el-select v-model="filters.status" placeholder="上传状态" clearable>
          <el-option label="全部" value="all" />
          <el-option label="已上传" value="uploaded" />
          <el-option label="未上传" value="not_uploaded" />
        </el-select>

        <el-button @click="resetFilters">重置</el-button>
      </div>
    </div>

    <!-- Student Grid -->
    <div class="flex-1 overflow-y-auto">
      <div v-if="loading" class="flex justify-center py-20">
        <el-icon class="animate-spin text-4xl text-indigo-500"><Loading /></el-icon>
      </div>

      <div v-else-if="filteredStudents.length === 0" class="text-center py-20 text-gray-400">
        <el-icon class="text-6xl mb-4 opacity-50"><User /></el-icon>
        <p>没有找到匹配的学生</p>
      </div>

      <div v-else class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
        <StudentCard
          v-for="student in filteredStudents"
          :key="student._id"
          :ref="el => { if (el && student._id === autoFocusStudentId) studentCardRef = el }"
          :student="student"
          :is-selected="selectedId === student._id"
          :has-uploaded="student.hasUploaded"
          @select="handleSelect"
        />
      </div>
    </div>

    <!-- Pagination -->
    <div class="mt-4 flex justify-center">
      <el-pagination
        v-model:current-page="pagination.page"
        v-model:page-size="pagination.pageSize"
        :total="pagination.total"
        layout="prev, pager, next"
        @change="fetchStudents"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue';
import { Search, Loading, User } from '@element-plus/icons-vue';
import StudentCard from './StudentCard.vue';
import axios from 'axios';

const props = defineProps<{
  autoFocusStudentId?: string;
}>();

interface Student {
  _id: string;
  name: string;
  studentNumber: string;
  grade: string;
  class: string;
  avatar?: string;
  hasUploaded?: boolean;
}

const emit = defineEmits<{
  (e: 'select', student: Student): void;
}>();

// Filters
const filters = ref({
  search: '',
  grade: '',
  class: '',
  status: 'all' as 'all' | 'uploaded' | 'not_uploaded'
});

const grades = ['高一', '高二', '高三'];
const availableClasses = computed(() => {
  if (!filters.value.grade) return [];
  // 根据年级返回班级列表
  return ['1班', '2班', '3班', '4班', '5班', '6班', '7班', '8班', '9班', '10班'];
});

// Data
const students = ref<any[]>([]);
const loading = ref(false);
const selectedId = ref('');
const pagination = ref({ page: 1, pageSize: 20, total: 0 });

// Refs
const studentCardRef = ref<any>(null);

// Debounced filter function
let debounceTimer: ReturnType<typeof setTimeout>;
const debouncedFilter = () => {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    pagination.value.page = 1;
    applyFilters();
  }, 300);
};

// Filtered students (client-side filtering for now)
const filteredStudents = computed(() => {
  return students.value.filter(s => {
    // Search filter
    if (filters.value.search) {
      const search = filters.value.search.toLowerCase();
      const match = s.name?.toLowerCase().includes(search) ||
                    s.studentNumber?.toLowerCase().includes(search);
      if (!match) return false;
    }

    // Grade filter
    if (filters.value.grade && s.grade !== filters.value.grade) return false;

    // Class filter
    if (filters.value.class && s.class !== filters.value.class) return false;

    // Status filter
    if (filters.value.status !== 'all') {
      const hasUploaded = s.hasUploaded;
      if (filters.value.status === 'uploaded' && !hasUploaded) return false;
      if (filters.value.status === 'not_uploaded' && hasUploaded) return false;
    }

    return true;
  });
});

// Methods
const handleGradeChange = () => {
  filters.value.class = '';
};

const resetFilters = () => {
  filters.value = { search: '', grade: '', class: '', status: 'all' };
};

const applyFilters = () => {
  // Client-side filtering is applied via computed property
};

const handleSelect = (student: any) => {
  selectedId.value = student._id;
  emit('select', student);
};

const fetchStudents = async () => {
  loading.value = true;
  try {
    const res = await axios.get('/api/students', {
      params: {
        page: pagination.value.page,
        pageSize: pagination.value.pageSize
      }
    });
    // Backend returns { data, total, page, pageSize, totalPages }
    students.value = res.data.data || res.data;
    pagination.value.total = res.data.total || res.data.length || 0;

    // Mock hasUploaded for now (in real implementation, fetch from student-answers)
    students.value.forEach(s => {
      s.hasUploaded = Math.random() > 0.5;
    });
  } catch (error) {
    console.error('Failed to fetch students:', error);
  } finally {
    loading.value = false;
  }
};

// Auto focus student from URL
onMounted(() => {
  fetchStudents().then(() => {
    if (props.autoFocusStudentId) {
      selectedId.value = props.autoFocusStudentId;
      // Scroll to student after render
      setTimeout(() => {
        if (studentCardRef.value?.$el) {
          studentCardRef.value.$el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 100);
    }
  });
});

watch(() => props.autoFocusStudentId, (newId) => {
  if (newId) {
    selectedId.value = newId;
  }
});
</script>
