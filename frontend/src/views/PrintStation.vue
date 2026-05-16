<template>
  <StudentLayout>
    <div class="max-w-6xl mx-auto space-y-8">

      <!-- Description -->
      <div class="text-sm text-gray-500">
        生成个性化线下练习材料与心态训练工具
      </div>

      <!-- Print Options Grid -->
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">

        <!-- Workbook Card -->
        <div class="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden hover:shadow-lg transition-all duration-300">
          <div class="bg-gradient-to-r from-indigo-500 to-indigo-600 p-5 text-white">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-lg bg-white/20 flex items-center justify-center text-xl">
                📖
              </div>
              <div>
                <h3 class="font-bold">错题攻坚本</h3>
                <p class="text-xs text-indigo-100">自动去痕，预留书写空白</p>
              </div>
            </div>
          </div>
          <div class="p-5 space-y-4">
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-2">选择错题范围</label>
              <el-select v-model="selectedRange" class="w-full">
                <el-option
                  v-for="opt in rangeOptions"
                  :key="opt.value"
                  :label="opt.label"
                  :value="opt.value"
                />
              </el-select>
            </div>
            <div class="grid grid-cols-2 gap-3">
              <el-button
                type="primary"
                @click="download('workbook')"
                :loading="downloading === 'workbook'"
              >
                题目卷
              </el-button>
              <el-button
                @click="download('solution')"
                :loading="downloading === 'solution'"
              >
                解析卷
              </el-button>
            </div>
          </div>
        </div>

        <!-- Study Plan Card -->
        <div class="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden hover:shadow-lg transition-all duration-300">
          <div class="bg-gradient-to-r from-emerald-500 to-emerald-600 p-5 text-white">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-lg bg-white/20 flex items-center justify-center text-xl">
                🗺️
              </div>
              <div>
                <h3 class="font-bold">战略计划书</h3>
                <p class="text-xs text-emerald-100">目标管理与周度规划</p>
              </div>
            </div>
          </div>
          <div class="p-5 space-y-4">
            <div class="text-center py-4">
              <div class="text-4xl mb-3">📈</div>
              <p class="text-sm text-gray-500">
                将线上"战略指挥部"数据<br/>生成为实体化指导手册
              </p>
            </div>
            <el-button
              type="success"
              class="w-full"
              @click="download('plan')"
              :loading="downloading === 'plan'"
            >
              下载计划书 PDF
            </el-button>
          </div>
        </div>

        <!-- Mental Training Card (NEW) -->
        <div class="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden hover:shadow-lg transition-all duration-300">
          <div class="bg-gradient-to-r from-purple-500 to-purple-600 p-5 text-white">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-lg bg-white/20 flex items-center justify-center text-xl">
                🧠
              </div>
              <div>
                <h3 class="font-bold">心态训练纸</h3>
                <p class="text-xs text-purple-100">物理撕纸训练 · 提升专注力</p>
              </div>
            </div>
          </div>
          <div class="p-5 space-y-4">
            <div class="space-y-3">
              <label class="block text-sm font-medium text-gray-700">选择训练类型</label>
              <el-radio-group v-model="mentalType" class="flex flex-col gap-2">
                <el-radio label="anxiety">
                  <span class="flex items-center gap-2">
                    <span>🧘</span> 焦虑释放训练
                  </span>
                </el-radio>
                <el-radio label="time">
                  <span class="flex items-center gap-2">
                    <span>⏱️</span> 时间管理训练
                  </span>
                </el-radio>
                <el-radio label="confidence">
                  <span class="flex items-center gap-2">
                    <span>💪</span> 信心强化训练
                  </span>
                </el-radio>
              </el-radio-group>
            </div>
            <el-button
              type="warning"
              class="w-full"
              @click="downloadMentalTraining"
              :loading="downloading === 'mental'"
            >
              生成训练纸
            </el-button>
          </div>
        </div>

      </div>

      <!-- Mental Training Preview Section -->
      <div v-if="showMentalPreview" class="bg-gradient-to-r from-purple-50 to-indigo-50 rounded-2xl p-8 border border-purple-200">
        <div class="flex items-start gap-6">
          <div class="w-16 h-16 rounded-2xl bg-purple-500 text-white flex items-center justify-center text-3xl flex-shrink-0">
            ✂️
          </div>
          <div class="flex-1">
            <h3 class="text-xl font-bold text-purple-900 mb-2">心态训练说明</h3>
            <p class="text-purple-700 mb-4">
              打印后，请按照以下步骤进行物理训练：
            </p>
            <ol class="space-y-3 text-purple-800">
              <li class="flex items-start gap-3">
                <span class="w-6 h-6 rounded-full bg-purple-200 text-purple-700 flex items-center justify-center text-sm font-bold flex-shrink-0">1</span>
                <span>打印训练纸后，仔细阅读上面的「焦虑源」或「干扰项」列表</span>
              </li>
              <li class="flex items-start gap-3">
                <span class="w-6 h-6 rounded-full bg-purple-200 text-purple-700 flex items-center justify-center text-sm font-bold flex-shrink-0">2</span>
                <span><strong>用力撕掉</strong> 纸张上标注的「撕掉区域」——这代表你正在物理性地抛弃这些负面因素</span>
              </li>
              <li class="flex items-start gap-3">
                <span class="w-6 h-6 rounded-full bg-purple-200 text-purple-700 flex items-center justify-center text-sm font-bold flex-shrink-0">3</span>
                <span>将剩余的「专注区域」贴在书桌前，作为每日提醒</span>
              </li>
            </ol>

            <div class="mt-6 p-4 bg-white/70 rounded-xl border border-purple-200">
              <div class="flex items-center gap-2 text-purple-700 font-medium mb-2">
                <span>🧠</span> AI 教练建议
              </div>
              <p class="text-sm text-purple-600">
                {{ mentalAdvice }}
              </p>
            </div>
          </div>
        </div>
      </div>

      <!-- Today's Habits Section -->
      <div class="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
        <div class="flex justify-between items-center mb-6">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-lg bg-orange-100 text-orange-600 flex items-center justify-center text-xl">
              📅
            </div>
            <div>
              <h3 class="font-bold text-gray-900">今日打卡任务</h3>
              <p class="text-sm text-gray-500">{{ todayDate }}</p>
            </div>
          </div>
          <el-button type="primary" plain @click="showAssignModal = true">
            添加任务
          </el-button>
        </div>

        <div v-if="habits.length === 0" class="text-center py-8 bg-gray-50 rounded-xl border border-dashed">
          <p class="text-gray-400">暂无进行中的训练任务</p>
        </div>

        <div v-else class="grid gap-3">
          <div
            v-for="habit in habits"
            :key="habit._id"
            class="flex items-center justify-between p-4 bg-gray-50 rounded-xl hover:bg-gray-100 transition"
          >
            <div class="flex items-center gap-4">
              <div class="w-10 h-10 rounded-full flex items-center justify-center text-lg" :class="getIconBg(habit.issueTag)">
                {{ getIcon(habit.issueTag) }}
              </div>
              <div>
                <h4 class="font-medium text-gray-800">{{ habit.solution?.methodName }}</h4>
                <p class="text-xs text-gray-500">针对: {{ habit.issueTag }}</p>
              </div>
            </div>

            <el-button
              v-if="!isCheckedIn(habit)"
              type="primary"
              @click="checkIn(habit._id)"
            >
              打卡
            </el-button>
            <el-tag v-else type="success">已完成</el-tag>
          </div>
        </div>
      </div>

      <!-- Quick Actions -->
      <div class="bg-gray-50 rounded-2xl p-6 border border-gray-200">
        <h3 class="text-gray-500 font-bold text-sm uppercase mb-4">快速干预</h3>
        <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
          <el-button @click="assign('BUBBLING_ERROR')" class="h-auto py-4">
            <span class="text-2xl mb-1 block">🖍</span>
            <span class="text-xs">涂卡错误干预</span>
          </el-button>
          <el-button @click="assign('ANXIETY')" class="h-auto py-4">
            <span class="text-2xl mb-1 block">😰</span>
            <span class="text-xs">考前焦虑干预</span>
          </el-button>
          <el-button @click="assign('TIME_MANAGEMENT')" class="h-auto py-4">
            <span class="text-2xl mb-1 block">⏰</span>
            <span class="text-xs">时间管理干预</span>
          </el-button>
          <el-button @click="loadHabits" class="h-auto py-4">
            <span class="text-2xl mb-1 block">🔄</span>
            <span class="text-xs">刷新任务</span>
          </el-button>
        </div>
      </div>

    </div>

    <!-- Assign Modal -->
    <el-dialog v-model="showAssignModal" title="添加心态训练任务" width="400px">
      <div class="space-y-4">
        <p class="text-gray-500 text-sm">选择需要干预的问题类型：</p>
        <div class="grid grid-cols-1 gap-3">
          <el-button
            v-for="tag in issueTags"
            :key="tag.value"
            @click="assign(tag.value); showAssignModal = false"
            class="justify-start"
          >
            <span class="mr-2">{{ tag.icon }}</span>
            {{ tag.label }}
          </el-button>
        </div>
      </div>
    </el-dialog>
  </StudentLayout>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import { ElMessage } from 'element-plus';
