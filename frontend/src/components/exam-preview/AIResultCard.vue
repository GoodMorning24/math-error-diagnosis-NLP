<template>
  <div
    class="ai-result-card rounded-lg border overflow-hidden group"
    :class="result.success ? 'border-indigo-100' : 'border-red-100'"
  >
    <!-- Header -->
    <div
      class="px-3 py-2 flex justify-between items-center gap-2"
      :class="result.success ? 'bg-indigo-50' : 'bg-red-50'"
    >
      <div class="flex items-center min-w-0">
        <h4
          class="font-semibold text-xs flex items-center mr-2"
          :class="result.success ? 'text-indigo-900' : 'text-red-900'"
        >
          <el-icon class="mr-0.5 text-xs"><Monitor /></el-icon>
          {{ providerName }}
        </h4>
      </div>
      <div class="flex items-center gap-1 flex-shrink-0">
        <!-- Retry button -->
        <el-button
          v-if="!result.success || isRetrying"
          type="primary"
          link
          size="small"
          :loading="isRetrying"
          @click="$emit('retry', result.provider)"
          title="重新生成"
          class="text-xs"
        >
          <el-icon><RefreshRight /></el-icon>
        </el-button>
        <!-- Delete button (hover) -->
        <div class="opacity-0 group-hover:opacity-100 transition-opacity">
          <el-button
            type="danger"
            link
            size="small"
            @click="$emit('delete', result.provider)"
            title="删除此解答"
          >
            <el-icon><Delete /></el-icon>
          </el-button>
        </div>
        <!-- Apply button (for successful results) -->
        <el-button
          v-if="result.success && result.answer"
          type="success"
          size="small"
          plain
          @click="$emit('apply-answer', result.answer)"
          class="text-xs"
        >
          设为标准
        </el-button>
        <!-- Correctness tag -->
        <el-tag
          v-if="result.success && standardAnswer"
          :type="isCorrect ? 'success' : 'warning'"
          size="small"
        >
          {{ isCorrect ? '一致' : '不一致' }}
        </el-tag>
      </div>
    </div>

    <!-- Content -->
    <div class="p-3 bg-white">
      <template v-if="result.success">
        <!-- Collapsible Reasoning -->
        <div class="mb-2">
          <div
            class="flex items-center gap-1 text-xs text-gray-500 cursor-pointer hover:text-gray-700 mb-2"
            @click="$emit('toggle-expand', result.provider)"
          >
            <el-icon
              class="text-xs"
              :class="{ 'rotate-90': expanded }"
            >
              <ArrowRight />
            </el-icon>
            <span class="font-medium">解析过程</span>
            <!-- View Full button -->
            <el-button
              v-if="result.reasoning"
              type="primary"
              link
              size="small"
              class="ml-auto text-xs"
              @click.stop="showFullReasoning = true"
            >
              <el-icon class="mr-0.5"><FullScreen /></el-icon>
              完整查看
            </el-button>
          </div>
          <div
            v-show="expanded"
            class="text-xs text-gray-600 leading-relaxed text-left break-words max-h-[300px] overflow-y-auto bg-gray-50 rounded p-2"
          >
            <MarkdownRenderer :content="result.reasoning || ''" />
            <div v-if="result.isStreaming" class="mt-2 flex items-center gap-2 text-indigo-500 animate-pulse">
              <el-icon class="is-loading"><Refresh /></el-icon>
              <span>正在生成中...</span>
            </div>
          </div>
        </div>
        <!-- Answer - Always Visible -->
        <div class="flex items-baseline gap-2 bg-indigo-50 rounded p-2 border border-indigo-100">
          <span class="text-xs font-semibold text-indigo-900 flex-shrink-0">答案:</span>
          <span class="text-sm font-bold text-indigo-700 break-words">
            <MathRenderer
              :formula="result.answer || (result.isStreaming ? '生成中...' : '见解析')"
              inline
            />
          </span>
        </div>
      </template>
      <template v-else>
        <div class="text-xs text-red-600">{{ result.error }}</div>
      </template>
    </div>

    <!-- Full Reasoning Dialog (Draggable) -->
    <Teleport to="body">
      <div
        v-if="showFullReasoning"
        class="fixed inset-0 z-9999 pointer-events-none"
        style="z-index: 9999;"
      >
        <!-- Draggable Dialog -->
        <div
          class="absolute pointer-events-auto bg-white rounded-lg shadow-2xl border border-gray-200 overflow-hidden"
          :style="dialogStyle"
          @mousedown="startDrag"
        >
          <!-- Header (Drag Handle) -->
          <div
            class="px-4 py-3 bg-gradient-to-r from-indigo-500 to-indigo-600 cursor-move flex justify-between items-center select-none"
            @mousedown="startDrag"
          >
            <div class="flex items-center gap-2">
              <el-icon class="text-white text-sm"><Monitor /></el-icon>
              <h3 class="text-sm font-semibold text-white">{{ providerName }} - 完整解析</h3>
            </div>
            <div class="flex items-center gap-1">
              <el-button
                type="info"
                link
                size="small"
                class="text-white hover:text-indigo-100"
                @click="copyReasoning"
                title="复制内容"
              >
                <el-icon><DocumentCopy /></el-icon>
              </el-button>
              <el-button
                type="info"
                link
                size="small"
                class="text-white hover:text-indigo-100"
                @click="showFullReasoning = false"
                title="关闭"
              >
                <el-icon><Close /></el-icon>
              </el-button>
            </div>
          </div>

          <!-- Content -->
          <div class="p-4 max-h-[70vh] max-w-[800px] overflow-y-auto">
            <div class="prose prose-sm max-w-none">
              <MarkdownRenderer :content="result.reasoning || ''" />
            </div>
            <div v-if="result.isStreaming" class="mt-4 flex items-center gap-2 text-indigo-500 animate-pulse">
              <el-icon class="is-loading"><Refresh /></el-icon>
              <span>正在生成中...</span>
            </div>
          </div>

          <!-- Footer -->
          <div class="px-4 py-3 bg-gray-50 border-t border-gray-200 flex justify-end gap-2">
            <el-button size="small" @click="showFullReasoning = false">关闭</el-button>
            <el-button type="primary" size="small" @click="copyReasoning">
              <el-icon class="mr-1"><DocumentCopy /></el-icon>
              复制
            </el-button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, reactive, onMounted, onUnmounted } from 'vue';
