<template>
  <div class="question-region-editor" :style="{ height: height }">
    <!-- 工具栏：更加紧凑 -->
    <div v-if="showToolbar" class="toolbar mb-2 p-2 bg-white rounded-lg shadow-sm border border-gray-200 flex items-center justify-between shrink-0">
      <div class="flex items-center gap-1.5">
        <el-button size="small" @click="handleAddRegion" type="primary" :disabled="effectiveReadonly">
          <el-icon class="mr-1"><Plus /></el-icon>
          添加
        </el-button>
        <el-button
          size="small"
          @click="handleDeleteSelected"
          :disabled="store.selectedIds.length === 0 || effectiveReadonly"
          type="danger"
          plain
        >
          <el-icon class="mr-1"><Delete /></el-icon>
          删除 ({{ store.selectedIds.length }})
        </el-button>
        
        <div class="w-px h-4 bg-gray-200 mx-1"></div>

        <el-button size="small" @click="handleToggleEditMode" :type="store.editMode ? 'warning' : 'default'">
          <el-icon class="mr-1"><Edit /></el-icon>
          {{ store.editMode ? '完成' : '编辑框' }}
        </el-button>

        <el-button size="small" @click="handleAutoSort" :disabled="effectiveReadonly" plain>
          <el-icon class="mr-1"><Sort /></el-icon>
          排序
        </el-button>

        <el-button
          size="small"
          @click="handleMergeSelected"
          :disabled="store.selectedIds.length < 2 || effectiveReadonly"
          plain
        >
          <el-icon class="mr-1"><Connection /></el-icon>
          合并 ({{ store.selectedIds.length }})
        </el-button>

        <el-button size="small" @click="store.toggleSidebar()" plain>
           <el-icon><component :is="store.isSidebarOpen ? Fold : Expand" /></el-icon>
        </el-button>
      </div>
      <div class="text-xs text-gray-400 hidden sm:block">
        {{ store.editMode ? '拖拽调整，Delete 删除' : '点击区域选择题目' }}
      </div>
    </div>

    <!-- 图片未加载时 -->
    <div v-if="!imageUrl" class="flex-1 flex items-center justify-center bg-gray-50 rounded-lg border-2 border-dashed border-gray-200">
      <div class="text-center">
        <el-icon class="text-4xl text-gray-300 mb-2"><Picture /></el-icon>
        <p class="text-gray-400 text-sm">暂无试卷图片</p>
      </div>
    </div>

    <!-- 主内容区域 -->
    <div v-else class="flex flex-1 min-h-0 overflow-hidden">
      <!-- 左侧：图片编辑区域 (Canvas) -->
      <div 
        ref="viewportRef"
        class="image-panel flex-1 bg-gray-200 rounded-lg relative min-h-0 overflow-hidden select-none border border-gray-200"
        @wheel.prevent="handleWheel"
        @mousedown="handleCanvasMouseDown"
        @mousemove="handleGlobalMouseMove"
        @mouseup="handleGlobalMouseUp"
        @mouseleave="handleGlobalMouseUp"
        :style="{ cursor: cursorStyle }"
      >
        <!-- 画布变换层 -->
        <div 
          class="canvas-layer absolute origin-top-left will-change-transform"
          :class="{ 'transition-transform duration-75': !store.dragState.isDragging }"
          :style="transformStyle"
        >
          <img
            ref="imageRef"
            :src="imageUrl"
            class="absolute top-0 left-0 pointer-events-none"
            :style="imageStyle"
            @load="onImageLoad"
            @error="onImageError"
            draggable="false"
          />

          <!-- SVG 覆盖层 -->
          <svg
            ref="svgRef"
            v-show="imageLoaded"
            class="absolute top-0 left-0 w-full h-full overflow-visible"
            :viewBox="svgViewBox"
            preserveAspectRatio="none"
            @mousedown="!effectiveReadonly && !isSpacePressed && handleSvgMouseDown($event)"
          >
            <!-- 区域层 -->
            <g
              v-for="region in store.regions"
              :key="region.id"
              class="region-group"
              :class="[{ 'selected': store.selectedIds.includes(region.id) }, { 'locked': region.isLocked }]"
              @click.stop="!isPanning && handleSelectRegion(region.id, $event.ctrlKey)"
            >
              <!-- 区域填充和边框 -->
              <rect
                :x="getDisplayBox(region).x"
                :y="getDisplayBox(region).y"
                :width="getDisplayBox(region).w"
                :height="getDisplayBox(region).h"
                :fill="getRegionFill(region)"
                :stroke="getRegionStroke(region)"
                :stroke-dasharray="region.metadata?.isExtension ? '6,4' : '0'"
                stroke-width="2"
                vector-effect="non-scaling-stroke"
                class="region-rect"
              />

              <!-- 题号标签 -->
              <text
                v-show="showLabels"
                :x="getDisplayBox(region).x + getDisplayBox(region).w / 2"
                :y="Math.max(20, getDisplayBox(region).y - 10)"
                text-anchor="middle"
                font-size="16"
                font-weight="bold"
                :fill="store.selectedIds.includes(region.id) ? '#1e40af' : '#3b82f6'"
                class="region-label pointer-events-none"
                style="paint-order: stroke; stroke: #fff; stroke-width: 3px;"
              >
                {{ region.label || `第${region.metadata?.questionNumber || '?'}题` }}
              </text>

              <!-- 扩展区域徽章 -->
              <g v-if="region.metadata?.isExtension" class="pointer-events-none">
                <rect
                  :x="getDisplayBox(region).x + getDisplayBox(region).w - 40"
                  :y="getDisplayBox(region).y + 4"
                  width="36"
                  height="16"
                  rx="4"
                  fill="rgba(249, 115, 22, 0.9)"
                  stroke="#f97316"
                  stroke-width="1"
                />
                <text
                  :x="getDisplayBox(region).x + getDisplayBox(region).w - 22"
                  :y="getDisplayBox(region).y + 15"
                  text-anchor="middle"
                  font-size="10"
                  font-weight="bold"
                  fill="#fff"
                  class="pointer-events-none"
                >
                  扩展
                </text>
              </g>

              <!-- 扩展源区域徽章 -->
              <g v-if="region.metadata?.isExtendedBy && region.metadata?.isExtendedBy !== '__pending__'" class="pointer-events-none">
                <rect
                  :x="getDisplayBox(region).x + getDisplayBox(region).w - 52"
                  :y="getDisplayBox(region).y + 4"
                  width="48"
                  height="16"
                  rx="4"
                  fill="rgba(251, 146, 60, 0.8)"
                  stroke="#fb923c"
                  stroke-width="1"
                />
                <text
                  :x="getDisplayBox(region).x + getDisplayBox(region).w - 28"
                  :y="getDisplayBox(region).y + 15"
                  text-anchor="middle"
                  font-size="10"
                  font-weight="bold"
                  fill="#fff"
                  class="pointer-events-none"
                >
                  扩展源
                </text>
              </g>

              <!-- 合并标记 -->
              <g v-if="region.metadata?.isMerged && !region.metadata?.isExtension" class="pointer-events-none">
                <rect
                  :x="getDisplayBox(region).x + getDisplayBox(region).w - 40"
                  :y="getDisplayBox(region).y + 4"
                  width="36"
                  height="16"
                  rx="4"
                  fill="rgba(168, 85, 247, 0.9)"
                  stroke="#a855f7"
                  stroke-width="1"
                />
                <text
                  :x="getDisplayBox(region).x + getDisplayBox(region).w - 22"
                  :y="getDisplayBox(region).y + 15"
                  text-anchor="middle"
                  font-size="10"
                  font-weight="bold"
                  fill="#fff"
                  class="pointer-events-none"
                >
                  合并
                </text>
              </g>

              <!-- 扩展按钮（选中区域右侧） -->
              <g v-if="!effectiveReadonly && store.selectedIds.includes(region.id) && !store.extensionMode.isActive && !region.metadata?.isExtension && !region.metadata?.isExtendedBy">
                <foreignObject
                  :x="getDisplayBox(region).x + getDisplayBox(region).w + 4"
                  :y="getDisplayBox(region).y + getDisplayBox(region).h / 2 - 16"
                  width="32"
                  height="32"
                  class="pointer-events-auto"
                >
                  <div
                    @click.stop="handleStartExtensionMode(region.id)"
                    class="w-8 h-8 rounded-full bg-orange-500 hover:bg-orange-600 shadow-lg hover:scale-110 transition-all cursor-pointer flex items-center justify-center"
                    title="扩展区域"
                  >
                    <el-icon :size="14" color="#fff"><ArrowRight /></el-icon>
                  </div>
                </foreignObject>
              </g>

              <!-- 确认按钮（扩展区域右侧） -->
              <g v-if="!effectiveReadonly && store.extensionMode.step === 2 && region.metadata?.isExtension">
                <foreignObject
                  :x="getDisplayBox(region).x + getDisplayBox(region).w + 4"
                  :y="getDisplayBox(region).y + getDisplayBox(region).h / 2 - 16"
                  width="32"
                  height="32"
                  class="pointer-events-auto"
                >
                  <div
                    @click.stop="handleConfirmExtensionMerge"
                    class="w-8 h-8 rounded-full bg-green-500 hover:bg-green-600 shadow-lg hover:scale-110 transition-all cursor-pointer flex items-center justify-center"
                    title="确认合并"
                  >
                    <el-icon :size="14" color="#fff"><Check /></el-icon>
                  </div>
                </foreignObject>
              </g>

              <!-- 拖拽手柄（仅编辑模式且选中时显示） -->
              <g v-if="store.editMode && store.selectedIds.includes(region.id) && !effectiveReadonly && !region.isLocked">
                <!-- 移动手柄 -->
                <rect
                  :x="getRegionHandles(region).moveHandle.x"
                  :y="getRegionHandles(region).moveHandle.y"
                  :width="getRegionHandles(region).moveHandle.w"
                  :height="getRegionHandles(region).moveHandle.h"
                  fill="rgba(59, 130, 246, 0.4)"
                  style="cursor: move"
                  @mousedown.stop="!isSpacePressed && startDrag($event, region.id, 'move')"
                />

                <!-- 四角调整手柄 -->
                <rect
                  v-for="handle in getRegionHandles(region).cornerHandles"
                  :key="'corner-' + handle.type"
                  :x="handle.x" :y="handle.y" :width="handle.w" :height="handle.h"
                  fill="#fff" stroke="#3b82f6" stroke-width="1" vector-effect="non-scaling-stroke"
                  :style="{ cursor: handle.type + '-resize' }"
                  @mousedown.stop="!isSpacePressed && startDrag($event, region.id, handle.type)"
                />

                <!-- 边缘调整手柄 -->
                <rect
                  v-for="handle in getRegionHandles(region).edgeHandles"
                  :key="'edge-' + handle.type"
                  :x="handle.x - handle.w/2" :y="handle.y - handle.h/2" :width="handle.w" :height="handle.h"
                  fill="#fff" stroke="#3b82f6" stroke-width="1" vector-effect="non-scaling-stroke"
                  :style="{ cursor: (handle.type === 'n' || handle.type === 's' ? 'ns' : 'ew') + '-resize' }"
                  @mousedown.stop="!isSpacePressed && startDrag($event, region.id, handle.type)"
                />
              </g>
            </g>
          </svg>
        </div>

        <!-- 取消按钮（扩展模式时显示） -->
        <div
          v-if="store.extensionMode.isActive"
          class="absolute top-4 left-4 z-30"
        >
          <button
            @click="handleCancelExtension"
            class="px-3 py-1.5 bg-gray-800 hover:bg-gray-700 text-white text-sm rounded-lg shadow-lg flex items-center gap-1.5 transition-colors"
          >
            <el-icon><Close /></el-icon>
            取消扩展 (ESC)
          </button>
        </div>

        <!-- 预览面板（扩展模式时显示） -->
        <div
          v-if="store.extensionMode.step === 2 && (previewUrl || isGeneratingPreview)"
          class="absolute bottom-4 left-4 z-30 bg-white rounded-lg shadow-xl border border-gray-200 p-3 max-w-xs"
        >
          <div class="flex items-center justify-between mb-2">
            <span class="text-sm font-medium text-gray-700">合并预览</span>
            <el-icon v-if="isGeneratingPreview" class="animate-spin text-gray-400"><Loading /></el-icon>
          </div>
          <div v-if="previewUrl" class="bg-gray-100 rounded border border-gray-200 overflow-hidden">
            <img :src="previewUrl" class="w-full h-auto" alt="预览" />
          </div>
          <div v-else class="bg-gray-100 rounded border border-gray-200 h-24 flex items-center justify-center">
            <span class="text-gray-400 text-sm">生成中...</span>
          </div>
        </div>
        
        <!-- 加载指示 -->
        <div v-if="!imageLoaded" class="absolute inset-0 flex items-center justify-center bg-gray-100 z-10">
          <div class="text-center">
            <el-icon class="text-4xl text-gray-400 mb-2 animate-spin"><Loading /></el-icon>
            <p class="text-gray-500">正在加载图片...</p>
          </div>
        </div>

        <!-- 缩放控制 -->
        <div class="absolute bottom-4 right-4 bg-white/90 backdrop-blur shadow-md rounded-lg p-1.5 flex flex-col gap-1 z-20 border border-gray-200">
          <button class="p-1.5 hover:bg-gray-100 rounded text-gray-600" @click="zoomIn"><el-icon><ZoomIn /></el-icon></button>
          <button class="p-1.5 hover:bg-gray-100 rounded text-gray-600" @click="zoomOut"><el-icon><ZoomOut /></el-icon></button>
          <button class="p-1.5 hover:bg-gray-100 rounded text-gray-600" @click="fitToScreen"><el-icon><FullScreen /></el-icon></button>
          <div class="h-px bg-gray-200 my-0.5"></div>
          <button class="p-1 text-xs font-medium text-gray-600 hover:bg-gray-100 rounded" @click="resetZoom">{{ Math.round(zoomLevel * 100) }}%</button>
        </div>
      </div>

      <!-- 右侧：题目编辑面板 -->
      <div 
        class="questions-panel flex flex-col bg-white rounded-lg shadow min-h-0 transition-all duration-300 ease-in-out border-l border-gray-200"
        :class="[store.isSidebarOpen ? 'w-80 opacity-100 ml-3' : 'w-0 opacity-0 overflow-hidden ml-0 p-0 border-0']"
      >
        <div class="p-3 border-b bg-gray-50 flex justify-between items-center">
          <h3 class="font-medium text-sm">题目列表 ({{ store.regions.length }})</h3>
        </div>

        <div class="flex-1 overflow-y-auto p-1.5 space-y-1.5 min-h-0" @dragover.prevent>
          <div
            v-for="(question, index) in store.regions"
            :key="question.id"
            :draggable="!effectiveReadonly"
            @dragstart="handleListDragStart($event, index)"
            @dragenter="handleListDragEnter($event, index)"
            @dragend="handleListDragEnd"
            @drop="handleListDrop"
            :class="[
              'p-1.5 rounded border cursor-pointer transition-all hover:shadow-sm relative',
              store.selectedIds.includes(question.id) ? 'border-blue-500 bg-blue-50/50 ring-1 ring-blue-500/20' : 'border-gray-100 bg-gray-50/30 hover:border-blue-300',
              question.confirmed === false ? 'border-red-200 bg-red-50/50' : '',
              { 'opacity-40 scale-95': store.draggingIndex === index }
            ]"
            @click="handleSelectRegion(question.id, false)"
          >
            <!-- 题目头部：题号和类型 -->
            <div class="flex items-center gap-1.5 mb-1.5">
              <div class="flex items-center shrink-0 min-w-[80px]" @click.stop>
                <!-- 编辑模式 -->
                <div v-if="editingNumberId === question.id" class="flex items-center animate-fadeIn">
                  <el-input-number
                    v-model="tempNumberValue"
                    :min="1"
                    :controls="false"
                    size="small"
                    class="compact-number-input mr-1"
                    @keyup.enter="confirmEditingNumber(question)"
                    @keyup.esc="cancelEditingNumber"
                  />
                  <el-button 
                    link 
                    type="primary" 
                    size="small" 
                    class="!p-0 !h-auto mr-1"
                    @click="confirmEditingNumber(question)"
                  >
                    <el-icon><Check /></el-icon>
                  </el-button>
                </div>
                
                <!-- 查看模式 -->
                <div 
                  v-else 
                  class="flex items-center cursor-text hover:bg-gray-100 rounded px-1 py-0.5 transition-colors group"
                  @click="startEditingNumber(question)"
                >
                  <span class="text-[10px] text-gray-400 font-mono mr-1">NO.</span>
                  <span class="font-bold text-gray-700 text-sm group-hover:text-blue-600">
                    {{ question.metadata?.questionNumber || question.number || index + 1 }}
                  </span>
                  <el-icon class="ml-1 text-gray-300 text-xs opacity-0 group-hover:opacity-100 transition-opacity"><Edit /></el-icon>
                </div>
              </div>

              <el-select
                :model-value="question.metadata?.originalType || 'choice'"
                size="small"
                class="flex-1 min-w-[70px]"
                :disabled="effectiveReadonly"
                @update:model-value="(val: string) => handleUpdateQuestionType(question.id, val)"
                @click.stop
              >
                <el-option label="单选" value="choice" />
                <el-option label="多选" value="multiple_choice" />
                <el-option label="填空" value="fill" />
                <el-option label="解答" value="essay" />
              </el-select>
            </div>

            <!-- 题目预览：图片和内容 -->
            <div class="flex items-start gap-1.5">
              <div 
                v-if="question.imageUrl" 
                class="w-10 h-10 rounded border border-gray-100 overflow-hidden flex-shrink-0 bg-white"
              >
                <img
                  :src="question.imageUrl"
                  class="w-full h-full object-cover"
                />
              </div>
              <div class="flex-1 min-w-0">
                <p class="text-[11px] text-gray-500 line-clamp-1 leading-tight mb-1">
                  {{ question.content || '无内容' }}
                </p>
                <div class="flex items-center gap-1">
                  <el-tag v-if="question.metadata?.isMerged" size="small" type="warning" effect="dark" class="scale-75 origin-left">合并</el-tag>
                  <el-tag v-if="question.confirmed === false" size="small" type="danger" effect="dark" class="scale-75 origin-left">已拒绝</el-tag>
                  <el-tag v-else-if="question.isEdited" size="small" type="success" effect="plain" class="scale-75 origin-left">已编辑</el-tag>
                  <el-tag v-else size="small" type="info" effect="plain" class="scale-75 origin-left">{{ getTypeLabel(question.metadata?.originalType || 'choice') }}</el-tag>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue';
