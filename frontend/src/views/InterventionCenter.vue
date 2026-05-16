<template>
  <div>
    <div class="max-w-4xl mx-auto">
      <!-- Header -->
      <div class="mb-8 bg-gradient-to-r from-purple-600 to-indigo-600 rounded-xl p-8 text-white shadow-lg">
        <h1 class="text-3xl font-bold mb-2">🧠 心态与习惯训练营</h1>
        <p class="opacity-90">非智力因素干预系统 · 提升临场发挥稳定性</p>
        
        <!-- Coach Feedback Bubble -->
        <div class="mt-6 bg-white/10 backdrop-blur-sm rounded-lg p-4 border border-white/20 flex gap-4 items-start">
          <div class="text-3xl">🤖</div>
          <div>
            <div class="font-bold text-sm uppercase tracking-wide opacity-75 mb-1">AI 教练反馈</div>
            <p class="text-sm leading-relaxed">{{ evaluation || '正在分析你的近期表现...' }}</p>
          </div>
        </div>
      </div>

      <!-- Today's Habits -->
      <div class="mb-8">
        <h2 class="text-xl font-bold text-gray-800 mb-4 flex items-center gap-2">
          📅 今日打卡任务
          <span class="text-sm font-normal text-gray-500 bg-white px-2 py-1 rounded border">{{ todayDate }}</span>
        </h2>
        
        <div v-if="habits.length === 0" class="text-center py-10 bg-white rounded-xl border border-dashed">
          <p class="text-gray-400">暂无进行中的训练任务</p>
          <button @click="showAssignModal = true" class="mt-2 text-indigo-600 hover:underline">添加新任务</button>
        </div>

        <div v-else class="grid gap-4">
          <div 
            v-for="habit in habits" 
            :key="habit._id"
            class="bg-white p-5 rounded-xl shadow-sm border border-gray-100 flex items-center justify-between transition hover:shadow-md"
          >
            <div class="flex items-center gap-4">
              <div class="w-12 h-12 rounded-full flex items-center justify-center text-2xl" :class="getIconBg(habit.issueTag)">
                {{ getIcon(habit.issueTag) }}
              </div>
              <div>
                <h3 class="font-bold text-gray-800">{{ habit.solution.methodName }}</h3>
                <p class="text-xs text-gray-500 mt-1">针对: {{ habit.issueTag }}</p>
                <p class="text-sm text-indigo-600 mt-2 italic">"{{ habit.solution.affirmationQuote }}"</p>
              </div>
            </div>

            <div>
              <button 
                v-if="!isCheckedIn(habit)"
                @click="checkIn(habit._id)"
                class="bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-2 rounded-full font-bold shadow transition transform hover:scale-105"
              >
                打卡
              </button>
              <div v-else class="flex flex-col items-center text-green-600">
                <span class="text-2xl">✅</span>
                <span class="text-xs font-bold">已完成</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Quick Assign (Debug/Teacher) -->
      <div class="mt-12 pt-8 border-t border-gray-200">
        <h3 class="text-gray-400 font-bold text-sm uppercase mb-4">快速干预 (老师端)</h3>
        <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
          <button @click="assign('BUBBLING_ERROR')" class="p-3 border rounded text-sm hover:bg-gray-50 text-left">
            🖍 涂卡错误干预
          </button>
          <button @click="assign('ANXIETY')" class="p-3 border rounded text-sm hover:bg-gray-50 text-left">
            😰 考前焦虑干预
          </button>
          <button @click="assign('TIME_MANAGEMENT')" class="p-3 border rounded text-sm hover:bg-gray-50 text-left">
            ⏰ 时间管理干预
          </button>
        </div>
      </div>

    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import { mistakeApi } from '../api/mistake';
import { IssueTag, InterventionType } from '../api/types';
import type { StudentHabitIntervention } from '../api/types';
import dayjs from 'dayjs';

const route = useRoute();
const studentId = route.params.id as string;
const todayDate = dayjs().format('YYYY-MM-DD');

const habits = ref<StudentHabitIntervention[]>([]);
const evaluation = ref('');
const showAssignModal = ref(false);

// Mock fetching habits (In real app, we need an endpoint to list active habits, or reuse macro plan)
// Assuming getStudentMistakes or similar logic provides access, OR we add a specific endpoint.
// For now, let's assume `getMacroPlan` returns habits or we mock it. 
// Actually, `getHabitEvaluation` returns feedback, but listing habits might need a new endpoint or careful query.
// I'll assume we can implement `loadHabits` later properly. For prototype, I will use a placeholder or assume they come from the Plan API if merged.
// **Correction**: The PRD didn't explicitly define `getHabits` list endpoint, only `evaluate`. 
// I'll add a mock list for now or try to infer from `dailyPlan` if available.

onMounted(async () => {
  await Promise.all([
    loadEvaluation(),
    // loadHabits() // TODO: Add endpoint
  ]);
});

async function loadEvaluation() {
  try {
    evaluation.value = await mistakeApi.getHabitEvaluation(studentId);
  } catch (e) {
    evaluation.value = '暂无反馈';
  }
}

async function checkIn(interventionId: string) {
  await mistakeApi.checkInHabit({
    interventionId,
    status: 'COMPLETED'
  });
  // Local update
  const h = habits.value.find(x => x._id === interventionId);
  if (h) {
    h.checkInLogs.push({ date: new Date().toISOString(), status: 'COMPLETED' });
  }
}

async function assign(tag: string) {
  const newHabit = await mistakeApi.assignIntervention({
    studentId,
    type: InterventionType.PSYCHOLOGY, // Defaulting
    issueTag: tag as IssueTag
  });
  habits.value.push(newHabit);
}

function isCheckedIn(habit: StudentHabitIntervention) {
  return habit.checkInLogs.some(log => dayjs(log.date).isSame(dayjs(), 'day'));
}

function getIcon(tag: IssueTag) {
  if (tag === IssueTag.BUBBLING_ERROR) return '🖍';
  if (tag === IssueTag.ANXIETY) return '🧘';
  if (tag === IssueTag.TIME_MANAGEMENT) return '⏱';
  return '📝';
}

function getIconBg(tag: IssueTag) {
  if (tag === IssueTag.BUBBLING_ERROR) return 'bg-orange-100 text-orange-600';
  if (tag === IssueTag.ANXIETY) return 'bg-purple-100 text-purple-600';
  if (tag === IssueTag.TIME_MANAGEMENT) return 'bg-blue-100 text-blue-600';
  return 'bg-gray-100';
}
</script>