import { ElMessage } from 'element-plus';
import {
  Monitor,
  RefreshRight,
  Delete,
  ArrowRight,
  Refresh,
  FullScreen,
  DocumentCopy,
  Close,
} from '@element-plus/icons-vue';
import MarkdownRenderer from '@/components/MarkdownRenderer.vue';
import MathRenderer from '@/components/MathRenderer.vue';
import type { AIResult } from '@/types/ai';

interface Props {
  result: AIResult;
  standardAnswer?: string;
  isRetrying?: boolean;
  expanded?: boolean;
}

const props = defineProps<Props>();

defineEmits<{
  'apply-answer': [answer: string];
  'retry': [provider: string];
  'delete': [provider: string];
  'toggle-expand': [provider: string];
}>();

const providerName = computed(() => {
  const names: Record<string, string> = {
    deepseek: 'DeepSeek-V3',
    doubao: '豆包',
    bigmodel: '智谱智能体',
    openai: 'OpenAI GPT-4o',
    gemini: 'Google Gemini',
    qwen: '通义千问',
  };
  return names[props.result.provider] || props.result.provider;
});

/**
 * Simple correctness check (exact match for now)
 * Could be enhanced with fuzzy matching
 */
const isCorrect = computed(() => {
  if (!props.standardAnswer || !props.result.answer) return false;
  return props.standardAnswer.trim().toLowerCase() === props.result.answer.trim().toLowerCase();
});

// Dialog state
const showFullReasoning = ref(false);

// Storage key for dialog position
const POSITION_STORAGE_KEY = 'ai-reasoning-dialog-position';