import { Plus, Delete, Loading, Edit, ZoomIn, ZoomOut, FullScreen, Sort, Fold, Expand, Picture, Check, Connection, ArrowRight, Close } from '@element-plus/icons-vue';
import { ElMessage } from 'element-plus';
import type { HandleType } from '../shared/types/question-editor';
import { useInteractiveCanvas } from '../composables/useInteractiveCanvas';
import { useRegionDrag } from '../composables/useRegionDrag';
import { useRegionEditorStore, type ExtendedRegion } from '../stores/regionEditorStore';
import { ImageKit } from '../utils/image-kit';

// ========== Props & Emits ==========

const props = withDefaults(defineProps<{
  imageUrl?: string;
  regions: ExtendedRegion[];
  readonly?: boolean;
  showLabels?: boolean;
  selectedIds?: string[];
  minRegionSize?: number;
  mode?: 'previewOnly' | 'editable';
  height?: string;
}>(), {
  readonly: false,
  showLabels: true,
  selectedIds: () => [],
  minRegionSize: 0.02,
  mode: 'editable',
  height: '700px',
});

const emit = defineEmits<{
  (e: 'update:regions', regions: ExtendedRegion[]): void;
  (e: 'add', region: ExtendedRegion): void;
  (e: 'delete', id: string): void;
  (e: 'select', ids: string[]): void;
  (e: 'update:region', region: ExtendedRegion): void;
  (e: 'update:questionNumber', region: ExtendedRegion, value: number): void;
  (e: 'update:questionType', region: ExtendedRegion, value: string): void;
}>();

