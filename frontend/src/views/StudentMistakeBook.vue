<template>
  <StudentLayout>
    <div class="h-full flex flex-col font-sans">
      <!-- Main Content -->
      <div class="w-full flex-1">

        <!-- Filter Tabs -->
      <div class="flex items-center justify-between mb-4">
        <div class="flex space-x-1 bg-slate-100 p-1 rounded-lg w-fit">
          <button
            v-for="tab in tabs"
            :key="tab.id"
            @click="currentTab = tab.id"
            class="px-4 py-1.5 text-sm font-medium rounded-md transition-all duration-200"
            :class="currentTab === tab.id ? 'bg-white text-teal-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'"
          >
            {{ tab.label }}
          </button>
        </div>
        <div class="text-sm text-slate-500">
          <span class="font-medium text-slate-900">{{ filteredMistakes.length }}</span> 道错题
        </div>
      </div>

      <!-- Grid -->
      <div v-if="loading" class="flex justify-center py-20">
        <div class="animate-spin text-4xl text-teal-500">🔄</div>
      </div>
      
      <div v-else-if="filteredMistakes.length === 0" class="text-center py-20 bg-white rounded-2xl border border-dashed border-slate-200">
        <div class="text-6xl mb-4 opacity-50">📂</div>
        <p class="text-slate-400 font-medium">暂无相关错题</p>
        <button @click="triggerUpload" class="mt-4 text-teal-600 hover:text-teal-700 font-bold hover:underline">
          点击上传第一道错题
        </button>
      </div>

      <div v-else class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <MistakeCard 
          v-for="m in filteredMistakes" 
          :key="m._id" 
          :mistake="m"
          @start-review="handleStartReview"
        />
      </div>
    </div>
    </div>

    <!-- Upload FAB -->
    <div class="fixed bottom-8 right-8 z-40">
      <button 
        @click="triggerUpload"
        class="w-14 h-14 bg-teal-500 hover:bg-teal-600 text-white rounded-full shadow-xl flex items-center justify-center text-2xl transition-transform hover:scale-110 active:scale-95"
        title="上传新错题"
      >
        📷
      </button>
      <input 
        type="file" 
        ref="fileInput" 
        class="hidden" 
        accept="image/*" 
        @change="handleFileUpload"
      />
    </div>
  </StudentLayout>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import { mistakeApi } from '../api/mistake';
import MistakeCard from '../components/MistakeCard.vue';
import StudentLayout from '../components/StudentLayout.vue';
import type { StudentMistake } from '../api/types';
import { MistakeStatus } from '../api/types';

const route = useRoute();
const studentId = route.params.id as string;
const mistakes = ref<StudentMistake[]>([]);
const loading = ref(true);
const currentTab = ref('OPEN');
const fileInput = ref<HTMLInputElement | null>(null);

const tabs = [
  { id: 'ALL', label: '全部' },
  { id: MistakeStatus.OPEN, label: '待处理' },
  { id: MistakeStatus.EXPLAINED, label: '已讲解' },
  { id: MistakeStatus.FIXED, label: '已修正' },
  { id: MistakeStatus.MASTERED, label: '已掌握' },
];

const filteredMistakes = computed(() => {
  if (currentTab.value === 'ALL') return mistakes.value;
  return mistakes.value.filter(m => m.status === currentTab.value);
});

onMounted(async () => {
  await loadMistakes();
});

async function loadMistakes() {
  loading.value = true;
  try {
    mistakes.value = await mistakeApi.getStudentMistakes(studentId);
  } finally {
    loading.value = false;
  }
}

function triggerUpload() {
  fileInput.value?.click();
}

async function handleFileUpload(event: Event) {
  const target = event.target as HTMLInputElement;
  if (!target.files || target.files.length === 0) return;
  
  const file = target.files[0];
  const reader = new FileReader();
  
  reader.onload = async (e) => {
    const base64 = e.target?.result as string;
    try {
      loading.value = true;
      // Ingest via Camera API (Mock OCR for now or backend handles it)
      const newMistake = await mistakeApi.ingestFromCamera({
        studentId,
        imageUrl: base64,
        ocrText: '正在识别中...' // Backend usually does OCR, but here we simulate
      });
      mistakes.value.unshift(newMistake);
      currentTab.value = 'OPEN';
      alert('上传成功！AI 正在分析...');
    } catch (err) {
      console.error(err);
      alert('上传失败，请重试');
    } finally {
      loading.value = false;
      if (fileInput.value) fileInput.value.value = ''; // Reset
    }
  };
  
  reader.readAsDataURL(file);
}

// Logic placeholder for card events
function handleStartReview() {
  alert('功能开发中...');
}
</script>
