<template>
  <div class="question-type-batch-editor">
    <!-- Header with toolbar -->
    <div class="flex items-center justify-between mb-4 p-3 bg-white rounded-lg shadow">
      <div class="flex items-center gap-2">
        <h3 class="text-lg font-semibold">批量修改题目类型</h3>
        <el-tag type="info">{{ questions.length }} 题</el-tag>
      </div>
      <div class="flex items-center gap-2">
        <el-button size="small" @click="toggleSelectAll">
          {{ allSelected ? '取消全选' : '全选' }}
        </el-button>
        <el-select
          v-model="batchType"
          size="small"
          placeholder="选择类型"
          style="width: 120px"
        >
          <el-option
            v-for="option in typeOptions"
            :key="option.value"
            :label="option.label"
            :value="option.value"
          >
            <div class="flex items-center">
              <span :style="{ color: option.color }" class="mr-1">●</span>
              {{ option.label }}
            </div>
          </el-option>
        </el-select>
        <el-button
          size="small"
          type="primary"
          :disabled="selectedIds.length === 0 || !batchType"
          @click="applyBatchType"
        >
          应用 ({{ selectedIds.length }})
        </el-button>
      </div>
    </div>

    <!-- Type filter -->
    <div class="mb-3 p-2 bg-gray-50 rounded-lg">
      <span class="text-sm text-gray-500 mr-2">筛选：</span>
      <el-radio-group v-model="filterType" size="small">
        <el-radio-button label="">全部</el-radio-button>
        <el-radio-button
          v-for="option in typeOptions"
          :key="option.value"
          :label="option.value"
        >
          {{ option.label }}
        </el-radio-button>
      </el-radio-group>
    </div>

    <!-- Questions grid -->
    <div class="grid grid-cols-5 gap-3 max-h-[60vh] overflow-y-auto p-2">
      <div
        v-for="(q, index) in filteredQuestions"
        :key="q.id || index"
        :class="[
          'relative border-2 rounded-lg overflow-hidden cursor-pointer transition-all',
          {
            'ring-2 ring-blue-500 bg-blue-50': selectedIds.includes(q.id || String(index)),
            'border-blue-500': selectedIds.includes(q.id || String(index)),
            'border-gray-200 hover:border-blue-300': !selectedIds.includes(q.id || String(index))
          }
        ]"
        @click="toggleSelection(q.id || String(index), $event.ctrlKey)"
        @dblclick="openQuickTypeMenu(q, index)"
      >
        <!-- Question image -->
        <el-image
          :src="q.imageUrl"
          fit="cover"
          class="w-full h-20 block"
          :preview-src-list="[q.imageUrl]"
          :preview-teleported="true"
          :z-index="9999"
        />

        <!-- Question number badge -->
        <div class="absolute top-1 left-1 bg-black/60 text-white text-xs px-1.5 py-0.5 rounded">
          {{ q.number }}
        </div>

        <!-- Current type badge -->
        <div class="absolute top-1 right-1">
          <el-tag
            :type="getTypeTagType(q.type)"
            size="small"
            effect="dark"
          >
            {{ getTypeLabel(q.type) }}
          </el-tag>
        </div>

        <!-- Selection indicator -->
        <div
          v-if="selectedIds.includes(q.id || String(index))"
          class="absolute bottom-0 left-0 right-0 bg-blue-500 text-white text-xs py-1 text-center"
        >
          已选中
        </div>
      </div>
    </div>

    <!-- Quick type change menu (using popover for inline editing) -->
    <el-popover
      ref="quickTypeMenuRef"
      :visible="quickTypeMenuVisible"
      placement="bottom"
      width="150"
      :show-arrow="true"
      @hide="quickTypeMenuVisible = false"
    >
      <template #reference>
        <span ref="quickTypeMenuTriggerRef" style="display: none;"></span>
      </template>
      <div>
        <p class="text-sm text-gray-500 mb-2">修改第 {{ editingQuestion?.number }} 题类型：</p>
        <el-button
          v-for="option in typeOptions"
          :key="option.value"
          size="small"
          class="w-full mb-1"
          @click="quickChangeType(option.value)"
        >
          <span :style="{ color: option.color }" class="mr-1">●</span>
          {{ option.label }}
        </el-button>
      </div>
    </el-popover>

    <!-- Stats -->
    <div class="mt-4 p-3 bg-gray-50 rounded-lg text-sm text-gray-600">
      <span class="font-medium">统计：</span>
      <span v-for="option in typeOptions" :key="option.value" class="mr-3">
        <span :style="{ color: option.color }" class="font-medium">●</span>
        {{ option.label }}: {{ getQuestionCountByType(option.value) }}
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { ElMessage } from 'element-plus';
import type { RecognizedQuestion } from './EduTutorPreview.vue';

