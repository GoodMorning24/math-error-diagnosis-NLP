<template>
  <div class="bg-white rounded-xl shadow-lg border border-gray-100 overflow-hidden flex flex-col h-full transition-all hover:shadow-xl">
    <!-- Header: Status & Info -->
    <div class="px-4 py-3 border-b bg-gray-50 flex justify-between items-center">
      <div class="flex items-center gap-2">
        <span 
          class="px-2 py-0.5 rounded text-xs font-bold uppercase tracking-wide"
          :class="statusColor"
        >
          {{ statusText }}
        </span>
        <span class="text-xs text-gray-400">错误次数: {{ mistake.errorCount }}</span>
      </div>
      <div class="flex gap-2">
         <!-- Knowledge Type Tag -->
         <span v-if="mistake.analysis?.causeType" 
           class="text-xs px-2 py-0.5 rounded border"
           :class="mistake.analysis.isKnowledgeBased ? 'bg-red-50 text-red-600 border-red-100' : 'bg-yellow-50 text-yellow-600 border-yellow-100'"
         >
           {{ mistake.analysis.isKnowledgeBased ? '🧠 知识盲区' : '⚡️ 非知识性' }}
         </span>
      </div>
    </div>

    <!-- Body: Question Content -->
    <div class="flex-1 p-6 overflow-y-auto bg-white relative">
      <!-- Image Mode -->
      <div v-if="displayImage" class="flex justify-center mb-4">
        <img :src="displayImage" class="max-w-full rounded border hover:scale-[1.02] transition-transform cursor-zoom-in" alt="Mistake" />
      </div>

      <!-- Text Mode -->
      <div v-if="questionText" class="prose prose-sm max-w-none text-gray-800">
        <p class="whitespace-pre-wrap">{{ questionText }}</p>
      </div>

      <!-- Fallback -->
      <div v-if="!displayImage && !questionText" class="flex items-center justify-center h-40 text-gray-400 bg-gray-50 rounded border-2 border-dashed">
        暂无题目内容
      </div>
      
      <!-- Diagnosis Overlay (Back side / Toggle) -->
      <div v-if="showDiagnosis" class="absolute inset-0 bg-white/95 backdrop-blur-sm p-6 z-10 animate-fade-in overflow-y-auto">
        <h3 class="font-bold text-gray-900 mb-4 flex items-center gap-2">
          🩺 深度分析报告
          <span class="text-xs bg-blue-100 text-blue-600 px-2 py-1 rounded">{{ mistake.analysis?.confidence ? (mistake.analysis.confidence * 100).toFixed(0) + '%' : '0%' }} 置信度</span>
        </h3>
        
        <div class="space-y-4 text-sm">
          <div>
             <span class="text-gray-500 block mb-1">错误类型:</span>
             <span class="inline-block bg-gray-100 px-2 py-1 rounded text-gray-700 font-medium">
               {{ mistake.analysis?.errorCategory || '未分类' }}
             </span>
          </div>
          
          <div>
            <span class="text-gray-500 block mb-1">核心归因:</span>
            <div class="font-medium text-gray-800 bg-gray-50 p-2 rounded border border-gray-100">
              {{ mistake.analysis?.verifiedCause || '分析中...' }}
            </div>
          </div>

          <div v-if="mistake.analysis?.knowledgePoints?.length">
            <span class="text-gray-500 block mb-1">涉及知识点:</span>
            <div class="flex flex-wrap gap-1">
              <span v-for="kp in mistake.analysis.knowledgePoints" :key="kp" class="bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded text-xs">
                {{ kp }}
              </span>
            </div>
          </div>

          <div class="pt-4 border-t">
            <button @click="emit('start-review')" class="w-full bg-blue-600 text-white py-2 rounded hover:bg-blue-700 shadow-sm transition">
              开始变式训练
            </button>
          </div>
        </div>
        
        <button @click="showDiagnosis = false" class="absolute top-2 right-2 text-gray-400 hover:text-gray-600 p-1 hover:bg-gray-100 rounded">✕</button>
      </div>
    </div>

    <!-- Footer: Actions -->
    <div class="p-4 border-t bg-gray-50 flex justify-between items-center">
      <div class="text-xs text-gray-500">
        难度: <span class="text-yellow-500">{{ '★'.repeat(mistake.analysis?.difficultyLevel || 3) }}</span>
      </div>
      
      <div class="flex gap-2">
         <button @click="showDiagnosis = !showDiagnosis" class="text-indigo-600 text-sm hover:text-indigo-800 font-medium">
           {{ showDiagnosis ? '隐藏诊断' : '查看诊断' }}
         </button>
         <button class="bg-white border border-gray-300 text-gray-700 px-3 py-1 rounded text-sm hover:bg-gray-50 shadow-sm">
           详情
         </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import type { StudentMistake } from '../api/types';
import { MistakeStatus } from '../api/types';

const props = defineProps<{
  mistake: StudentMistake;
}>();

const emit = defineEmits(['attribute', 'review', 'start-review']);
const showDiagnosis = ref(false);

// Resolving Source Content
const displayImage = computed(() => props.mistake.sourceReference?.imageUrl);
const questionText = computed(() => {
  if (typeof props.mistake.questionId === 'object' && props.mistake.questionId?.content) {
    return props.mistake.questionId.content;
  }
  return props.mistake.sourceReference?.ocrText || '';
});

const statusText = computed(() => {
  const map: Record<string, string> = {
    [MistakeStatus.OPEN]: '待处理',
    [MistakeStatus.ANALYZING]: '分析中',
    [MistakeStatus.EXPLAINED]: '已讲解',
    [MistakeStatus.FIXED]: '已修正',
    [MistakeStatus.MASTERED]: '已掌握',
    [MistakeStatus.RELAPSE]: '复发警报',
    [MistakeStatus.NEW]: '待处理(Old)'
  };
  return map[props.mistake.status] || props.mistake.status;
});

const statusColor = computed(() => {
  switch (props.mistake.status) {
    case MistakeStatus.OPEN: 
    case MistakeStatus.NEW:
      return 'bg-blue-100 text-blue-700';
    case MistakeStatus.ANALYZING: return 'bg-purple-100 text-purple-700';
    case MistakeStatus.EXPLAINED: return 'bg-yellow-100 text-yellow-700';
    case MistakeStatus.FIXED: return 'bg-green-100 text-green-700';
    case MistakeStatus.MASTERED: return 'bg-emerald-100 text-emerald-800';
    case MistakeStatus.RELAPSE: return 'bg-red-100 text-red-700 animate-pulse';
    default: return 'bg-gray-100 text-gray-600';
  }
});
</script>

<style scoped>
.animate-fade-in {
  animation: fadeIn 0.2s ease-out;
}
@keyframes fadeIn {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
}
</style>