// ========== Store ==========

const store = useRegionEditorStore();

// ========== Refs ==========

const svgRef = ref<SVGElement | null>(null);
const viewportRef = ref<HTMLElement | null>(null);
const imageLoaded = ref(false);
const imageDimensions = ref({ width: 0, height: 0 });
const svgViewBox = ref('0 0 1 1');

// 题号编辑状态
const editingNumberId = ref<string | null>(null);
const tempNumberValue = ref<number | null>(null);

// 扩展模式状态
const previewBlob = ref<Blob | null>(null);
const previewUrl = ref<string | null>(null);
const isGeneratingPreview = ref(false);

// ========== Composables ==========

const {
  zoomLevel, isPanning, isSpacePressed, handleWheel, startPan, updatePan, endPan,
  zoomIn, zoomOut, resetZoom, fitToScreen, transformStyle, cursorStyle
} = useInteractiveCanvas(viewportRef, imageDimensions);

const { startDrag, handleDragMove, endDrag, cleanup: cleanupDrag } = useRegionDrag(
  svgRef,
  props.minRegionSize,
  () => {
    // 拖拽结束时同步到父组件
    emitRegionsUpdate();
  }
);

// ========== 外部数据同步（带锁定检查） ==========

// 监听 props.regions 变化，同步到 store
watch(() => props.regions, (newVal) => {
  console.log('[QuestionRegionEditor] watch props.regions triggered', {
    isLocked: store.isLocked,
    newValCount: newVal.length,
    newFirstBox: newVal[0]?.normalizedBox,
  });
  // 如果 store 处于锁定状态（排序中或拖拽中），跳过同步
  if (store.isLocked) {
    console.log('[QuestionRegionEditor] watch SKIPPED - store is locked');
    return;
  }
  store.syncFromExternal(newVal);
}, { immediate: true, deep: true });

