<template>
  <div class="grading-sidebar w-[380px] bg-white shadow-sm rounded-xl overflow-hidden flex flex-col border border-gray-100">
    <!-- Header -->
    <div class="px-4 py-3 bg-white border-b border-gray-100 flex justify-between items-center">
      <h3 class="text-sm font-bold text-gray-800 flex items-center">
        <el-icon class="mr-1.5 text-indigo-600"><DataLine /></el-icon> 批注与统计
      </h3>
      <el-tag size="small" type="info" effect="plain">{{ examName }}</el-tag>
    </div>

    <div class="flex-1 overflow-y-auto custom-scrollbar overscroll-contain">
      <!-- 1. Quick Filters & Navigation -->
      <section class="p-4 border-b border-gray-50">
        <h4 class="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-3 flex justify-between items-center">
          <span>快捷导航</span>
          <div class="flex gap-2">
            <el-checkbox v-model="onlyWrong" size="small" class="!mr-0">只看错题</el-checkbox>
          </div>
        </h4>
        <div class="flex flex-wrap gap-x-3 gap-y-4">
          <div 
            v-for="q in filteredQuestions" 
            :key="q.number"
            class="relative"
          >
            <el-badge 
              :value="getQuestionScore(q)" 
              :type="getBadgeType(q)" 
              class="score-badge"
              :hidden="!hasScore(q)"
            >
              <button 
                @click="scrollToQuestion(q.number)"
                class="w-8 h-8 rounded flex items-center justify-center text-xs font-bold transition-all border"
                :class="getQuestionStatusClass(q)"
              >
                {{ q.number }}
              </button>
            </el-badge>
          </div>
          <div v-if="filteredQuestions.length === 0" class="text-gray-400 text-[10px] italic py-2">
            无符合条件的题目
          </div>
        </div>
      </section>

      <!-- 2. Score Statistics -->
      <section class="p-4 border-b border-gray-100 bg-gray-50/30">
        <h4 class="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-3 flex items-center">
           <el-icon class="mr-1"><PieChart /></el-icon> 得分统计
        </h4>
        <el-tabs v-model="statsTab" class="compact-tabs">
          <el-tab-pane label="总分概览" name="overview">
            <div class="py-2 space-y-4">
              <div class="flex justify-between items-end">
                <div>
                  <div class="text-[10px] text-gray-400">当前学生得分</div>
                  <div class="text-2xl font-black text-indigo-600 leading-none">
                    {{ currentScore }} <span class="text-xs text-gray-400 font-normal">/ {{ totalScore }}</span>
                  </div>
                </div>
                <div class="text-right">
                  <div class="text-[10px] text-gray-400">正确率</div>
                  <div class="text-sm font-bold text-gray-700">{{ Math.round((currentScore/totalScore)*100) || 0 }}%</div>
                </div>
              </div>
              <el-progress 
                :percentage="Math.round((currentScore/totalScore)*100) || 0" 
                :show-text="false" 
                :stroke-width="12"
                stroke-linecap="round"
                class="shadow-inner"
              />
            </div>
          </el-tab-pane>
          <el-tab-pane label="题型分布" name="types">
            <div class="space-y-2 py-2">
              <div v-for="stat in typeStats" :key="stat.type" class="flex justify-between items-center text-xs">
                <span class="text-gray-500">{{ stat.label }}</span>
                <div class="flex items-center gap-2 flex-1 mx-4">
                  <div class="h-1.5 bg-gray-100 rounded-full flex-1 overflow-hidden">
                    <div class="h-full bg-indigo-400" :style="{ width: `${(stat.score/stat.maxScore)*100}%` }"></div>
                  </div>
                </div>
                <span class="font-bold text-gray-700 w-12 text-right">{{ stat.score }}/{{ stat.maxScore }}</span>
              </div>
            </div>
          </el-tab-pane>
        </el-tabs>
      </section>

      <!-- 3. Exam Reports -->
      <section class="p-4">
        <h4 class="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-3 flex items-center">
           <el-icon class="mr-1"><Files /></el-icon> 试卷报告列表
        </h4>
        <div class="space-y-2">
          <div 
            v-for="report in reports" 
            :key="report._id"
            @click="$emit('selectReport', report._id)"
            class="p-2.5 rounded-lg border border-gray-100 hover:border-indigo-200 hover:bg-indigo-50/30 cursor-pointer transition-all group"
            :class="{ 'border-indigo-500 bg-indigo-50': selectedReportId === report._id }"
          >
            <div class="flex justify-between items-center mb-1">
              <span class="text-xs font-bold text-gray-700 group-hover:text-indigo-700 transition-colors">{{ report.studentName }}</span>
              <span class="text-[10px] font-black" :class="report.score >= report.totalScore * 0.6 ? 'text-emerald-500' : 'text-orange-500'">
                {{ report.score }}分
              </span>
            </div>
            <div class="flex justify-between items-center">
              <span class="text-[10px] text-gray-400">{{ formatDate(report.updatedAt) }}</span>
              <el-tag size="small" type="success" v-if="report.status === 'completed'" link>已完成</el-tag>
              <el-tag size="small" type="warning" v-else link>批改中</el-tag>
            </div>
          </div>
          <div v-if="reports.length === 0" class="py-8 text-center text-gray-400">
            <el-icon class="text-2xl mb-1"><Document /></el-icon>
            <p class="text-[10px]">暂无相关报告</p>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { DataLine, PieChart, Files, Document } from '@element-plus/icons-vue';

