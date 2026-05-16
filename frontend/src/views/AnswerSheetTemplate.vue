<template>
  <div class="p-6 h-screen flex flex-col bg-gray-50">
    <!-- Header -->
    <div class="flex items-center justify-between mb-4 bg-white p-4 rounded-lg shadow-sm">
      <div class="flex items-center gap-4">
        <el-button @click="goBack" circle>
          <el-icon><ArrowLeft /></el-icon>
        </el-button>
        <div>
          <h1 class="text-xl font-bold">{{ exam?.name || '加载中...' }}</h1>
          <p class="text-xs text-gray-500">答题卡模板设置 - 定义题目区域用于自动切图</p>
        </div>
      </div>
      <div class="flex items-center gap-3">
        <el-button type="info" plain @click="clearTemplate" :disabled="!hasTemplate">清空模板</el-button>
        <el-button type="primary" @click="saveTemplate" :loading="saving">保存模板</el-button>
      </div>
    </div>

    <div class="flex-1 flex gap-4 overflow-hidden">
      <!-- Left: Workspace -->
      <div class="flex-1 bg-white rounded-lg shadow-sm overflow-hidden flex flex-col relative">
        <!-- Toolbar -->
        <div class="p-2 border-b flex justify-between items-center bg-gray-50">
          <div class="flex items-center gap-2">
            <el-upload
              action=""
              :auto-upload="false"
              :show-file-list="false"
              :on-change="handleSampleUpload"
            >
              <el-button size="small" type="primary" plain>
                <el-icon class="mr-1"><Picture /></el-icon>上传样本答题卡
              </el-button>
            </el-upload>
            
            <el-divider direction="vertical" />
            
            <el-button-group>
              <el-tooltip content="缩小">
                <el-button size="small" :icon="ZoomOut" @click="boardRef?.zoomOut()" :disabled="!sampleImage" />
              </el-tooltip>
              <el-button size="small" @click="boardRef?.resetZoom()" :disabled="!sampleImage">100%</el-button>
              <el-tooltip content="放大">
                <el-button size="small" :icon="ZoomIn" @click="boardRef?.zoomIn()" :disabled="!sampleImage" />
              </el-tooltip>
            </el-button-group>

            <el-tooltip content="自适应宽度">
              <el-button size="small" :icon="FullScreen" @click="boardRef?.fitToWidth()" :disabled="!sampleImage" />
            </el-tooltip>

            <div v-if="sampleImage" class="text-[10px] text-gray-400 ml-4">
              提示：拖拽创建区域 | 空格键拖动图片 | Delete键删除选中
            </div>
          </div>
          <div v-if="sampleImage" class="flex items-center gap-2">
            <el-radio-group v-model="currentPageIndex" size="small" @change="handlePageChange">
              <el-radio-button :label="0">第一页</el-radio-button>
              <el-radio-button :label="1">第二页</el-radio-button>
            </el-radio-group>
          </div>
        </div>

        <!-- Canvas Area -->
        <div class="flex-1 overflow-hidden relative">
          <SmartBoard
            ref="boardRef"
            :image-src="sampleImage"
            :regions="currentRegions"
            :active-id="selectedRegionId"
            mode="draw"
            @select="handleSelect"
            @add="handleAdd"
            @remove="handleRemove"
            @change="handleChange"
          >
            <template #empty>
              <div class="flex flex-col items-center justify-center text-gray-400 h-full w-full">
                <el-icon class="text-6xl mb-4"><PictureFilled /></el-icon>
                <p>请先上传样本答题卡图片以开始配置</p>
              </div>
            </template>
          </SmartBoard>
        </div>
      </div>

      <!-- Right: Inspector -->
      <div class="w-80 bg-white rounded-lg shadow-sm border p-4 flex flex-col">
        <h2 class="font-bold text-gray-700 mb-4 flex items-center justify-between">
          <span>区域列表 ({{ currentRegions.length }})</span>
          <el-button v-if="selectedRegionId" type="danger" link @click="handleRemove(selectedRegionId)">
            <el-icon><Delete /></el-icon>
          </el-button>
        </h2>

        <div v-if="currentRegions.length === 0" class="flex-1 flex flex-col items-center justify-center text-gray-300 text-sm italic">
          <p>暂无配置区域</p>
          <p>在左侧图中拖拽创建</p>
        </div>

        <div v-else class="flex-1 overflow-y-auto space-y-4 pr-1">
          <div 
            v-for="region in currentRegions" 
            :key="region.id"
            class="p-3 rounded border transition-all cursor-pointer"
            :class="selectedRegionId === region.id ? 'border-indigo-500 bg-indigo-50 ring-1 ring-indigo-500' : 'border-gray-200 hover:bg-gray-50'"
            @click="handleSelect(region.id)"
          >
            <div class="flex justify-between items-center mb-2">
              <span class="text-xs font-bold text-gray-500">区域: {{ region.label || '未命名' }}</span>
              <el-tag size="small" :type="getRegionTagType(region.type)">
                {{ getRegionTypeLabel(region.type) }}
              </el-tag>
            </div>

            <div class="space-y-3">
              <el-select v-model="region.type" size="small" class="w-full" @change="handleChange(region)">
                <el-option 
                  v-for="item in regionTypes" 
                  :key="item.value" 
                  :label="item.label" 
                  :value="item.value" 
                />
              </el-select>

              <div>
                <label class="text-[10px] font-bold text-gray-400 uppercase">题号范围 (逗号隔开)</label>
                <el-input 
                  v-model="region.meta.questionNumbersStr" 
                  size="small" 
                  placeholder="如: 1,2,3"
                  @blur="updateQuestionNumbers(region)"
                />
              </div>

              <div class="grid grid-cols-2 gap-2 text-[10px] text-gray-400">
                <span>X: {{ (region.x * 100).toFixed(1) }}%</span>
                <span>Y: {{ (region.y * 100).toFixed(1) }}%</span>
                <span>W: {{ (region.w * 100).toFixed(1) }}%</span>
                <span>H: {{ (region.h * 100).toFixed(1) }}%</span>
              </div>
            </div>
          </div>
        </div>

        <div class="mt-4 pt-4 border-t space-y-2">
          <div class="text-[10px] text-gray-400 leading-tight">
            * 建议单选和多选题按题组框选，AI 将从一张图中识别多个答案。<br>
            * 解答题应单题框选以确保识别精度。
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed, reactive } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ArrowLeft, Picture, PictureFilled, Delete, ZoomIn, ZoomOut, FullScreen } from '@element-plus/icons-vue';
import { ElMessage } from 'element-plus';
import axios from 'axios';
import SmartBoard from '../components/smart-board/SmartBoard.vue';
import type { IRegion, RegionType } from '../shared/types/image-schema';