// Load saved position or use default centered position
const getSavedPosition = () => {
  try {
    const saved = localStorage.getItem(POSITION_STORAGE_KEY);
    if (saved) {
      const position = JSON.parse(saved);
      // Validate position is within current viewport
      const isValid = (
        position.x >= 0 &&
        position.y >= 0 &&
        position.x < window.innerWidth &&
        position.y < window.innerHeight
      );
      if (isValid) {
        return position;
      }
    }
  } catch (error) {
    console.warn('Failed to load dialog position:', error);
  }
  // Default: centered
  return {
    x: Math.max(0, window.innerWidth / 2 - 400), // Center horizontally
    y: Math.max(0, window.innerHeight / 2 - 300), // Center vertically
  };
};

// Dialog position (restored from storage or centered)
const dialogPosition = reactive(getSavedPosition());

const dialogStyle = computed(() => ({
  left: `${dialogPosition.x}px`,
  top: `${dialogPosition.y}px`,
  width: '800px',
  maxWidth: '90vw',
}));

// Dragging state
let isDragging = false;
let dragStartX = 0;
let dragStartY = 0;
let dialogStartX = 0;
let dialogStartY = 0;

/**
 * Save dialog position to localStorage
 */
function saveDialogPosition() {
  try {
    localStorage.setItem(POSITION_STORAGE_KEY, JSON.stringify({
      x: dialogPosition.x,
      y: dialogPosition.y,
    }));
  } catch (error) {
    console.warn('Failed to save dialog position:', error);
  }
}

/**
 * Start dragging the dialog
 */
function startDrag(e: MouseEvent) {
  // Only drag when clicking on the header
  if ((e.target as HTMLElement).closest('.cursor-move')) {
    isDragging = true;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    dialogStartX = dialogPosition.x;
    dialogStartY = dialogPosition.y;

    document.addEventListener('mousemove', onDrag);
    document.addEventListener('mouseup', stopDrag);
  }
}

/**
 * Handle drag movement
 */
function onDrag(e: MouseEvent) {
  if (!isDragging) return;

  const deltaX = e.clientX - dragStartX;
  const deltaY = e.clientY - dragStartY;

  dialogPosition.x = dialogStartX + deltaX;
  dialogPosition.y = dialogStartY + deltaY;

  // Keep dialog within viewport bounds
  const dialogWidth = 800;
  const dialogHeight = 400;

  if (dialogPosition.x < 0) dialogPosition.x = 0;
  if (dialogPosition.y < 0) dialogPosition.y = 0;
  if (dialogPosition.x + dialogWidth > window.innerWidth) {
    dialogPosition.x = window.innerWidth - dialogWidth;
  }
  if (dialogPosition.y + dialogHeight > window.innerHeight) {
    dialogPosition.y = window.innerHeight - dialogHeight;
  }
}

/**
 * Stop dragging
 */
function stopDrag() {
  if (isDragging) {
    isDragging = false;
    document.removeEventListener('mousemove', onDrag);
    document.removeEventListener('mouseup', stopDrag);
    // Save position after drag ends
    saveDialogPosition();
  }
}

/**
 * Copy reasoning to clipboard
 */
async function copyReasoning() {
  try {
    await navigator.clipboard.writeText(props.result.reasoning || '');
    ElMessage.success('已复制到剪贴板');
  } catch (error) {
    ElMessage.error('复制失败，请手动复制');
  }
}

/**
 * Ensure dialog stays within viewport when window resizes
 */
function handleResize() {
  const dialogWidth = 800;
  const dialogHeight = 400;

  let adjusted = false;

  // Adjust horizontal position
  if (dialogPosition.x + dialogWidth > window.innerWidth) {
    dialogPosition.x = Math.max(0, window.innerWidth - dialogWidth);
    adjusted = true;
  }

  // Adjust vertical position
  if (dialogPosition.y + dialogHeight > window.innerHeight) {
    dialogPosition.y = Math.max(0, window.innerHeight - dialogHeight);
    adjusted = true;
  }

  // Save if position was adjusted
  if (adjusted) {
    saveDialogPosition();
  }
}

// Lifecycle hooks
onMounted(() => {
  window.addEventListener('resize', handleResize);
});

onUnmounted(() => {
  window.removeEventListener('resize', handleResize);
});
</script>

<style scoped>
.ai-result-card {
  transition: all 0.2s;
}

.ai-result-card:hover {
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}
</style>