const props = defineProps<{
  examName: string;
  questions: any[];
  currentStudentAnswer: any;
  reports: any[];
  selectedReportId: string;
}>();

const emit = defineEmits(['selectReport', 'scrollToQuestion']);

const onlyWrong = ref(false);
const statsTab = ref('overview');

const filteredQuestions = computed(() => {
  if (!onlyWrong.value) return props.questions;
  return props.questions.filter(q => {
    const answer = props.currentStudentAnswer?.answers.find((a: any) => a.questionId === q._id);
    if (!answer || !answer.gradingResults?.length) return false;
    return answer.gradingResults.some((r: any) => r.score < q.maxScore);
  });
});

const totalScore = computed(() => {
  return props.questions.reduce((sum, q) => sum + (q.maxScore || 0), 0);
});

const currentScore = computed(() => {
  if (!props.currentStudentAnswer) return 0;
  return props.currentStudentAnswer.answers.reduce((sum: number, a: any) => {
    if (!a.gradingResults || a.gradingResults.length === 0) return sum;
    return sum + (a.gradingResults[0].score || 0);
  }, 0);
});

const typeStats = computed(() => {
  const stats: Record<string, { label: string; score: number; maxScore: number }> = {
    choice: { label: '单选题', score: 0, maxScore: 0 },
    multiple_choice: { label: '多选题', score: 0, maxScore: 0 },
    fill: { label: '填空题', score: 0, maxScore: 0 },
    essay: { label: '解答题', score: 0, maxScore: 0 }
  };

  props.questions.forEach(q => {
    const type = q.type || 'essay';
    if (!stats[type]) stats[type] = { label: type, score: 0, maxScore: 0 };
    stats[type].maxScore += (q.maxScore || 0);
    
    const answer = props.currentStudentAnswer?.answers.find((a: any) => a.questionId === q._id);
    if (answer?.gradingResults?.length) {
      stats[type].score += (answer.gradingResults[0].score || 0);
    }
  });

  return Object.values(stats).filter(s => s.maxScore > 0);
});

const getQuestionStatusClass = (q: any) => {
  const answer = props.currentStudentAnswer?.answers.find((a: any) => a.questionId === q._id);
  if (!answer) return 'bg-gray-50 text-gray-400 border-gray-100';
  if (!answer.gradingResults?.length) return 'bg-indigo-50 text-indigo-400 border-indigo-100';
  
  const isFullScore = answer.gradingResults.every((r: any) => r.score === q.maxScore);
  if (isFullScore) return 'bg-emerald-50 text-emerald-600 border-emerald-200';
  return 'bg-orange-50 text-orange-600 border-orange-200';
};

const getQuestionScore = (q: any) => {
  const answer = props.currentStudentAnswer?.answers.find((a: any) => a.questionId === q._id);
  if (!answer || !answer.gradingResults?.length) return 0;
  return answer.gradingResults[0].score;
};

const hasScore = (q: any) => {
  const answer = props.currentStudentAnswer?.answers.find((a: any) => a.questionId === q._id);
  return !!(answer && answer.gradingResults?.length > 0);
};

const getBadgeType = (q: any) => {
  const score = getQuestionScore(q);
  if (score === q.maxScore) return 'success';
  if (score === 0) return 'danger';
  return 'warning';
};

const scrollToQuestion = (number: number) => {
  emit('scrollToQuestion', number);
};

const formatDate = (date: string) => {
  if (!date) return '';
  return new Date(date).toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' });
};
</script>

<style scoped>
.score-badge :deep(.el-badge__content) {
  font-size: 9px;
  height: 14px;
  line-height: 14px;
  padding: 0 4px;
  top: 2px;
  right: 2px;
  border: none;
  font-weight: 900;
}
.compact-tabs :deep(.el-tabs__header) {
  margin-bottom: 8px;
}
.compact-tabs :deep(.el-tabs__item) {
  font-size: 11px;
  height: 32px;
  line-height: 32px;
}
.custom-scrollbar::-webkit-scrollbar {
  width: 4px;
}
.custom-scrollbar::-webkit-scrollbar-thumb {
  background-color: #e5e7eb;
  border-radius: 4px;
}
</style>