const route = useRoute();
const router = useRouter();
const examId = route.params.id as string;

// Refs
const boardRef = ref<InstanceType<typeof SmartBoard> | null>(null);

// State
const exam = ref<any>(null);
const saving = ref(false);
const sampleImage = ref<string>('');
const currentPageIndex = ref(0);
const selectedRegionId = ref<string | null>(null);

interface PageTemplate {
  pageIndex: number;
  sampleImage?: string;
  regions: IRegion[];
}

const templateConfig = reactive<{ pages: PageTemplate[] }>({
  pages: [
    { pageIndex: 0, regions: [] },
    { pageIndex: 1, regions: [] }
  ]
});

const regionTypes: { label: string; value: RegionType }[] = [
  { label: '题干', value: 'question_stem' },
  { label: '答题区', value: 'student_answer' },
  { label: '定位点', value: 'anchor' },
  { label: '二维码', value: 'qrcode' },
  { label: '考号栏', value: 'header' },
  { label: '客观题组', value: 'objective_option' },
];

const getRegionTypeLabel = (val: string) => regionTypes.find(t => t.value === val)?.label || val;
const getRegionTagType = (val: string) => {
  if (val === 'objective_option') return 'warning';
  if (val === 'student_answer') return 'success';
  return 'info';
};

const currentRegions = computed(() => templateConfig.pages[currentPageIndex.value].regions);
const hasTemplate = computed(() => templateConfig.pages.some(p => p.regions.length > 0));

