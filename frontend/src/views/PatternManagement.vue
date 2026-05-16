<!-- New Component: SmartEditor logic moved to script setup -->

<template>
  <div class="flex h-screen bg-gray-50 overflow-hidden">
    <!-- Sidebar: Pattern List -->
    <div class="w-1/3 bg-white border-r flex flex-col min-w-[350px]">
      <div class="p-4 border-b space-y-3">
        <div class="flex justify-between items-center">
          <h2 class="text-lg font-bold text-gray-800">题型库</h2>
          <el-button type="primary" size="small" @click="createNew">+ 新建</el-button>
        </div>
        
        <!-- Search & Filter -->
        <el-input 
          v-model="searchQuery" 
          placeholder="搜索题型名称..." 
          size="small"
          clearable
        />
        
        <el-select 
          v-model="filterKpId" 
          placeholder="按知识点筛选" 
          size="small" 
          class="w-full"
          clearable
          filterable
        >
          <el-option 
            v-for="kp in allKnowledgePoints" 
            :key="kp.id" 
            :label="kp.name" 
            :value="kp.id" 
          />
        </el-select>

        <!-- Select All Bar -->
        <div class="flex items-center justify-between px-1 py-1 border-t pt-3">
          <el-checkbox
            v-model="isAllSelected"
            :indeterminate="isIndeterminate"
            @change="handleSelectAllChange"
            class="!mr-2"
          >
            全选 (当前 {{ filteredPatterns.length }} 项)
          </el-checkbox>
          <span v-if="selectedIds.length > 0" class="text-[10px] text-gray-400">已选 {{ selectedIds.length }} 项</span>
        </div>

        <div v-if="selectedIds.length > 0" class="flex justify-between items-center bg-red-50 p-2 rounded text-xs animate-fade-in">
          <span class="text-red-600 font-bold">批量操作中</span>
          <el-button type="danger" size="small" link @click="batchDelete">批量删除</el-button>
        </div>
      </div>

      <!-- Pattern List -->
      <div class="flex-1 overflow-y-auto p-2">
        <div 
          v-for="p in filteredPatterns" 
          :key="p._id"
          @click="selectPattern(p)"
          :class="['group p-3 mb-2 rounded border cursor-pointer transition flex items-start gap-3', selectedId === p._id ? 'bg-blue-50 border-blue-200 shadow-sm' : 'hover:bg-gray-50 border-transparent']"
        >
          <el-checkbox 
            :model-value="selectedIds.includes(p._id)" 
            @change="toggleSelect(p._id)" 
            @click.stop
            class="mt-1"
          />
          <div class="flex-1 min-w-0">
            <div class="font-medium text-gray-900 truncate">{{ p.name }}</div>
            <div class="text-[10px] text-gray-400 mt-1 flex gap-2">
              <span class="bg-gray-100 px-1 rounded">ROI: {{ p.examFrequencyWeight }}</span>
              <span class="bg-gray-100 px-1 rounded">{{ p.difficultyLevel }}星</span>
              <span v-if="p.coreKnowledgePoints?.length" class="text-blue-500">
                关联: {{ p.coreKnowledgePoints.length }}
              </span>
            </div>
          </div>
        </div>
        
        <el-empty v-if="filteredPatterns.length === 0" description="未找到匹配题型" />
      </div>
    </div>

    <!-- Main: Editor -->
    <div class="flex-1 flex flex-col h-full overflow-hidden" v-if="currentPattern">
      <!-- Header -->
      <div class="bg-white p-4 border-b flex justify-between items-center shadow-sm z-10">
        <div class="flex-1">
          <input 
            v-model="currentPattern.name" 
            class="text-xl font-bold bg-transparent border-b border-dashed border-gray-300 focus:border-blue-500 outline-none w-full max-w-lg" 
            placeholder="请输入题型名称"
          />
        </div>
        <div class="flex gap-2">
          <el-button type="success" :loading="saving" @click="save">💾 保存</el-button>
          <el-button type="danger" plain @click="deletePattern">删除</el-button>
        </div>
      </div>

      <!-- Content -->
      <div class="flex-1 overflow-y-auto p-6 space-y-6 bg-gray-50">
        
        <!-- 1. Knowledge Point Association -->
        <el-card shadow="never" class="!border-none">
          <template #header>
            <span class="text-sm font-bold text-gray-500 uppercase tracking-wider">知识点关联</span>
          </template>
          <el-select
            v-model="currentPattern.coreKnowledgePoints"
            multiple
            filterable
            placeholder="选择该题型对应的原子知识点"
            class="w-full"
            tag-type="success"
          >
            <el-option
              v-for="kp in allKnowledgePoints"
              :key="kp.id"
              :label="kp.name"
              :value="kp.id"
            />
          </el-select>
          <p class="text-xs text-gray-400 mt-2">这些知识点将作为该题型的最小诊断单元。</p>
        </el-card>

        <!-- 2. Definition -->
        <el-card shadow="never" class="!border-none">
          <template #header>
            <span class="text-sm font-bold text-gray-500 uppercase tracking-wider">题型定义 (LaTeX支持)</span>
          </template>
          <SmartEditor 
            v-model="currentPattern.definition" 
            :rows="4" 
            placeholder="描述该题型的标准形式... (点击编辑，失焦预览)" 
          />
        </el-card>

        <!-- 3. ROI Settings -->
        <el-card shadow="never" class="!border-none">
          <template #header>
            <span class="text-sm font-bold text-gray-500 uppercase tracking-wider">核心指标 (ROI)</span>
          </template>
          <div class="grid grid-cols-3 gap-6">
            <div>
              <label class="block text-xs font-bold text-gray-400 mb-2">高考考频 (1-10)</label>
              <el-input-number v-model="currentPattern.examFrequencyWeight" :min="1" :max="10" class="!w-full" />
            </div>
            <div>
              <label class="block text-xs font-bold text-gray-400 mb-2">难度系数 (1-5)</label>
              <el-rate v-model="currentPattern.difficultyLevel" class="mt-2" />
            </div>
            <div>
              <label class="block text-xs font-bold text-gray-400 mb-2">平均分值</label>
              <el-input-number v-model="currentPattern.averageScoreValue" :min="1" class="!w-full" />
            </div>
          </div>
        </el-card>

        <!-- 3. Solving Steps -->
        <el-card shadow="never" class="!border-none">
          <template #header>
            <div class="flex justify-between items-center w-full">
              <span class="text-sm font-bold text-gray-500 uppercase tracking-wider">标准解题路径 (Blueprint)</span>
              <el-button type="primary" link @click="addStep">+ 添加步骤</el-button>
            </div>
          </template>
          
          <div class="space-y-4">
            <div 
              v-for="(step, idx) in currentPattern.solvingStrategy" 
              :key="idx" 
              class="flex gap-4 p-4 bg-white rounded border border-gray-200 relative group shadow-sm"
            >
              <div class="flex-shrink-0 w-8 h-8 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
                {{ idx + 1 }}
              </div>
              <div class="flex-1 space-y-3">
                <el-input v-model="step.name" placeholder="步骤名称" />
                <SmartEditor 
                  v-model="step.description" 
                  :rows="2" 
                  placeholder="详细操作描述... (支持公式)" 
                />
                
                <!-- Pitfalls -->
                <div class="flex flex-wrap gap-2 items-center">
                  <span class="text-xs text-red-500 font-bold">⚠️ 易错点:</span>
                  <el-tag
                    v-for="(pit, pIdx) in step.criticalPitfalls"
                    :key="pIdx"
                    closable
                    type="danger"
                    size="default"
                    class="!h-auto !py-1"
                    @close="removePitfall(idx, pIdx)"
                  >
                    <MathRenderer :formula="pit" inline />
                  </el-tag>
                  <el-input 
                    size="small"
                    class="!w-24"
                    placeholder="+ 回车"
                    @keyup.enter="addPitfall($event, idx)"
                  />
                </div>
              </div>
              <el-button 
                type="danger" 
                :icon="Delete" 
                circle 
                size="small" 
                class="absolute -top-2 -right-2 opacity-0 group-hover:opacity-100 transition shadow-md z-10"
                @click="removeStep(idx)"
              />
            </div>
          </div>
        </el-card>
      </div>
    </div>
    
    <!-- Empty State -->
    <div v-else class="flex-1 flex flex-col items-center justify-center text-gray-400 bg-gray-50">
      <el-icon :size="64" class="mb-4 opacity-20"><Files /></el-icon>
      <p>请从左侧选择题型或新建</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, defineComponent, h } from 'vue';
