<template>
  <div
    class="relative p-4 rounded-xl border-2 cursor-pointer transition-all hover:shadow-md"
    :class="isSelected ? 'border-indigo-600 bg-indigo-50' : 'border-gray-200 bg-white'"
    @click="$emit('select', student)"
  >
    <!-- Selection Indicator -->
    <div
      v-if="isSelected"
      class="absolute -top-2 -right-2 w-6 h-6 bg-indigo-600 rounded-full flex items-center justify-center"
    >
      <el-icon class="text-white text-sm"><Check /></el-icon>
    </div>

    <!-- Avatar -->
    <div class="flex justify-center mb-3">
      <el-avatar
        :size="64"
        :src="student.avatar"
        class="bg-gradient-to-br from-indigo-500 to-purple-600 text-white text-2xl"
      >
        {{ student.name?.charAt(0) }}
      </el-avatar>
    </div>

    <!-- Info -->
    <div class="text-center">
      <h3 class="font-bold text-gray-900 truncate">{{ student.name }}</h3>
      <p class="text-sm text-gray-500 mt-1">{{ student.studentNumber }}</p>
      <p class="text-xs text-gray-400">{{ student.grade }} {{ student.class }}</p>
    </div>

    <!-- Status Tag -->
    <div class="mt-3 flex justify-center">
      <el-tag
        :type="hasUploaded ? 'success' : 'info'"
        size="small"
        effect="plain"
      >
        <el-icon class="mr-1"><component :is="hasUploaded ? CircleCheck : CircleClose" /></el-icon>
        {{ hasUploaded ? '已上传' : '未上传' }}
      </el-tag>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Check, CircleCheck, CircleClose } from '@element-plus/icons-vue';

interface Student {
  _id: string;
  name: string;
  studentNumber: string;
  grade: string;
  class: string;
  avatar?: string;
}

const props = defineProps<{
  student: Student;
  isSelected: boolean;
  hasUploaded: boolean;
}>();

const emit = defineEmits<{
  (e: 'select', student: Student): void;
}>();
</script>