export interface QuestionTypeOption {
  value: string;
  label: string;
  color: string;
}

const props = defineProps<{
  questions: RecognizedQuestion[];
  typeOptions?: QuestionTypeOption[];
}>();

const emit = defineEmits<{
  (e: 'update:type', payload: { ids: string[]; newType: string }): void;
}>();

// Default type options
const defaultTypeOptions: QuestionTypeOption[] = [
  { value: 'choice', label: '单选题', color: '#67c23a' },
  { value: 'multiple_choice', label: '多选题', color: '#e6a23c' },
  { value: 'fill', label: '填空题', color: '#909399' },
  { value: 'essay', label: '解答题', color: '#409eff' },
];

const typeOptions = computed(() => props.typeOptions || defaultTypeOptions);

// State
const selectedIds = ref<string[]>([]);
const batchType = ref<string>('');
const filterType = ref<string>('');
const quickTypeMenuVisible = ref(false);
const editingQuestion = ref<RecognizedQuestion | null>(null);
const editingQuestionIndex = ref(-1);

// Refs for menu positioning
const quickTypeMenuRef = ref();
const quickTypeMenuTriggerRef = ref();

// Computed
const filteredQuestions = computed(() => {
  if (!filterType.value) return props.questions;
  return props.questions.filter(q => q.type === filterType.value);
});

const allSelected = computed(() => {
  return filteredQuestions.value.length > 0 &&
    filteredQuestions.value.every((q, index) =>
      selectedIds.value.includes(q.id || String(index))
    );
});

// Methods
const getTypeLabel = (type: string) => {
  const option = typeOptions.value.find(opt => opt.value === type);
  return option?.label || type;
};

const getTypeTagType = (type: string) => {
  const typeMap: Record<string, any> = {
    choice: 'success',
    multiple_choice: 'warning',
    fill: 'info',
    essay: 'primary',
  };
  return typeMap[type] || '';
};

const toggleSelection = (id: string, addToSelection: boolean) => {
  const index = selectedIds.value.indexOf(id);
  if (index >= 0) {
    if (addToSelection) {
      selectedIds.value.splice(index, 1);
    } else {
      // Single click without ctrl - just select this one
      selectedIds.value = [id];
    }
  } else {
    if (addToSelection) {
      selectedIds.value.push(id);
    } else {
      selectedIds.value = [id];
    }
  }
};

const toggleSelectAll = () => {
  if (allSelected.value) {
    selectedIds.value = [];
  } else {
    selectedIds.value = filteredQuestions.value.map((q, index) => q.id || String(index));
  }
};

const applyBatchType = () => {
  if (!batchType.value) {
    ElMessage.warning('请选择题目类型');
    return;
  }

  if (selectedIds.value.length === 0) {
    ElMessage.warning('请先选择题目');
    return;
  }

  emit('update:type', { ids: selectedIds.value, newType: batchType.value });
  ElMessage.success(`已修改 ${selectedIds.value.length} 道题目为 ${getTypeLabel(batchType.value)}`);
  selectedIds.value = [];
  batchType.value = '';
};

const openQuickTypeMenu = (question: RecognizedQuestion, index: number) => {
  editingQuestion.value = question;
  editingQuestionIndex.value = index;
  quickTypeMenuVisible.value = true;
};

const quickChangeType = (newType: string) => {
  if (!editingQuestion.value) return;

  const id = editingQuestion.value!.id || String(editingQuestionIndex.value);
  emit('update:type', { ids: [id], newType });

  ElMessage.success(`第 ${editingQuestion.value!.number} 题已修改为 ${getTypeLabel(newType)}`);
  quickTypeMenuVisible.value = false;
  editingQuestion.value = null;
};

const getQuestionCountByType = (type: string) => {
  return props.questions.filter(q => q.type === type).length;
};
</script>

<style scoped>
.question-type-batch-editor {
  width: 100%;
}
</style>