import { patternApi } from '../api/pattern';
import axios from 'axios'; // For KP fetch
import { ElMessage, ElMessageBox } from 'element-plus';
import { Files, Delete } from '@element-plus/icons-vue';
import type { QuestionPattern, SolvingStep, KnowledgePoint } from '../api/types';
import MathRenderer from '../components/MathRenderer.vue';

// Define SmartEditor component locally inside setup
const SmartEditor = defineComponent({
  props: {
    modelValue: String,
    placeholder: String,
    rows: { type: Number, default: 2 }
  },
  emits: ['update:modelValue'],
  setup(props, { emit }) {
    const isEditing = ref(false);
    
    // Auto-resize textarea logic
    const adjustHeight = (el: HTMLTextAreaElement) => {
      el.style.height = 'auto';
      el.style.height = el.scrollHeight + 'px';
    };

    return () => h('div', { 
      class: 'smart-editor w-full group relative cursor-pointer',
      onClick: () => { if(!isEditing.value) isEditing.value = true; }
    }, [
      // Preview Mode
      !isEditing.value && props.modelValue 
        ? h('div', { class: 'p-3 bg-gray-50 border border-gray-200 rounded hover:border-blue-300 min-h-[42px] transition-colors w-full overflow-hidden' }, [
            h(MathRenderer, { formula: props.modelValue })
          ])
        : null,
        
      // Empty Placeholder
      !isEditing.value && !props.modelValue
        ? h('div', { class: 'p-3 text-gray-400 italic text-sm border border-dashed rounded bg-white' }, props.placeholder)
        : null,

      // Edit Mode
      isEditing.value 
        ? h('textarea', {
            value: props.modelValue,
            rows: props.rows,
            class: 'w-full p-3 border rounded focus:ring-2 focus:ring-blue-500 outline-none text-sm font-sans leading-relaxed resize-none overflow-hidden block',
            placeholder: props.placeholder,
            onInput: (e: any) => {
              emit('update:modelValue', e.target.value);
              adjustHeight(e.target);
            },
            onBlur: () => isEditing.value = false,
            ref: (el: any) => {
              if (el) {
                el.focus();
                adjustHeight(el);
              }
            }
          }) 
        : null
    ]);
  }
});
const patterns = ref<QuestionPattern[]>([]);
const allKnowledgePoints = ref<KnowledgePoint[]>([]);
const searchQuery = ref('');
const filterKpId = ref<string | null>(null);
const selectedIds = ref<string[]>([]);
const selectedId = ref<string | null>(null);
const currentPattern = ref<QuestionPattern | null>(null);
const saving = ref(false);