// 监听 props.selectedIds 变化
watch(() => props.selectedIds, (newVal) => {
  if (!store.isLocked) {
    store.selectedIds.splice(0, store.selectedIds.length, ...newVal);
  }
}, { immediate: true });

// 图片变化时重置状态
watch(() => props.imageUrl, () => {
  imageLoaded.value = false;
  imageDimensions.value = { width: 0, height: 0 };
});

// ========== 图片加载 ==========

const onImageLoad = (e: Event) => {
  const img = e.target as HTMLImageElement;
  const width = img.naturalWidth || img.width;
  const height = img.naturalHeight || img.height;
  
  if (width > 0 && height > 0) {
    imageDimensions.value = { width, height };
    svgViewBox.value = `0 0 ${width} ${height}`;
    imageLoaded.value = true;
    nextTick(() => { fitToScreen(); });
  }
};

const onImageError = () => {
  ElMessage.error('图片加载失败，请检查路径');
  imageLoaded.value = false;
};

// ========== Computed ==========

const effectiveReadonly = computed(() => props.readonly || props.mode === 'previewOnly');
const showToolbar = computed(() => props.mode !== 'previewOnly' && !props.readonly);

const imageStyle = computed(() => {
  if (!imageLoaded.value) return { visibility: 'hidden' as const };
  return {
    width: imageDimensions.value.width + 'px',
    height: imageDimensions.value.height + 'px'
  };
});

