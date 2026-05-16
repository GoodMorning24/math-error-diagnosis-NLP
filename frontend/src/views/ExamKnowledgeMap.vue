<template>
  <div class="p-8 max-w-5xl mx-auto printable-area">
    <div v-if="exam" class="mb-8 border-b pb-6">
      <div class="flex justify-between items-end no-print">
        <div>
          <h1 class="text-3xl font-bold text-gray-900">{{ exam.name }} - 知识点分布图</h1>
          <p class="text-gray-500 mt-2">科目: {{ exam.subject }} | 年级: {{ exam.grade }} | 总分: {{ exam.totalScore }}</p>
        </div>
        <el-button type="primary" @click="handlePrint">
          <el-icon class="mr-1"><Printer /></el-icon> 打印知识点地图
        </el-button>
      </div>
      <div class="only-print hidden">
        <h1 class="text-2xl font-bold text-center mb-2">{{ exam.name }}</h1>
        <h2 class="text-xl text-center mb-6 text-gray-600">知识点分布与难度分析图</h2>
      </div>
    </div>

    <div v-if="loading" class="py-20 text-center">
      <el-skeleton :rows="10" animated />
    </div>

    <div v-else-if="kpMap.length > 0" class="space-y-8">
      <!-- 1. Distribution Chart (Placeholder style) -->
      <el-card shadow="never" header="知识点分值分布">
        <div class="space-y-6">
          <div v-for="item in kpMap" :key="item._id" class="space-y-2">
            <div class="flex justify-between items-end">
              <div class="flex items-center gap-3">
                <span class="font-bold text-gray-800">{{ item.name }}</span>
                <span class="text-xs text-gray-400">题号: {{ item.questions.join(', ') }}</span>
              </div>
              <div class="text-sm font-semibold text-indigo-600">
                {{ item.totalScore }}分 ({{ Math.round(item.totalScore / exam.totalScore * 100) }}%)
              </div>
            </div>
            <el-progress 
              :percentage="Math.round(item.totalScore / exam.totalScore * 100)" 
              :stroke-width="12"
              color="#4F46E5"
            />
          </div>
        </div>
      </el-card>

      <!-- 2. Difficulty Matrix -->
      <el-card shadow="never" header="知识点难度矩阵">
        <el-table :data="kpMap" border style="width: 100%">
          <el-table-column prop="name" label="知识点名称" />
          <el-table-column label="分值" width="100" align="center">
            <template #default="{ row }">
              <span class="font-bold">{{ row.totalScore }}</span>
            </template>
          </el-table-column>
          <el-table-column label="考察题号" min-width="150">
            <template #default="{ row }">
              <div class="flex flex-wrap gap-1">
                <el-tag v-for="q in row.questions" :key="q" size="small" effect="plain">{{ q }}</el-tag>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="平均难度" width="180" align="center">
            <template #default="{ row }">
              <div class="flex flex-col items-center">
                <el-rate v-model="row.avgDifficulty" disabled :max="5" />
                <span class="text-xs text-gray-400 mt-1">{{ row.avgDifficulty }} / 5.0</span>
              </div>
            </template>
          </el-table-column>
        </el-table>
      </el-card>

      <!-- 3. Overall Analysis -->
      <el-card shadow="never" header="试卷特征分析">
        <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div class="p-4 bg-gray-50 rounded-lg">
            <div class="text-xs text-gray-400 uppercase font-bold mb-1">重点分布</div>
            <div class="text-sm text-gray-700">本卷重点考察 <span class="font-bold text-indigo-600">{{ topKP }}</span> 等知识点。</div>
          </div>
          <div class="p-4 bg-gray-50 rounded-lg">
            <div class="text-xs text-gray-400 uppercase font-bold mb-1">难度评价</div>
            <div class="text-sm text-gray-700">全卷平均难度 <span class="font-bold text-orange-600">{{ avgDifficulty }}</span>，难度分布较为均衡。</div>
          </div>
          <div class="p-4 bg-gray-50 rounded-lg">
            <div class="text-xs text-gray-400 uppercase font-bold mb-1">考查维度</div>
            <div class="text-sm text-gray-700">共覆盖 <span class="font-bold text-emerald-600">{{ kpMap.length }}</span> 个二级知识点。</div>
          </div>
        </div>
      </el-card>
    </div>

    <div v-else class="py-40 text-center">
      <el-empty description="该试卷尚未标注知识点，请先在试卷管理中进行 AI 标注" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { useRoute } from 'vue-router';
import axios from 'axios';
import { Printer } from '@element-plus/icons-vue';

const route = useRoute();
const examId = route.params.id as string;

const exam = ref<any>(null);
const kpMap = ref<any[]>([]);
const loading = ref(true);

const fetchMap = async () => {
  loading.value = true;
  try {
    const [eRes, mRes] = await Promise.all([
      axios.get(`/api/exams/${examId}`),
      axios.get(`/api/exams/${examId}/knowledge-map`)
    ]);
    exam.value = eRes.data;
    kpMap.value = mRes.data;
  } catch (error) {
    console.error(error);
  } finally {
    loading.value = false;
  }
};

const topKP = computed(() => {
  if (kpMap.value.length === 0) return '';
  return [...kpMap.value]
    .sort((a, b) => b.totalScore - a.totalScore)
    .slice(0, 2)
    .map(i => i.name)
    .join('、');
});

const avgDifficulty = computed(() => {
  if (kpMap.value.length === 0) return '0.0';
  const sum = kpMap.value.reduce((acc, curr) => acc + curr.avgDifficulty, 0);
  return (sum / kpMap.value.length).toFixed(1);
});

const handlePrint = () => {
  window.print();
};

onMounted(fetchMap);
</script>

<style scoped>
@media print {
  .no-print { display: none !important; }
  .hidden { display: block !important; }
  .el-card { border: none !important; }
  body { background: white; }
  .printable-area { padding: 0; max-width: 100%; }
}
</style>