const filteredPatterns = computed(() => {
  return patterns.value.filter(p => {
    const matchesSearch = !searchQuery.value || p.name.includes(searchQuery.value);
    const matchesKp = !filterKpId.value || p.coreKnowledgePoints?.includes(filterKpId.value);
    return matchesSearch && matchesKp;
  });
});

// Select All Logic
const isAllSelected = ref(false);
const isIndeterminate = computed(() => {
  const visibleIds = filteredPatterns.value.map(p => p._id);
  const selectedVisibleCount = selectedIds.value.filter(id => visibleIds.includes(id)).length;
  return selectedVisibleCount > 0 && selectedVisibleCount < visibleIds.length;
});

function handleSelectAllChange(val: boolean) {
  const visibleIds = filteredPatterns.value.map(p => p._id);
  if (val) {
    // Add missing IDs from visible list
    const newIds = new Set([...selectedIds.value, ...visibleIds]);
    selectedIds.value = Array.from(newIds);
  } else {
    // Remove all visible IDs from selected list
    selectedIds.value = selectedIds.value.filter(id => !visibleIds.includes(id));
  }
}

// Watch filtered list to update Select All checkbox state
import { watch } from 'vue';
watch(filteredPatterns, (newVal) => {
  const visibleIds = newVal.map(p => p._id);
  const selectedVisibleCount = selectedIds.value.filter(id => visibleIds.includes(id)).length;
  isAllSelected.value = visibleIds.length > 0 && selectedVisibleCount === visibleIds.length;
}, { deep: true });