// ========== 区域显示计算 ==========

const getDisplayBox = (region: ExtendedRegion) => {
  // 如果正在拖拽此区域，使用 currentDragBox
  const isDraggingThis = store.dragState.isDragging && store.dragState.regionId === region.id;
  const box = (isDraggingThis && store.currentDragBox.box)
    ? store.currentDragBox.box 
    : region.normalizedBox;
  
  return {
    x: box.x * imageDimensions.value.width,
    y: box.y * imageDimensions.value.height,
    w: box.w * imageDimensions.value.width,
    h: box.h * imageDimensions.value.height
  };
};

const getRegionHandles = (region: ExtendedRegion) => {
  const { x, y, w, h } = getDisplayBox(region);
  const handleSize = 12, cornerSize = 10;

  // 对于宽度锁定的区域（扩展区域），隐藏角手柄和右边缘手柄
  const isWidthLocked = region.isWidthLocked || false;

  return {
    cornerHandles: isWidthLocked ? [] : [
      { type: 'nw' as HandleType, x, y, w: cornerSize, h: cornerSize },
      { type: 'ne' as HandleType, x: x + w - cornerSize, y, w: cornerSize, h: cornerSize },
      { type: 'sw' as HandleType, x, y: y + h - cornerSize, w: cornerSize, h: cornerSize },
      { type: 'se' as HandleType, x: x + w - cornerSize, y: y + h - cornerSize, w: cornerSize, h: cornerSize },
    ],
    edgeHandles: [
      { type: 'n' as HandleType, x: x + w / 2, y, w: handleSize, h: handleSize },
      { type: 's' as HandleType, x: x + w / 2, y: y + h - handleSize / 2, w: handleSize, h: handleSize },
      // 宽度锁定时隐藏右边缘手柄，保留左边缘手柄（可以移动位置）
      ...(isWidthLocked ? [] : [
        { type: 'e' as HandleType, x: x + w - handleSize / 2, y: y + h / 2, w: handleSize, h: handleSize },
      ]),
      { type: 'w' as HandleType, x, y: y + h / 2, w: handleSize, h: handleSize },
    ],
    moveHandle: { x, y, w, h: Math.min(24, h) }
  };
};

