<template>
  <el-dialog
    v-model="dialogVisible"
    :title="computedTitle"
    :fullscreen="fullscreen"
    width="95%"
    destroy-on-close
    @opened="onDialogOpened"
    @closed="onDialogClosed"
  >
    <!-- Multi-image switcher -->
    <div v-if="images.length > 1" class="image-switcher flex items-center justify-center gap-4 mb-4">
      <el-button
        :disabled="currentImageIndex === 0"
        @click="switchImage(currentImageIndex - 1)"
        circle
        size="small"
      >
        <el-icon><ArrowLeft /></el-icon>
      </el-button>

      <span class="text-sm font-medium">
        {{ currentImageIndex + 1 }} / {{ images.length }}
      </span>

      <el-button
        :disabled="currentImageIndex === images.length - 1"
        @click="switchImage(currentImageIndex + 1)"
        circle
        size="small"
      >
        <el-icon><ArrowRight /></el-icon>
      </el-button>
    </div>

    <QuestionRegionEditor
      v-if="dialogVisible && currentImageUrl"
      :image-url="currentImageUrl"
      :regions="localRegions"
      :selected-ids="localSelectedIds"
      :readonly="effectiveReadonly"
      :show-labels="props.showLabels"
      :mode="mode"
      @select="handleSelect"
      @add="handleAdd"
      @delete="handleDelete"
      @update:region="handleRegionUpdate"
      @update:regions="handleRegionsUpdate"
      @update:question-number="handleQuestionNumberUpdate"
      @update:question-type="handleQuestionTypeUpdate"
    />

    <template #footer>
      <div class="flex justify-between items-center">
        <div class="text-sm text-gray-500">
          共 {{ localRegions.length }} 个区域
        </div>
        <div>
          <el-button @click="handleCancel">取消</el-button>
          <el-button
            type="primary"
            @click="handleConfirm"
            :disabled="effectiveReadonly"
          >
            确认修改
          </el-button>
        </div>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { ArrowLeft, ArrowRight } from '@element-plus/icons-vue';
import QuestionRegionEditor from './QuestionRegionEditor.vue';
import type { EditableRegion } from '../shared/types/question-editor';

interface Props {
  modelValue: boolean;
  mode?: 'previewOnly' | 'editable';
  imageUrl?: string;           // Single image mode (backward compatibility)
  images?: string[];           // Multi-image mode
  currentImageIndex?: number;  // Current image index for multi-image mode
  regions: EditableRegion[];
  selectedIds?: string[];
  fullscreen?: boolean;
  showLabels?: boolean;        // Whether to show labels on regions
}

const props = withDefaults(defineProps<Props>(), {
  mode: 'editable',
  imageUrl: '',
  images: () => [],
  currentImageIndex: 0,
  selectedIds: () => [],
  fullscreen: true,
  showLabels: true,
});

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void;
  (e: 'update:regions', regions: EditableRegion[]): void;
  (e: 'confirm', regions: EditableRegion[]): void;
  (e: 'select', ids: string[]): void;
  (e: 'add', region: EditableRegion): void;
  (e: 'delete', id: string): void;
  (e: 'update:region', region: EditableRegion): void;
  (e: 'update:questionNumber', region: EditableRegion, value: number): void;
  (e: 'update:questionType', region: EditableRegion, value: string): void;
  (e: 'update:currentImageIndex', index: number): void;  // For multi-image mode
}>();

const dialogVisible = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val),
});

const effectiveReadonly = computed(() => props.mode === 'previewOnly');
const effectiveEditMode = computed(() => props.mode === 'editable');
const computedTitle = computed(() => {
  return props.mode === 'previewOnly' ? '查看识别区域' : '调整识别区域';
});

// Current image URL (supports both single and multi-image mode)
const currentImageUrl = computed(() => {
  // Multi-image mode
  if (props.images && props.images.length > 0) {
    return props.images[props.currentImageIndex] || '';
  }
  // Single image mode (backward compatibility)
  return props.imageUrl || '';
});

// 本地状态管理
const localRegions = ref<EditableRegion[]>([]);
const localSelectedIds = ref<string[]>([]);

// 用于跟踪是否已经从 props 同步过数据
const hasSyncedFromProps = ref(false);

// 同步数据的辅助函数
const syncFromProps = () => {
  console.log('[QuestionRegionEditorDialog] syncFromProps', {
    regionsCount: props.regions.length,
    firstBox: props.regions[0]?.normalizedBox,
  });
  localRegions.value = JSON.parse(JSON.stringify(props.regions));
  localSelectedIds.value = [...props.selectedIds];
  hasSyncedFromProps.value = true;
};