onMounted(async () => {
  await Promise.all([
    loadPatterns(),
    loadKnowledgePoints()
  ]);
});

async function loadPatterns() {
  patterns.value = await patternApi.findAll();
}

async function loadKnowledgePoints() {
  try {
    const res = await axios.get('http://localhost:3001/knowledge-points');
    allKnowledgePoints.value = res.data;
  } catch (e) {
    console.error('获取知识点失败', e);
  }
}

function selectPattern(p: QuestionPattern) {
  selectedId.value = p._id;
  currentPattern.value = JSON.parse(JSON.stringify(p));
}

function toggleSelect(id: string) {
  const idx = selectedIds.value.indexOf(id);
  if (idx === -1) selectedIds.value.push(id);
  else selectedIds.value.splice(idx, 1);
}

function createNew() {
  const newPattern: Partial<QuestionPattern> = {
    name: '新建题型',
    examFrequencyWeight: 5,
    difficultyLevel: 3,
    averageScoreValue: 5,
    solvingStrategy: [],
    coreKnowledgePoints: []
  };
  currentPattern.value = newPattern as QuestionPattern;
  selectedId.value = null;
}

function addStep() {
  if (!currentPattern.value) return;
  if (!currentPattern.value.solvingStrategy) currentPattern.value.solvingStrategy = [];
  
  const newStep: SolvingStep = {
    stepIndex: currentPattern.value.solvingStrategy.length + 1,
    name: '',
    description: '',
    criticalPitfalls: []
  };
  currentPattern.value.solvingStrategy.push(newStep);
}

function removeStep(idx: number) {
  currentPattern.value?.solvingStrategy.splice(idx, 1);
}

function addPitfall(e: any, stepIdx: number) {
  const val = e.target.value.trim();
  if (val && currentPattern.value) {
    currentPattern.value.solvingStrategy[stepIdx].criticalPitfalls.push(val);
    e.target.value = '';
  }
}

function removePitfall(stepIdx: number, pIdx: number) {
  currentPattern.value?.solvingStrategy[stepIdx].criticalPitfalls.splice(pIdx, 1);
}

async function save() {
  if (!currentPattern.value) return;
  saving.value = true;
  try {
    if (currentPattern.value._id) {
      await patternApi.update(currentPattern.value._id, currentPattern.value);
    } else {
      const created = await patternApi.create(currentPattern.value);
      currentPattern.value._id = created._id;
    }
    ElMessage.success('保存成功');
    await loadPatterns();
  } catch (e) {
    ElMessage.error('保存失败');
  } finally {
    saving.value = false;
  }
}

async function batchDelete() {
  if (selectedIds.value.length === 0) return;
  
  await ElMessageBox.confirm(`确定要删除选中的 ${selectedIds.value.length} 个题型吗？`, '警告', {
    type: 'warning',
    confirmButtonText: '确定删除',
    cancelButtonText: '取消'
  });

  try {
    await patternApi.removeMany(selectedIds.value);
    ElMessage.success('批量删除成功');
    selectedIds.value = [];
    await loadPatterns();
    if (currentPattern.value && selectedIds.value.includes(currentPattern.value._id)) {
      currentPattern.value = null;
    }
  } catch (e) {
    ElMessage.error('操作失败');
  }
}

async function deletePattern() {
  if (!currentPattern.value?._id) return;
  await ElMessageBox.confirm('确定要删除该题型吗？', '警告', { type: 'warning' });
  await patternApi.remove(currentPattern.value._id);
  currentPattern.value = null;
  await loadPatterns();
}
</script>

<style scoped>
:deep(.el-card__header) {
  padding: 12px 20px;
  background-color: #fafafa;
}
</style>