const getRegionFill = (r: ExtendedRegion) => {
  // 扩展区域 - 橙色
  if (r.metadata?.isExtension) return 'rgba(249, 115, 22, 0.25)';
  // 扩展源区域 - 浅橙色
  if (r.metadata?.isExtendedBy && r.metadata?.isExtendedBy !== '__pending__') return 'rgba(249, 115, 22, 0.15)';
  // 合并区域 - 紫色
  if (r.metadata?.isMerged) return 'rgba(168, 85, 247, 0.2)';
  return store.editMode
    ? 'rgba(59, 130, 246, 0.2)'
    : (r.confirmed === false ? 'rgba(239, 68, 68, 0.15)' : 'rgba(34, 197, 94, 0.15)');
};

const getRegionStroke = (r: ExtendedRegion) => {
  // 扩展区域 - 橙色，虚线
  if (r.metadata?.isExtension) return '#f97316';
  // 扩展源区域 - 浅橙色
  if (r.metadata?.isExtendedBy && r.metadata?.isExtendedBy !== '__pending__') return '#fb923c';
  // 合并区域 - 紫色
  if (r.metadata?.isMerged) return '#a855f7';
  return store.editMode
    ? '#3b82f6'
    : (r.confirmed === false ? '#ef4444' : '#22c55e');
};

