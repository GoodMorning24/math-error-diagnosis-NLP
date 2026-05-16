<template>
  <div class="question-navigator">
    <div class="flex items-center justify-between mb-3">
      <h4 class="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center">
        <el-icon class="mr-1"><Grid /></el-icon> 题目导航
      </h4>
      <div class="flex gap-2 text-[10px]">
        <div class="flex items-center gap-1">
          <span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
          <span class="text-gray-400">有标准答案</span>
        </div>
        <div class="flex items-center gap-1">
          <span class="w-1.5 h-1.5 rounded-full bg-gray-300"></span>
          <span class="text-gray-400">无标准答案</span>
        </div>
      </div>
    </div>
    <div class="flex flex-wrap gap-1.5 max-h-[120px] overflow-y-auto pr-1">
      <div
        v-for="q in questions"
        :key="q.number"
        @click="$emit('select', q.number)"
        class="question-nav-item w-7 h-7 flex items-center justify-center rounded border text-[10px] font-bold cursor-pointer transition-all duration-200"
        :class="getNavClass(q)"
        :title="`第 ${q.number} 题`"
      >
        {{ q.number }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
// import { ref } from 'vue';
import { Grid } from '@element-plus/icons-vue';
import type { Question } from '@/shared/types';
import type { QuestionAnnotation } from '@/types/ai';

interface Props {
  questions: Question[];
  annotations: Record<number, QuestionAnnotation>;
  currentNumber?: number;
}

const props = defineProps<Props>();

defineEmits<{
  select: [number: number];
}>();

/**
 * Get CSS class for a question navigation item
 */
function getNavClass(question: Question): string {
  const classes: string[] = [];

  // Has standard answer
  if (question.standardAnswer) {
    classes.push('bg-emerald-100', 'border-emerald-300', 'text-emerald-700');
  } else {
    classes.push('bg-gray-100', 'border-gray-200', 'text-gray-600');
  }

  // Current question
  if (question.number === props.currentNumber) {
    classes.push('ring-2', 'ring-indigo-500', 'ring-offset-1');
  }

  // Has annotation
  const annotation = props.annotations[question.number];
  if (annotation?.expanded) {
    classes.push('bg-indigo-100', 'border-indigo-300', 'text-indigo-700');
  }

  // Hover effect (always add)
  classes.push('hover:border-indigo-400', 'hover:shadow-sm');

  return classes.join(' ');
}
</script>

<style scoped>
.question-navigator {
  /* Container styles */
}

.question-nav-item {
  /* Individual item styles handled by classes */
}
</style>
