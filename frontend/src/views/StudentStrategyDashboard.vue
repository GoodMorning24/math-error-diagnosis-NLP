<template>
  <StudentLayout>
    <div class="max-w-7xl mx-auto">
      <div class="mb-6 flex justify-between items-center">
        <div class="text-sm text-slate-500">
          基于 ROI 与时间博弈的智能备考方案
        </div>
        <button
          @click="showSetupModal = true"
          class="bg-teal-600 hover:bg-teal-700 text-white px-4 py-2 rounded-lg shadow transition transform hover:-translate-y-0.5 text-sm"
        >
          ⚙️ 调整目标
        </button>
      </div>

      <!-- Strategy Cards -->
      <div class="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <!-- Target Feasibility -->
        <div class="bg-white rounded-2xl shadow-sm p-6 border border-slate-100 relative overflow-hidden group hover:shadow-md transition">
          <div class="absolute top-0 left-0 w-1 h-full" :class="feasibilityColor.replace('border-', 'bg-')"></div>
          <h3 class="text-slate-400 font-bold uppercase text-xs tracking-wider mb-2">目标可行性评估</h3>
          <div class="flex items-end gap-4">
            <div class="text-4xl font-extrabold text-slate-800">{{ strategy?.target?.feasibilityScore || 0 }}%</div>
            <div class="mb-1 px-2 py-0.5 rounded text-sm font-bold" :class="statusBg">
              {{ strategy?.target?.status || '未评估' }}
            </div>
          </div>
          <p class="text-sm text-slate-500 mt-2">
            目标: {{ strategy?.target?.score }}分 | 截止: {{ formatDate(strategy?.target?.deadline) }}
          </p>
          <div class="mt-4 w-full bg-slate-100 rounded-full h-2">
            <div 
              class="h-2 rounded-full transition-all duration-1000" 
              :class="feasibilityBarColor"
              :style="{ width: `${strategy?.target?.feasibilityScore || 0}%` }"
            ></div>
          </div>
        </div>

        <!-- Time Resource -->
        <div class="bg-white rounded-2xl shadow-sm p-6 border border-slate-100 relative overflow-hidden group hover:shadow-md transition">
          <div class="absolute top-0 left-0 w-1 h-full bg-sky-500"></div>
          <h3 class="text-slate-400 font-bold uppercase text-xs tracking-wider mb-2">剩余有效工时</h3>
          <div class="text-4xl font-extrabold text-slate-800">
            {{ remainingHours }} <span class="text-lg font-normal text-slate-400">h</span>
          </div>
          <p class="text-sm text-slate-500 mt-2">
            每日投入: {{ strategy?.target?.dailyStudyHours }}h | 剩余天数: {{ remainingDays }}天
          </p>
        </div>

        <!-- Strategy Summary -->
        <div class="bg-white rounded-2xl shadow-sm p-6 border border-slate-100 relative overflow-hidden group hover:shadow-md transition">
          <div class="absolute top-0 left-0 w-1 h-full bg-purple-500"></div>
          <h3 class="text-slate-400 font-bold uppercase text-xs tracking-wider mb-2">本周作战重点</h3>
          <div v-if="currentWeekFocus.length > 0" class="space-y-2 mt-2">
            <div v-for="item in currentWeekFocus" :key="item.knowledgePointId" class="flex justify-between items-center text-sm">
              <span class="font-medium text-slate-700">{{ item.patternName || '未命名考点' }}</span>
              <span class="text-emerald-600 font-bold">+{{ item.estimatedScoreGain.toFixed(1) }}分</span>
            </div>
          </div>
          <div v-else class="text-slate-400 italic mt-2">暂无重点任务</div>
        </div>
      </div>

      <!-- Macro Plan (Gantt) -->
      <div class="bg-white rounded-2xl shadow-sm mb-8 overflow-hidden border border-slate-100">
        <div class="px-6 py-4 border-b border-slate-50 flex justify-between items-center bg-slate-50/50">
          <h2 class="font-bold text-lg text-slate-800">📅 宏观攻坚路线图 (学习计划表)</h2>
          <span class="text-sm text-slate-500">根据 ROI 动态规划</span>
        </div>
        <div class="p-6">
          <div v-if="loading" class="flex justify-center py-10">
            <div class="animate-spin text-3xl text-teal-600">🔄</div>
          </div>
          <div v-else-if="!macroPlan?.timeline" class="text-center py-10 text-slate-400">
            尚未生成计划，请先设置目标。
          </div>
          <div v-else class="space-y-6">
            <div v-for="week in macroPlan.timeline" :key="week.weekNumber" class="relative pl-8 border-l-2 border-indigo-100 pb-2">
              <div class="absolute -left-2.5 top-0 w-5 h-5 rounded-full bg-white border-4 border-indigo-200 shadow-sm"></div>
              <h4 class="font-bold text-slate-700 mb-3">第 {{ week.weekNumber }} 周</h4>
              
              <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div 
                  v-for="point in week.focusPoints" 
                  :key="point.knowledgePointId"
                  class="border border-slate-200 rounded-xl p-4 flex flex-col hover:shadow-md transition bg-white hover:border-teal-200"
                >
                  <div class="flex justify-between items-start mb-2">
                    <span class="font-bold text-slate-700">{{ point.patternName || '知识点' }}</span>
                    <span class="bg-emerald-50 text-emerald-600 text-xs px-2 py-0.5 rounded-full font-medium">
                      ROI: {{ point.priority.toFixed(1) }}
                    </span>
                  </div>
                  <div class="mt-auto text-xs text-slate-500 flex justify-between pt-2 border-t border-slate-100">
                    <span>策略: {{ point.strategy }}</span>
                    <span>预计提分: <b class="text-emerald-600">+{{ point.estimatedScoreGain.toFixed(1) }}</b></span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Trade-Off Matrix -->
      <div class="bg-white rounded-2xl shadow-sm mb-8 border border-slate-100 overflow-hidden">
        <div class="px-6 py-4 border-b border-slate-50 bg-slate-50/50">
          <h2 class="font-bold text-lg text-slate-800">⚖️ 考点取舍决策矩阵</h2>
        </div>
        <div class="p-0">
          <table class="w-full text-sm text-left">
            <thead class="text-slate-500 bg-slate-50 uppercase font-bold text-xs">
              <tr>
                <th class="px-6 py-4">考点/题型</th>
                <th class="px-6 py-4">策略建议</th>
                <th class="px-6 py-4">ROI (性价比)</th>
                <th class="px-6 py-4">学习成本 (h)</th>
                <th class="px-6 py-4">潜在收益 (分)</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-for="item in tradeOffs" :key="item.knowledgePointId" class="hover:bg-slate-50 transition">
                <td class="px-6 py-4 font-medium text-slate-700">{{ item.patternName }}</td>
                <td class="px-6 py-4">
                  <span 
                    class="px-2 py-1 rounded-full text-xs font-bold"
                    :class="{
                      'bg-emerald-100 text-emerald-700': item.strategy === 'FOCUS',
                      'bg-amber-100 text-amber-700': item.strategy === 'MAINTAIN',
                      'bg-rose-100 text-rose-700': item.strategy === 'GIVE_UP',
                    }"
                  >
                    {{ item.strategy }}
                  </span>
                </td>
                <td class="px-6 py-4 text-slate-600">{{ item.priority.toFixed(2) }}</td>
                <td class="px-6 py-4 text-slate-600">{{ item.cost?.toFixed(1) || '-' }}</td>
                <td class="px-6 py-4 text-slate-600 font-medium">+{{ item.estimatedScoreGain.toFixed(1) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

    </div>

    <!-- Setup Modal -->
    <div v-if="showSetupModal" class="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div class="bg-white rounded-2xl shadow-2xl p-8 w-full max-w-md transform transition-all scale-100">
        <h2 class="text-xl font-bold text-slate-800 mb-6">设置备考目标</h2>
        <div class="space-y-5">
          <div>
            <label class="block text-sm font-medium text-slate-700 mb-1">目标分数</label>
            <input v-model.number="form.targetScore" type="number" class="w-full border border-slate-300 rounded-lg p-3 focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none transition" />
          </div>
          <div>
            <label class="block text-sm font-medium text-slate-700 mb-1">大考日期</label>
            <input v-model="form.deadline" type="date" class="w-full border border-slate-300 rounded-lg p-3 focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none transition" />
          </div>
          <div>
            <label class="block text-sm font-medium text-slate-700 mb-1">每日投入 (小时)</label>
            <input v-model.number="form.dailyStudyHours" type="number" class="w-full border border-slate-300 rounded-lg p-3 focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none transition" />
          </div>
        </div>
        <div class="mt-8 flex justify-end gap-3">
          <button @click="showSetupModal = false" class="text-slate-500 hover:text-slate-700 px-4 py-2 font-medium">取消</button>
          <button @click="submitSetup" class="bg-teal-600 text-white px-6 py-2 rounded-lg hover:bg-teal-700 shadow-md font-medium transition">
            开始评估
          </button>
        </div>
      </div>
    </div>
  </StudentLayout>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import { mistakeApi } from '../api/mistake';
import StudentLayout from '../components/StudentLayout.vue';
import type { MacroPlan, KnowledgeStrategy } from '../api/types';
import dayjs from 'dayjs';

const route = useRoute();
const studentId = route.params.id as string;

const loading = ref(true);
const showSetupModal = ref(false);
const macroPlan = ref<MacroPlan | null>(null);
const tradeOffs = ref<any[]>([]); // Need to fetch separately or derive
const strategy = computed(() => macroPlan.value?.target); // Shortcut

const form = ref({
  targetScore: 135,
  deadline: '2026-06-07',
  dailyStudyHours: 2,
});

// Derived Stats
const remainingDays = computed(() => {
  if (!strategy.value?.deadline) return 0;
  return dayjs(strategy.value.deadline).diff(dayjs(), 'day');
});

const remainingHours = computed(() => {
  return remainingDays.value * (strategy.value?.dailyStudyHours || 0);
});

const currentWeekFocus = computed(() => {
  if (!macroPlan.value?.timeline) return [];
  // Just show Week 1 for now
  return macroPlan.value.timeline[0]?.focusPoints || [];
});

const feasibilityColor = computed(() => {
  const s = strategy.value?.status;
  if (s === 'ACTIVE') return 'border-green-500';
  if (s === 'RISKY') return 'border-yellow-500';
  if (s === 'IMPOSSIBLE') return 'border-red-500';
  return 'border-gray-300';
});

const feasibilityBarColor = computed(() => {
  const s = strategy.value?.status;
  if (s === 'ACTIVE') return 'bg-green-500';
  if (s === 'RISKY') return 'bg-yellow-500';
  return 'bg-red-500';
});

const statusBg = computed(() => {
  const s = strategy.value?.status;
  if (s === 'ACTIVE') return 'bg-green-100 text-green-700';
  if (s === 'RISKY') return 'bg-yellow-100 text-yellow-700';
  return 'bg-red-100 text-red-700';
});

onMounted(async () => {
  await loadData();
});

async function loadData() {
  loading.value = true;
  try {
    macroPlan.value = await mistakeApi.getMacroPlan(studentId);
    if (macroPlan.value?.target) {
      form.value = { ...macroPlan.value.target } as any;
      if (typeof form.value.deadline === 'string') {
        form.value.deadline = dayjs(form.value.deadline).format('YYYY-MM-DD');
      }
    }
    // Also fetch TradeOffs for the matrix table if API supports it
    // Using a mock call or if getMacroPlan doesn't return full tradeoff list, we might need a separate endpoint.
    // Assuming backend endpoint /tradeoff exists and returns the full list
    // const res = await axios.post('/student/strategy/tradeoff', { studentId });
    // tradeOffs.value = res.data;
  } finally {
    loading.value = false;
  }
}

async function submitSetup() {
  await mistakeApi.assessStrategy({
    studentId,
    ...form.value
  });
  // Trigger Tradeoff generation
  // await mistakeApi.generateTradeOff(studentId); // Implicit in assess? Check backend logic.
  // Actually backend assessStrategy just updates target. generateStrategicTradeOff does the logic.
  
  // Reload
  await loadData();
  showSetupModal.value = false;
}

function formatDate(d: string | undefined) {
  return d ? dayjs(d).format('YYYY-MM-DD') : '-';
}
</script>