const getTypeLabel = (t: string) => {
  const labels: Record<string, string> = { 
    choice: '单选', 
    multiple_choice: '多选', 
    fill: '填空', 
    essay: '解答' 
  };
  return labels[t] || t;
};

// ========== 事件处理 ==========

/**
 * 向父组件发送区域更新
 */
const emitRegionsUpdate = () => {
  console.log('[QuestionRegionEditor] emitRegionsUpdate - BEFORE snapshot', {
    storeRegionsCount: store.regions.length,
    storeFirstBox: store.regions[0]?.normalizedBox,
    recentlyUpdated: [...store.recentlyUpdatedRegionIds],
  });
  const snapshot = store.getRegionsSnapshot();
  console.log('[QuestionRegionEditor] emitRegionsUpdate - AFTER snapshot', {
    snapshotCount: snapshot.length,
    snapshotFirstBox: snapshot[0]?.normalizedBox,
  });
  store.beginInternalUpdate();
  emit('update:regions', snapshot);
  // 使用 setTimeout 确保在所有响应式更新完成后才解锁
  setTimeout(() => {
    console.log('[QuestionRegionEditor] emitRegionsUpdate - timeout, ending internal update');
    store.endInternalUpdate();
  }, 100);
};

// --- 工具栏操作 ---

const handleAddRegion = () => {
  const newRegion = store.addRegion();
  emitRegionsUpdate();
  emit('add', newRegion);
};

const handleDeleteSelected = () => {
  const deletedIds = store.deleteSelected();
  emitRegionsUpdate();
  deletedIds.forEach((id: string) => emit('delete', id));
};

const handleToggleEditMode = () => {
  const wasEditMode = store.editMode;
  store.toggleEditMode();
  // 退出编辑模式时，确保所有修改都同步到父组件
  if (wasEditMode) {
    emitRegionsUpdate();
  }
};

const handleAutoSort = () => {
  store.autoSortByPosition();
  emitRegionsUpdate();
};

const handleMergeSelected = () => {
  const merged = store.mergeSelectedRegions();
  if (merged) {
    emitRegionsUpdate();
    ElMessage.success('区域已合并');
  }
};

// --- 区域选择 ---

const handleSelectRegion = (id: string, additive: boolean) => {
  store.selectRegion(id, additive);
  emit('select', [...store.selectedIds]);
};

// --- 列表拖拽排序 ---

const handleListDragStart = (_e: DragEvent, index: number) => {
  store.startListDrag(index);
};

const handleListDragEnter = (_e: DragEvent, index: number) => {
  if (store.draggingIndex === null || store.draggingIndex === index) return;
  store.moveToIndex(store.draggingIndex, index);
};

const handleListDragEnd = () => {
  store.endListDrag();
  emitRegionsUpdate();
};

const handleListDrop = (e: DragEvent) => {
  e.preventDefault();
  store.endListDrag();
  emitRegionsUpdate();
};

// --- 题号编辑 ---

const startEditingNumber = (q: ExtendedRegion) => {
  editingNumberId.value = q.id;
  tempNumberValue.value = q.metadata?.questionNumber || q.number || 1;
};

const cancelEditingNumber = () => {
  editingNumberId.value = null;
};

const confirmEditingNumber = (q: ExtendedRegion) => {
  if (tempNumberValue.value) {
    store.updateQuestionNumber(q.id, tempNumberValue.value);
    emitRegionsUpdate();
    emit('update:questionNumber', q, tempNumberValue.value);
  }
  editingNumberId.value = null;
};

// --- 题目类型更新 ---

const handleUpdateQuestionType = (regionId: string, val: string) => {
  const region = store.regions.find((r: ExtendedRegion) => r.id === regionId);
  if (region) {
    store.updateQuestionType(regionId, val);
    emitRegionsUpdate();
    emit('update:questionType', region, val);
  }
};

// --- 画布事件 ---

const handleCanvasMouseDown = (e: MouseEvent) => {
  if (startPan(e)) return;
};

const handleGlobalMouseMove = (e: MouseEvent) => {
  if (isPanning.value) {
    updatePan(e);
  }
  handleDragMove(e);
};

const handleGlobalMouseUp = () => {
  endPan();
  endDrag();
};

const handleSvgMouseDown = (e: MouseEvent) => {
  if (effectiveReadonly.value) return;
  if ((e.target as SVGElement).tagName === 'svg') {
    store.clearSelection();
    emit('select', []);
  }
};

// --- 扩展模式操作 ---