// 监听 dialog 可见性变化
watch(() => props.modelValue, (visible, oldVisible) => {
  console.log('[QuestionRegionEditorDialog] dialog visibility changed', {
    visible,
    oldVisible,
    hasSyncedFromProps: hasSyncedFromProps.value,
  });
  
  // Dialog 刚打开（从 false/undefined 变为 true）
  if (visible && !oldVisible) {
    // 如果 regions 已有数据，立即同步
    if (props.regions.length > 0) {
      syncFromProps();
    } else {
      // 否则标记为未同步，等待 regions 有数据时再同步
      hasSyncedFromProps.value = false;
    }
  } else if (!visible && oldVisible) {
    // Dialog 关闭，重置同步状态
    console.log('[QuestionRegionEditorDialog] dialog CLOSED');
    hasSyncedFromProps.value = false;
  }
}, { immediate: true });

// 监听 props.regions 变化 - 仅在 dialog 可见且尚未同步时同步
watch(() => props.regions, (newRegions) => {
  console.log('[QuestionRegionEditorDialog] watch props.regions', {
    visible: props.modelValue,
    hasSyncedFromProps: hasSyncedFromProps.value,
    newRegionsCount: newRegions.length,
    localRegionsCount: localRegions.value.length,
  });
  
  // 只有当 dialog 可见、还没同步过、且新数据有内容时才同步
  if (props.modelValue && !hasSyncedFromProps.value && newRegions.length > 0) {
    console.log('[QuestionRegionEditorDialog] initial sync from props.regions watch');
    syncFromProps();
  }
}, { immediate: true, deep: true });

// 监听 selectedIds 变化 - 始终同步（因为选中状态可能从外部改变）
watch(() => props.selectedIds, (newIds) => {
  if (props.modelValue) {
    localSelectedIds.value = [...newIds];
  }
}, { immediate: true });

// Switch image in multi-image mode
const switchImage = (index: number) => {
  if (index >= 0 && index < (props.images?.length || 0)) {
    emit('update:currentImageIndex', index);
  }
};

// 事件处理
const handleConfirm = () => {
  emit('update:regions', localRegions.value);
  emit('confirm', localRegions.value);
  dialogVisible.value = false;
};

const handleCancel = () => {
  dialogVisible.value = false;
};

const handleSelect = (ids: string[]) => {
  localSelectedIds.value = ids;
  emit('select', ids);
};

const handleAdd = (region: EditableRegion) => {
  localRegions.value.push(region);
  emit('add', region);
};

const handleDelete = (id: string) => {
  localRegions.value = localRegions.value.filter(r => r.id !== id);
  emit('delete', id);
};

const handleRegionUpdate = (region: EditableRegion) => {
  const index = localRegions.value.findIndex(r => r.id === region.id);
  if (index >= 0) {
    localRegions.value[index] = region;
  }
  emit('update:region', region);
};

const handleRegionsUpdate = (regions: EditableRegion[]) => {
  console.log('[QuestionRegionEditorDialog] handleRegionsUpdate', {
    regionsCount: regions.length,
    firstBox: regions[0]?.normalizedBox,
  });
  // 直接更新本地状态，不再需要 isLocalUpdating 锁
  // 因为我们已经不再监听 props.regions 的变化
  localRegions.value = JSON.parse(JSON.stringify(regions));
  emit('update:regions', regions);
};

const handleQuestionNumberUpdate = (region: EditableRegion, value: number) => {
  emit('update:questionNumber', region, value);
};

const handleQuestionTypeUpdate = (region: EditableRegion, value: string) => {
  emit('update:questionType', region, value);
};

// 弹窗打开/关闭回调
const onDialogOpened = () => {
  // 可以在这里添加初始化逻辑
};

const onDialogClosed = () => {
  // 清理本地状态
  localSelectedIds.value = [];
};
</script>

<style scoped>
/* Image switcher styles */
.image-switcher {
  padding: 8px 16px;
  background: #f5f5f5;
  border-radius: 8px;
}

/* 弹窗内容区域样式 */
:deep(.el-dialog__body) {
  padding: 0;
  height: calc(100vh - 120px);
  overflow: hidden;
}

:deep(.el-dialog__footer) {
  padding: 12px 20px;
  border-top: 1px solid #e5e7eb;
}
</style>
