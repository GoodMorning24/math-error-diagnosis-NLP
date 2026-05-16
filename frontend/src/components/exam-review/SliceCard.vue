<template>
  <div class="slice-card border rounded-lg bg-white overflow-hidden"
       :class="{ 'ring-2 ring-blue-500': isActive }">
    <!-- Header -->
    <div class="flex items-center justify-between px-3 py-2 bg-gray-50 border-b">
      <span class="font-medium text-sm">#{{ index + 1 }}</span>
      <div class="flex items-center gap-1">
        <el-button size="small" :icon="ArrowUp" circle
                      :disabled="index === 0 || disabled"
                      @click="$emit('moveUp')" />
        <el-button size="small" :icon="ArrowDown" circle
                      :disabled="index === total - 1 || disabled"
                      @click="$emit('moveDown')" />
        <el-button size="small" :icon="Delete" circle type="danger"
                      :disabled="disabled"
                      @click="handleDelete" />
      </div>
    </div>

    <!-- Image Preview -->
    <div class="p-2 cursor-pointer hover:bg-gray-50">
      <el-image :src="slice.imageUrl" fit="contain"
           class="w-full h-32 rounded border" />
    </div>

    <!-- Status -->
    <div class="px-3 py-2 border-t">
      <el-tag :type="statusTagType" size="small">{{ statusText }}</el-tag>
    </div>

    <!-- Content -->
    <div class="px-3 py-2 border-t max-h-40 overflow-y-auto">
      <template v-if="isEditing">
        <el-input v-model="editContent" type="textarea" :rows="5" />
        <div class="flex gap-2 mt-2">
          <el-button size="small" @click="cancelEdit">取消</el-button>
          <el-button size="small" type="primary" @click="saveEdit">保存</el-button>
        </div>
      </template>
      <template v-else>
        <MarkdownRenderer v-if="displayContent" :content="displayContent" class="text-sm" />
        <div v-else class="text-gray-400 text-sm">暂无识别内容</div>
      </template>
    </div>

    <!-- Actions -->
    <div class="px-3 py-2 border-t bg-gray-50">
      <template v-if="slice.status === 'pending'">
        <el-button type="primary" size="small" :loading="isRecognizing"
                       :disabled="disabled" @click="$emit('recognize')">
          {{ isRecognizing ? '识别中...' : '识别' }}
        </el-button>
      </template>
      <template v-else-if="slice.status === 'recognizing'">
        <el-button type="primary" size="small" disabled>识别中...</el-button>
        <el-button type="warning" size="small" @click="$emit('restart')">重新识别</el-button>
        <el-button type="danger" size="small" @click="$emit('abort')">中断</el-button>
      </template>
      <template v-else-if="slice.status === 'recognized'">
        <el-button size="small" @click="$emit('cancel')">取消</el-button>
        <el-button type="success" size="small" @click="$emit('confirm')">确认保存</el-button>
      </template>
      <template v-else-if="slice.status === 'confirmed'">
        <el-button size="small" @click="startEdit">编辑</el-button>
        <el-button size="small" @click="$emit('recognize')">重新识别</el-button>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { ArrowUp, ArrowDown, Delete } from '@element-plus/icons-vue';
import { ElMessageBox } from 'element-plus';
import type { ExamReviewSlice } from '@/types/exam-review';
import MarkdownRenderer from '@/components/MarkdownRenderer.vue';

const props = defineProps<{
  slice: ExamReviewSlice;
  index: number;
  total: number;
  isActive?: boolean;
  disabled?: boolean;
  isRecognizing?: boolean;
}>();

const emit = defineEmits<{
  recognize: [];
  confirm: [];
  cancel: [];
  abort: [];
  restart: [];
  edit: [content: string];
  delete: [];
  moveUp: [];
  moveDown: [];
}>();

const isEditing = ref(false);
const editContent = ref('');

const statusTagType = computed(() => {
  switch (props.slice.status) {
    case 'pending': return 'info';
    case 'recognizing': return 'warning';
    case 'recognized': return 'warning';
    case 'confirmed': return 'success';
    default: return 'info';
  }
});

const statusText = computed(() => {
  switch (props.slice.status) {
    case 'pending': return '待识别';
    case 'recognizing': return '识别中...';
    case 'recognized': return '已识别(待确认)';
    case 'confirmed': return '已确认';
    default: return '未知';
  }
});

const displayContent = computed(() => {
  return props.slice.editedMarkdown || props.slice.markdown || '';
});

const handleDelete = async () => {
  try {
    await ElMessageBox.confirm(
      `确定要删除切片 #${props.index + 1} 吗？此操作不可撤销。`,
      '确认删除',
      { confirmButtonText: '确认删除', cancelButtonText: '取消', type: 'warning' }
    );
    emit('delete');
  } catch { /* User cancelled */ }
};

const startEdit = () => {
  editContent.value = displayContent.value;
  isEditing.value = true;
};

const cancelEdit = () => {
  isEditing.value = false;
  editContent.value = '';
};

const saveEdit = () => {
  emit('edit', editContent.value);
  isEditing.value = false;
};
</script>

<style scoped>
.slice-card { transition: all 0.2s ease; }
.slice-card:hover { box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1); }
.prose { font-size: 13px; line-height: 1.5; }
</style>
