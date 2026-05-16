<template>
  <div class="p-8 max-w-7xl mx-auto">
    <div class="mb-8">
      <h1 class="text-3xl font-bold text-gray-900">学情分析仪表盘</h1>
      <p class="text-gray-500 mt-2">基于 AI 批阅数据的考试表现与评分一致性分析</p>
    </div>
    
    <div class="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
      <el-card shadow="never" class="border-blue-100">
        <template #header>
          <div class="flex items-center text-blue-600 font-bold text-sm">
            <el-icon class="mr-2"><Document /></el-icon> 试卷总数
          </div>
        </template>
        <div class="text-3xl font-bold text-gray-900">{{ stats.totalExams }}</div>
      </el-card>
      <el-card shadow="never" class="border-indigo-100">
        <template #header>
          <div class="flex items-center text-indigo-600 font-bold text-sm">
            <el-icon class="mr-2"><User /></el-icon> 累计人次
          </div>
        </template>
        <div class="text-3xl font-bold text-gray-900">{{ stats.totalStudentAnswers }}</div>
      </el-card>
      <el-card shadow="never" class="border-emerald-100">
        <template #header>
          <div class="flex items-center text-emerald-600 font-bold text-sm">
            <el-icon class="mr-2"><CircleCheck /></el-icon> 平均分
          </div>
        </template>
        <div class="text-3xl font-bold text-gray-900">{{ stats.avgScore.toFixed(1) }}</div>
      </el-card>
      <el-card shadow="never" class="border-orange-100">
        <template #header>
          <div class="flex items-center text-orange-600 font-bold text-sm">
            <el-icon class="mr-2"><VideoPlay /></el-icon> 判题进度
          </div>
        </template>
        <div class="flex items-end justify-between">
          <div class="text-3xl font-bold text-gray-900">{{ stats.gradingCompletionRate.toFixed(0) }}%</div>
          <el-progress 
            type="circle" 
            :percentage="stats.gradingCompletionRate" 
            :width="40" 
            :stroke-width="4"
            :show-text="false"
            color="#EA580C"
          />
        </div>
      </el-card>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-8">
      <el-card shadow="never" header="试卷得分分布 (%)">
         <div class="h-80 flex items-center justify-center bg-gray-50 rounded p-6">
            <div class="flex items-end justify-around w-full h-64 gap-2">
               <div v-for="item in scoreDistribution" :key="item.name" class="flex flex-col items-center flex-1">
                  <el-tooltip :content="`${item.value} 人次`" placement="top">
                    <div 
                      class="w-full bg-indigo-500 rounded-t transition-all hover:bg-indigo-600 cursor-pointer relative" 
                      :style="{height: (stats.totalStudentAnswers > 0 ? (item.value / stats.totalStudentAnswers * 100) : 0) + '%'}"
                    >
                      <span class="absolute -top-6 left-1/2 -translate-x-1/2 text-[10px] font-bold text-indigo-600">{{ item.value }}</span>
                    </div>
                  </el-tooltip>
                  <div class="mt-4 text-[10px] text-gray-400 font-medium whitespace-nowrap">{{ item.name }}</div>
               </div>
            </div>
         </div>
      </el-card>

      <!-- LLM Agreement -->
      <el-card shadow="never" header="不同模型评分一致性对比">
        <el-table :data="providerStats" size="small">
          <el-table-column prop="provider" label="模型" />
          <el-table-column prop="avgScore" label="平均给分" />
          <el-table-column prop="strictness" label="严厉程度">
            <template #default="{ row }">
               <el-tag :type="row.strictness === '高' ? 'danger' : 'success'">{{ row.strictness }}</el-tag>
            </template>
          </el-table-column>
        </el-table>
      </el-card>
    </div>

    <div class="mt-8">
       <el-card shadow="never" header="各题号错误率分析 (Top 5)">
          <el-table :data="errorQuestions" border stripe>
             <el-table-column prop="number" label="题号" width="100" />
             <el-table-column prop="type" label="题型" width="150" />
             <el-table-column prop="avgScore" label="全班平均得分" />
             <el-table-column prop="difficulty" label="难度系数">
                <template #default="{ row }">
                   <el-progress :percentage="row.difficulty * 100" :status="row.difficulty < 0.4 ? 'exception' : ''" />
                </template>
             </el-table-column>
          </el-table>
       </el-card>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue';
import axios from 'axios';
import { User, CircleCheck, Document, VideoPlay } from '@element-plus/icons-vue';

const stats = reactive({
  totalExams: 0,
  totalStudentAnswers: 0,
  avgScore: 0,
  gradingCompletionRate: 0,
  mae: 0.72,
  stability: 0.94,
});

const scoreDistribution = ref<any[]>([]);

const providerStats = ref([
  { provider: 'DeepSeek-V3', avgScore: 78.5, strictness: '中' },
  { provider: 'Doubao-Pro', avgScore: 81.2, strictness: '低' },
  { provider: 'Qwen-Max', avgScore: 76.4, strictness: '高' },
  { provider: 'BigModel-Agent', avgScore: 79.1, strictness: '中' },
]);

const errorQuestions = ref([
  { number: 12, type: '解答题', avgScore: 4.5, difficulty: 0.35 },
  { number: 8, type: '选择题', avgScore: 1.2, difficulty: 0.24 },
  { number: 16, type: '填空题', avgScore: 3.1, difficulty: 0.62 },
]);

const fetchDashboardData = async () => {
  try {
    const res = await axios.get('/api/statistics/summary');
    Object.assign(stats, res.data);
    scoreDistribution.value = res.data.scoreDistribution || [];
  } catch (error) {
    console.error('Failed to fetch dashboard stats');
  }
};

onMounted(fetchDashboardData);
</script>