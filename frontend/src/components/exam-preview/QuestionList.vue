<template>
  <div class="question-list">
    <QuestionCard
      v-for="question in filteredQuestions"
      :key="question.number"
      :question="question"
      :all-questions="questionsRef"
      :exam-id="examId"
      :is-current="currentNumber === question.number"
      :has-annotation="annotations[question.number]?.expanded"
      :history-count="getHistoryCount(question.number)"
      :correctness-rate="getCorrectnessRate(question.number)"
      :is-loading-ai="annotations[question.number]?.loading"
      @update:score="(q, score) => emit('update:score', q, score)"
      @edit="emit('edit', $event)"
      @toggle-annotation="emit('toggle-annotation', $event)"
      @refresh-ai="emit('refresh-ai', $event)"
      @analyze-difficulty="emit('analyze-difficulty', $event)"
      @analyze-extension="emit('analyze-extension', $event)"
      @sync-to-bank="emit('sync-to-bank', $event)"
      @edit-answer="emit('edit-answer', $event)"
    />

    <!-- Empty State -->
    <div v-if="filteredQuestions.length === 0" class="py-12 text-center text-gray-400">
      <el-icon class="text-5xl mb-3"><Document /></el-icon>
      <p>暂无题目</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { Document } from '@element-plus/icons-vue';
import QuestionCard from './QuestionCard.vue';
import type { Question } from '@/shared/types';
import type { QuestionAnnotation } from '@/types/ai';

interface Props {
  questions: Question[];
  currentNumber?: number;
  annotations: Record<number, QuestionAnnotation>;
  filterType?: 'all' | 'pending' | 'completed';
  examId: string;
}

const props = withDefaults(defineProps<Props>(), {
  currentNumber: undefined,
  filterType: 'all',
});

const emit = defineEmits<{
  'update:score': [question: Question, score: number];
  'edit': [question: Question];
  'toggle-annotation': [question: Question];
  'refresh-ai': [question: Question];
  'analyze-difficulty': [question: Question];
  'analyze-extension': [question: Question];
  'sync-to-bank': [question: Question];
  'edit-answer': [question: Question];
}>();

// Convert questions array to a ref for QuestionCard
const questionsRef = computed(() => props.questions);

/**
 * Filtered questions based on filter type
 */
const filteredQuestions = computed(() => {
  if (props.filterType === 'all') {
    return props.questions;
  }
  if (props.filterType === 'pending') {
    return props.questions.filter(q => !q.standardAnswer);
  }
  if (props.filterType === 'completed') {
    return props.questions.filter(q => q.standardAnswer);
  }
  return props.questions;
});

/**
 * Get history count for a question
 */
function getHistoryCount(questionNumber: number): number {
  return props.annotations[questionNumber]?.results?.length || 0;
}

/**
 * Get correctness rate for a question
 */
function getCorrectnessRate(questionNumber: number): number {
  const annotation = props.annotations[questionNumber];
  if (!annotation?.results?.length) return 0;

  const question = props.questions.find(q => q.number === questionNumber);
  if (!question?.standardAnswer) return 0;

  const correct = annotation.results.filter(
    r => r.success && r.answer?.trim().toLowerCase() === question.standardAnswer!.trim().toLowerCase()
  ).length;

  return Math.round((correct / annotation.results.length) * 100);
}
</script>

<style scoped>
.question-list {
  /* Container styles */
}
</style>