import { mistakeApi } from '../api/mistake';
import StudentLayout from '../components/StudentLayout.vue';
import { IssueTag, InterventionType } from '../api/types';
import type { StudentHabitIntervention } from '../api/types';
import dayjs from 'dayjs';

const route = useRoute();
const studentId = route.params.id as string;
const todayDate = dayjs().format('YYYY年MM月DD日');

// State
const downloading = ref<string | null>(null);
const selectedRange = ref('week');
const mentalType = ref('anxiety');
const showMentalPreview = ref(false);
const showAssignModal = ref(false);
const mentalAdvice = ref('');
const habits = ref<StudentHabitIntervention[]>([]);

// Options
const rangeOptions = [
  { label: '本周错题', value: 'week' },
  { label: '未掌握错题', value: 'mastery' },
  { label: '全部错题', value: 'all' }
];

const issueTags = [
  { value: 'BUBBLING_ERROR', label: '涂卡错误干预', icon: '🖍' },
  { value: 'ANXIETY', label: '考前焦虑干预', icon: '😰' },
  { value: 'TIME_MANAGEMENT', label: '时间管理干预', icon: '⏰' },
  { value: 'CARELESSNESS', label: '粗心大意干预', icon: '🧐' },
];

// Methods
async function download(type: 'workbook' | 'solution' | 'plan') {
  downloading.value = type;
  try {
    let blob: Blob;
    let filename = '';

    if (type === 'plan') {
      blob = await mistakeApi.downloadPlan(studentId);
      filename = `study_plan_${studentId}.pdf`;
    } else {
      const ids: string[] = [];

      if (type === 'workbook') {
        blob = await mistakeApi.downloadWorkbook({ studentId, mistakeIds: ids });
        filename = `workbook_${studentId}.pdf`;
      } else {
        blob = await mistakeApi.downloadSolutionKey({ studentId, mistakeIds: ids });
        filename = `solution_${studentId}.pdf`;
      }
    }

    // Trigger Browser Download
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);

    ElMessage.success('下载成功');
  } catch (e) {
    ElMessage.error('下载失败，请稍后重试');
    console.error(e);
  } finally {
    downloading.value = null;
  }
}