const handleSampleUpload = async (file: any) => {
  const formData = new FormData();
  formData.append('file', file.raw);
  formData.append('pageIndex', currentPageIndex.value.toString());

  try {
    const res = await axios.post(`/api/exams/${examId}/template-sample`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    sampleImage.value = res.data.url;
    // Store in local config for persistence
    templateConfig.pages[currentPageIndex.value].sampleImage = res.data.url;
    ElMessage.success('样本上传成功');
  } catch (error) {
    ElMessage.error('样本上传失败');
  }
};

// Board Events
const handleSelect = (id: string | null) => {
  selectedRegionId.value = id;
};

const handleAdd = (region: IRegion) => {
  const newRegion = {
    ...region,
    type: 'student_answer' as RegionType,
    label: `区域 ${currentRegions.value.length + 1}`,
    meta: { questionNumbers: [], questionNumbersStr: '' }
  };
  currentRegions.value.push(newRegion);
  selectedRegionId.value = newRegion.id;
};

const handleRemove = (id: string) => {
  const index = currentRegions.value.findIndex(r => r.id === id);
  if (index !== -1) {
    currentRegions.value.splice(index, 1);
    selectedRegionId.value = null;
  }
};

const handleChange = (region: IRegion) => {
  const index = currentRegions.value.findIndex(r => r.id === region.id);
  if (index !== -1) {
    currentRegions.value[index] = { ...region };
  }
};

const updateQuestionNumbers = (region: IRegion) => {
  const parts = region.meta.questionNumbersStr.split(/[,，\s]+/).filter((p: string) => p.trim());
  region.meta.questionNumbers = parts.map((p: string) => parseInt(p)).filter((n: number) => !isNaN(n));
  region.label = region.meta.questionNumbers.length > 0 
    ? `题号: ${region.meta.questionNumbers.join(',')}` 
    : `区域 ${currentRegions.value.indexOf(region) + 1}`;
};

const handlePageChange = () => {
  selectedRegionId.value = null;
  // Load sample image for the current page
  sampleImage.value = templateConfig.pages[currentPageIndex.value].sampleImage || '';
};

const clearTemplate = () => {
  templateConfig.pages.forEach(p => p.regions = []);
  selectedRegionId.value = null;
};

const goBack = () => {
  router.back();
};

const loadExam = async () => {
  try {
    const res = await axios.get(`/api/exams/${examId}`);
    exam.value = res.data;
    if (exam.value.templateConfig?.pages) {
      exam.value.templateConfig.pages.forEach((page: any) => {
        const targetPage = templateConfig.pages.find(p => p.pageIndex === page.pageIndex);
        if (targetPage) {
          // Load sample image
          targetPage.sampleImage = page.sampleImage || '';
          // Load regions
          targetPage.regions = page.regions.map((r: any) => ({
            ...r,
            id: r.id || `reg_${Math.random().toString(36).substr(2, 9)}`,
            label: r.label || (r.questionNumbers?.length ? `题号: ${r.questionNumbers.join(',')}` : '区域'),
            meta: {
              questionNumbers: r.questionNumbers || [],
              questionNumbersStr: (r.questionNumbers || []).join(',')
            }
          }));
        }
      });
    }
    // Set current page sample image
    if (templateConfig.pages[0]?.sampleImage) {
      sampleImage.value = templateConfig.pages[0].sampleImage;
    }
  } catch (error) {
    ElMessage.error('加载试卷信息失败');
  }
};

const saveTemplate = async () => {
  saving.value = true;
  try {
    const dataToSave = {
      templateConfig: {
        pages: templateConfig.pages.map(p => ({
          pageIndex: p.pageIndex,
          sampleImage: p.sampleImage,
          regions: p.regions.map(r => ({
            id: r.id,
            type: r.type,
            label: r.label,
            questionNumbers: r.meta.questionNumbers,
            x: r.x,
            y: r.y,
            w: r.w,
            h: r.h
          }))
        }))
      }
    };

    await axios.put(`/api/exams/${examId}`, {
      ...exam.value,
      ...dataToSave
    });
    ElMessage.success('模板保存成功');
  } catch (error) {
    ElMessage.error('保存失败');
  } finally {
    saving.value = false;
  }
};

onMounted(() => {
  loadExam();
});
</script>

<style scoped>
.select-none {
  user-select: none;
}
</style>


<style scoped>
.select-none {
  user-select: none;
  -webkit-user-drag: none;
}
</style>