/**
 * 启动扩展模式
 */
const handleStartExtensionMode = (regionId: string) => {
  store.startExtensionMode(regionId);
  // 立即创建扩展区域
  nextTick(() => {
    const extensionRegion = store.createExtensionRegion();
    if (extensionRegion) {
      // 生成预览
      generatePreview();
    }
  });
};

/**
 * 确认扩展合并
 */
const handleConfirmExtensionMerge = async () => {
  if (store.extensionMode.step !== 2) return;

  const result = store.confirmExtensionMerge();
  if (!result) {
    ElMessage.error('合并失败');
    return;
  }

  const { originalBox, extensionBox } = result;

  // 使用 ImageKit 生成合并后的图片
  if (props.imageUrl) {
    try {
      const blob = await ImageKit.extractHorizontalMergedRegion(
        props.imageUrl,
        originalBox,
        extensionBox,
        10 // gap
      );
      // 创建预览 URL
      if (previewUrl.value) {
        URL.revokeObjectURL(previewUrl.value);
      }
      previewUrl.value = URL.createObjectURL(blob);
      previewBlob.value = blob;
    } catch (error) {
      console.error('生成合并图片失败:', error);
    }
  }

  emitRegionsUpdate();
  ElMessage.success('区域已合并');
};

/**
 * 取消扩展模式
 */
const handleCancelExtension = () => {
  store.cancelExtension();
  // 清理预览
  if (previewUrl.value) {
    URL.revokeObjectURL(previewUrl.value);
    previewUrl.value = null;
  }
  previewBlob.value = null;
  emitRegionsUpdate();
};

/**
 * 生成合并预览
 */
const generatePreview = async () => {
  if (!props.imageUrl || store.extensionMode.step !== 2) return;

  const originalRegion = store.regions.find(r => r.id === store.extensionMode.originalRegionId);
  const extensionRegion = store.regions.find(r => r.id === store.extensionMode.extensionRegionId);

  if (!originalRegion || !extensionRegion) return;

  isGeneratingPreview.value = true;
  try {
    const blob = await ImageKit.extractHorizontalMergedRegion(
      props.imageUrl,
      originalRegion.normalizedBox,
      extensionRegion.normalizedBox,
      10
    );
    if (previewUrl.value) {
      URL.revokeObjectURL(previewUrl.value);
    }
    previewUrl.value = URL.createObjectURL(blob);
    previewBlob.value = blob;
  } catch (error) {
    console.error('生成预览失败:', error);
  } finally {
    isGeneratingPreview.value = false;
  }
};

// 监听扩展区域拖拽结束，重新生成预览
watch(() => store.currentDragBox, (newVal) => {
  if (store.extensionMode.step === 2 && newVal.box && newVal.regionId === store.extensionMode.extensionRegionId) {
    // 防抖生成预览
    if (previewGenerateTimeout) clearTimeout(previewGenerateTimeout);
    previewGenerateTimeout = window.setTimeout(() => {
      generatePreview();
    }, 300);
  }
});

let previewGenerateTimeout: ReturnType<typeof setTimeout> | null = null;

// --- 键盘事件 ---

const handleKeyDown = (e: KeyboardEvent) => {
  if (effectiveReadonly.value) return;
  // ESC 取消扩展模式
  if (e.key === 'Escape' && store.extensionMode.isActive) {
    handleCancelExtension();
    return;
  }
  if ((e.key === 'Delete' || e.key === 'Backspace') && store.selectedIds.length > 0) {
    handleDeleteSelected();
  }
};

// ========== 生命周期 ==========

onMounted(() => {
  window.addEventListener('keydown', handleKeyDown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeyDown);
  cleanupDrag();
  store.$reset();
});
</script>

<style scoped>
.question-region-editor { width: 100%; display: flex; flex-direction: column; }
.image-panel { position: relative; }
.region-group { cursor: pointer; transition: opacity 0.2s; }
.region-group:hover { opacity: 0.9; }
.region-rect { transition: stroke 0.2s, fill 0.2s; }
.region-label { user-select: none; }
.questions-panel { display: flex; flex-direction: column; }
:deep(.compact-number-input) { width: 44px; }
:deep(.compact-number-input .el-input__inner) { padding: 0 4px; text-align: center; font-weight: bold; }
.line-clamp-1 { display: -webkit-box; -webkit-line-clamp: 1; line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden; }
@keyframes fadeIn { from { opacity: 0; transform: translateY(2px); } to { opacity: 1; transform: translateY(0); } }
.animate-fadeIn { animation: fadeIn 0.15s ease-out forwards; }
</style>