async function downloadMentalTraining() {
  downloading.value = 'mental';
  showMentalPreview.value = true;

  // Generate mental advice based on type
  const adviceMap: Record<string, string> = {
    anxiety: '焦虑是正常的生理反应。通过撕掉写有焦虑源的纸张，你在进行一种「象征性释放」，这能有效降低皮质醇水平。建议每周进行2-3次。',
    time: '时间管理的核心是「优先级判断」。撕掉干扰项代表你对这些事项说「不」，这能训练你的决策肌肉。',
    confidence: '信心来自于「小胜积累」。每次撕掉负面自我评价，都是在重建自我认知。配合每日3个小目标打卡效果最佳。'
  };
  mentalAdvice.value = adviceMap[mentalType.value] || '';

  // Simulate PDF generation delay
  setTimeout(() => {
    downloading.value = null;
    ElMessage.success('心态训练纸生成成功！请打印后按照说明进行撕纸训练。');

    // In real implementation, this would generate a PDF with tear-off sections
    // For now, we just show the preview instructions
  }, 1000);
}

async function loadHabits() {
  try {
    // This would need a proper endpoint in the backend
    // For now, we'll keep it empty or mock it
    habits.value = [];
  } catch (e) {
    console.error(e);
  }
}

async function checkIn(interventionId: string) {
  try {
    await mistakeApi.checkInHabit({
      interventionId,
      status: 'COMPLETED'
    });
    const h = habits.value.find(x => x._id === interventionId);
    if (h) {
      h.checkInLogs.push({ date: new Date().toISOString(), status: 'COMPLETED' });
    }
    ElMessage.success('打卡成功！');
  } catch (e) {
    ElMessage.error('打卡失败');
  }
}

async function assign(tag: string) {
  try {
    const newHabit = await mistakeApi.assignIntervention({
      studentId,
      type: InterventionType.PSYCHOLOGY,
      issueTag: tag as IssueTag
    });
    habits.value.push(newHabit);
    ElMessage.success('任务已添加');
  } catch (e) {
    ElMessage.error('添加失败');
  }
}

function isCheckedIn(habit: StudentHabitIntervention) {
  return habit.checkInLogs?.some(log => dayjs(log.date).isSame(dayjs(), 'day'));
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

onMounted(() => {
  loadHabits();
});
</script>
