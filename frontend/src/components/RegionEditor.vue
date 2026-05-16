<template>
  <div class="region-editor">
    <!-- 工具栏 -->
    <div v-if="!readonly" class="toolbar mb-4 p-3 bg-white rounded-lg shadow flex items-center justify-between">
      <div class="flex items-center gap-2">
        <el-button size="small" @click="addRegion" type="primary">
          <el-icon class="mr-1"><Plus /></el-icon>
          添加区域
        </el-button>
        <el-button size="small" @click="deleteSelected" :disabled="selectedIds.length === 0" type="danger">
          <el-icon class="mr-1"><Delete /></el-icon>
          删除选中 ({{ selectedIds.length }})
        </el-button>
      </div>
      <div class="text-sm text-gray-500">
        提示：拖拽调整区域，Delete 删除，Ctrl+A 全选
      </div>
    </div>

    <!-- 图片未加载时显示提示 -->
    <div v-if="!imageUrl" class="p-8 bg-yellow-50 rounded-lg border border-yellow-200 text-center">
      <p class="text-yellow-800">请先上传图片并进行 OCR 识别</p>
    </div>

    <!-- 图片编辑区域 -->
    <div v-else class="editor-container relative bg-gray-100 rounded-lg overflow-hidden flex items-center justify-center" :style="{ height: editorHeight }">
      <img
        ref="imageRef"
        :src="imageUrl"
        class="max-w-full max-h-full object-contain"
        @load="onImageLoad"
        @error="onImageError"
        draggable="false"
      />

      <!-- 加载状态 -->
      <div v-show="!imageLoaded" class="absolute inset-0 flex items-center justify-center bg-gray-100">
        <div class="text-center">
          <el-icon class="text-4xl text-gray-400 mb-2 animate-spin"><Loading /></el-icon>
          <p class="text-gray-500">正在加载图片...</p>
        </div>
      </div>

      <!-- SVG 覆盖层 -->
      <svg
        ref="svgRef"
        v-show="imageLoaded"
        class="absolute top-0 left-0 w-full h-full"
        :viewBox="svgViewBox"
        preserveAspectRatio="xMidYMid meet"
        @mousedown="handleSvgMouseDown"
        @mousemove="handleSvgMouseMove"
        @mouseup="handleSvgMouseUp"
        @mouseleave="handleSvgMouseUp"
      >
        <!-- 所有区域 -->
        <g
          v-for="region in pixelRegions"
          :key="region.id"
          :class="[
            'region-group',
            { 'selected': selectedIds.includes(region.id) },
            { 'locked': region.isLocked }
          ]"
          @click.stop="selectRegion(region.id, $event.ctrlKey)"
        >
          <!-- 区域填充和边框 -->
          <rect
            :x="region.pixelBox.x"
            :y="region.pixelBox.y"
            :width="region.pixelBox.w"
            :height="region.pixelBox.h"
            :fill="selectedIds.includes(region.id) ? 'rgba(59, 130, 246, 0.2)' : 'rgba(59, 130, 246, 0.1)'"
            :stroke="selectedIds.includes(region.id) ? '#2563eb' : '#3b82f6'"
            :stroke-width="selectedIds.includes(region.id) ? '3' : '2'"
            :class="['region-rect']"
            @click.stop="selectRegion(region.id, $event.ctrlKey)"
          />

          <!-- 题号标签 -->
          <text
            v-show="showLabels && (region.label || region.metadata?.questionNumber)"
            :x="region.pixelBox.x + region.pixelBox.w / 2"
            :y="Math.max(20, region.pixelBox.y - 10)"
            text-anchor="middle"
            font-size="16"
            font-weight="bold"
            fill="#1e40af"
            class="region-label pointer-events-none"
          >
            {{ region.label || `第${region.metadata?.questionNumber}题` }}
          </text>

          <!-- 拖拽手柄（仅选中时显示） -->
          <g v-show="selectedIds.includes(region.id) && !readonly && !region.isLocked">
            <!-- 移动手柄 (顶部标题栏) -->
            <rect
              :x="getRegionHandles(region).moveHandle.x"
              :y="getRegionHandles(region).moveHandle.y"
              :width="getRegionHandles(region).moveHandle.w"
              :height="getRegionHandles(region).moveHandle.h"
              fill="rgba(59, 130, 246, 0.5)"
              class="move-handle"
              style="cursor: move"
              @mousedown.stop="startDrag($event, region.id, 'move')"
            />
            <text
              :x="getRegionHandles(region).moveHandle.x + getRegionHandles(region).moveHandle.w / 2"
              :y="getRegionHandles(region).moveHandle.y + getRegionHandles(region).moveHandle.h / 2 + 4"
              text-anchor="middle"
              font-size="10"
              fill="white"
              pointer-events="none"
              style="user-select: none"
            >
              拖动
            </text>

            <!-- 四角手柄 - 使用矩形 -->
            <rect
              v-for="handle in getRegionHandles(region).cornerHandles"
              :key="'corner-' + handle.type"
              :x="handle.x"
              :y="handle.y"
              :width="handle.w"
              :height="handle.h"
              fill="#ffffff"
              stroke="#3b82f6"
              stroke-width="3"
              :class="['resize-handle', 'handle-' + handle.type]"
              :data-handle="handle.type"
              :data-region="region.id"
              @mousedown.stop="startDrag($event, region.id, handle.type)"
            />
            <!-- 边框手柄 -->
            <rect
              v-for="handle in getRegionHandles(region).edgeHandles"
              :key="'edge-' + handle.type"
              :x="handle.x - handle.w / 2"
              :y="handle.y - handle.h / 2"
              :width="handle.w"
              :height="handle.h"
              fill="#ffffff"
              stroke="#3b82f6"
              stroke-width="3"
              :class="['resize-handle', 'handle-' + handle.type]"
              :data-handle="handle.type"
              :data-region="region.id"
              @mousedown.stop="startDrag($event, region.id, handle.type)"
            />
          </g>
        </g>
      </svg>
    </div>

    <!-- 选中的区域信息 -->
    <div v-if="selectedRegions.length > 0" class="mt-4 p-3 bg-white rounded-lg shadow">
      <h4 class="font-medium mb-2">已选区域 ({{ selectedRegions.length }})</h4>
      <div class="grid grid-cols-2 gap-2 text-sm">
        <div v-for="region in selectedRegions" :key="region.id" class="flex items-center justify-between p-2 bg-gray-50 rounded">
          <span>{{ region.label || region.id }}</span>
          <span class="text-gray-500">
            ({{ (region.normalizedBox.w * 100).toFixed(1) }}% x {{ (region.normalizedBox.h * 100).toFixed(1) }}%)
          </span>
        </div>
      </div>
    </div>

    <!-- 选中单个区域时的编辑面板 - 使用 template 标签避免缓存问题 -->
    <template v-if="selectedRegions.length === 1">
      <div v-if="selectedRegions[0]" class="mt-4 p-4 bg-white rounded-lg shadow border border-blue-200">
        <h4 class="font-medium mb-3 text-blue-800">编辑题目信息</h4>
        <div class="flex items-center gap-4">
          <div class="flex items-center gap-2">
            <label class="text-sm text-gray-600">题号:</label>
            <el-input-number
              :model-value="selectedRegions[0].metadata?.questionNumber"
              :min="1"
              :controls="false"
              size="small"
              class="w-24"
              @update:model-value="updateQuestionNumber"
            />
          </div>
          <div class="flex items-center gap-2">
            <label class="text-sm text-gray-600">类型:</label>
            <el-select
              :model-value="getCurrentQuestionType"
              size="small"
              class="min-w-[120px]"
              @update:model-value="updateQuestionType"
            >
              <el-option label="单选题" value="choice" />
              <el-option label="多选题" value="multiple_choice" />
              <el-option label="填空题" value="fill" />
              <el-option label="解答题" value="essay" />
            </el-select>
          </div>
          <div class="flex-1 text-xs text-gray-500">
            <p>修改后将自动更新题目列表</p>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { Plus, Delete, Loading } from '@element-plus/icons-vue';
import { ElMessage } from 'element-plus';
import type { EditableRegion, RegionEditorProps, RegionEditorEmits, DragState, HandleType } from '../shared/types/question-editor';
import { CoordinateUtils } from '../utils/coordinate-utils';

// Props
const props = withDefaults(defineProps<RegionEditorProps>(), {
  readonly: false,
  showLabels: true,
  selectedIds: () => [],
  minRegionSize: 0.02,
});

// Emits
const emit = defineEmits<RegionEditorEmits>();

// Refs
const imageRef = ref<HTMLImageElement>();
const svgRef = ref<SVGElement | null>(null);

// State
const imageLoaded = ref(false);
const imageDimensions = ref({ width: 0, height: 0 });
const svgViewBox = ref('0 0 1 1');
const selectedIdsLocal = ref<string[]>([...props.selectedIds]);
const dragState = ref<DragState>({
  isDragging: false,
  handleType: null,
  regionId: null,
  startPos: { x: 0, y: 0 },
  originalRegion: null,
});
// Local drag box to avoid flickering during drag (not reactive to props)
const currentDragBox = ref<{ regionId: string | null; box: { x: number; y: number; w: number; h: number } | null }>({
  regionId: null,
  box: null,
});
const editorHeight = ref('500px');

// Computed
const selectedRegions = computed(() =>
  props.regions.filter(r => selectedIdsLocal.value.includes(r.id))
);

// 将归一化坐标转换为像素坐标
const pixelRegions = computed(() => {
  if (!imageLoaded.value) return [];
  const { width, height } = imageDimensions.value;

  // Safety check: ensure dimensions are valid
  if (width <= 0 || height <= 0) return [];

  return props.regions.map(region => {
    // Use currentDragBox ONLY if this exact region is being dragged
    // This prevents other regions from using the drag box
    let boxToUse = region.normalizedBox;

    if (currentDragBox.value.regionId === region.id && currentDragBox.value.box) {
      const dragBox = currentDragBox.value.box;
      // Validate the drag box has valid values before using it
      if (isFinite(dragBox.x) && isFinite(dragBox.y) &&
          isFinite(dragBox.w) && isFinite(dragBox.h)) {
        boxToUse = dragBox;
      }
    }

    // Calculate pixel box with validation
    const pixelBox = {
      x: boxToUse.x * width,
      y: boxToUse.y * height,
      w: boxToUse.w * width,
      h: boxToUse.h * height,
    };

    // Final validation of pixel values
    if (!isFinite(pixelBox.x) || !isFinite(pixelBox.y) ||
        !isFinite(pixelBox.w) || !isFinite(pixelBox.h)) {
      // Fallback to original region if pixel calculations are invalid
      return {
        ...region,
        pixelBox: {
          x: region.normalizedBox.x * width,
          y: region.normalizedBox.y * height,
          w: region.normalizedBox.w * width,
          h: region.normalizedBox.h * height,
        },
      };
    }

    return {
      ...region,
      pixelBox,
    };
  });
});

// Methods
const getRegionHandles = (region: { pixelBox: { x: number; y: number; w: number; h: number } }) => {
  const { x, y, w, h } = region.pixelBox;
  const handleSize = 14;

  // 四角手柄
  const cornerSize = 12;
  const cornerHandles = [
    { type: 'nw' as HandleType, x, y, w: cornerSize, h: cornerSize },
    { type: 'ne' as HandleType, x: x + w - cornerSize, y, w: cornerSize, h: cornerSize },
    { type: 'sw' as HandleType, x, y: y + h - cornerSize, w: cornerSize, h: cornerSize },
    { type: 'se' as HandleType, x: x + w - cornerSize, y: y + h - cornerSize, w: cornerSize, h: cornerSize },
  ];

  // 边框手柄
  const edgeHandles = [
    { type: 'n' as HandleType, x: x + w / 2, y, w: handleSize, h: handleSize },
    { type: 's' as HandleType, x: x + w / 2, y: y + h - handleSize / 2, w: handleSize, h: handleSize },
    { type: 'e' as HandleType, x: x + w - handleSize / 2, y: y + h / 2, w: handleSize, h: handleSize },
    { type: 'w' as HandleType, x, y: y + h / 2, w: handleSize, h: handleSize },
  ];

  // Move handle (Header bar)
  const moveHandleHeight = Math.min(24, h);
  const moveHandle = {
    x,
    y,
    w,
    h: moveHandleHeight
  };

  return { cornerHandles, edgeHandles, moveHandle };
};

// 根据题号获取默认题型
const getDefaultQuestionType = (questionNumber: number): string => {
  if (questionNumber >= 1 && questionNumber <= 8) return 'choice';         // 单选
  if (questionNumber >= 9 && questionNumber <= 11) return 'multiple_choice';  // 多选
  if (questionNumber >= 12 && questionNumber <= 15) return 'fill';        // 填空
  if (questionNumber >= 16 && questionNumber <= 19) return 'essay';       // 解答
  return 'choice'; // 默认单选
};

// 获取当前区域的显示题型（如果没有则根据题号返回默认值）
const getCurrentQuestionType = computed(() => {
  const region = selectedRegions.value[0];
  if (!region) return 'choice';

  // 如果已有设置的类型，使用已设置的
  if (region.metadata?.originalType) {
    return region.metadata.originalType;
  }

  // 否则根据题号返回默认类型
  const questionNumber = region.metadata?.questionNumber || 1;
  return getDefaultQuestionType(questionNumber);
});

// 更新题号
const updateQuestionNumber = (value: number) => {
  const region = selectedRegions.value[0];
  if (!region) return;

  if (!region.metadata) region.metadata = {};
  region.metadata.questionNumber = value;
  region.label = `第${value}题`;

  // 如果题型未设置，自动设置默认题型
  if (!region.metadata.originalType) {
    region.metadata.originalType = getDefaultQuestionType(value);
  }

  emit('update:region', region);
};

// 更新题目类型
const updateQuestionType = (value: string) => {
  const region = selectedRegions.value[0];
  if (!region) return;

  if (!region.metadata) region.metadata = {};
  region.metadata.originalType = value;

  emit('update:region', region);
};

// Events
const onImageLoad = () => {
  if (imageRef.value) {
    imageDimensions.value = {
      width: imageRef.value.naturalWidth || imageRef.value.width,
      height: imageRef.value.naturalHeight || imageRef.value.height,
    };
    svgViewBox.value = `0 0 ${imageDimensions.value.width} ${imageDimensions.value.height}`;
    imageLoaded.value = true;

    const containerHeight = Math.min(600, window.innerHeight * 0.6);
    editorHeight.value = `${containerHeight}px`;
  }
};

const onImageError = () => {
  ElMessage.error('图片加载失败，请检查图片路径');
  imageLoaded.value = false;
};

const selectRegion = (id: string, addToSelection: boolean = false) => {
  if (addToSelection) {
    const index = selectedIdsLocal.value.indexOf(id);
    if (index >= 0) {
      selectedIdsLocal.value.splice(index, 1);
    } else {
      selectedIdsLocal.value.push(id);
    }
  } else {
    selectedIdsLocal.value = [id];
  }
  emit('select', selectedIdsLocal.value);
};

const addRegion = () => {
  const newRegion: EditableRegion = {
    id: `region_${Date.now()}`,
    normalizedBox: {
      x: 0.1,
      y: 0.1,
      w: 0.3,
      h: 0.15,
    },
    isLocked: false,
  };
  emit('add', newRegion);
  selectedIdsLocal.value = [newRegion.id];
};

const deleteSelected = () => {
  for (const id of selectedIdsLocal.value) {
    emit('delete', id);
  }
  selectedIdsLocal.value = [];
};

const startDrag = (event: MouseEvent, regionId: string, handleType: HandleType) => {
  if (props.readonly) return;

  const region = props.regions.find(r => r.id === regionId);
  if (!region) return;

  dragState.value = {
    isDragging: true,
    handleType,
    regionId,
    startPos: { x: event.clientX, y: event.clientY },
    originalRegion: JSON.parse(JSON.stringify(region)),
  };

  event.preventDefault();
};

const handleRegionMouseDown = (event: MouseEvent, regionId: string) => {
  if (props.readonly) return;

  const region = props.regions.find(r => r.id === regionId);
  if (!region || region.isLocked) return;

  dragState.value = {
    isDragging: true,
    handleType: 'move',
    regionId,
    startPos: { x: event.clientX, y: event.clientY },
    originalRegion: JSON.parse(JSON.stringify(region)),
  };

  event.preventDefault();
};

const handleSvgMouseDown = (event: MouseEvent) => {
  if ((event.target as SVGElement).tagName === 'svg') {
    selectedIdsLocal.value = [];
  }
};

const handleSvgMouseMove = (event: MouseEvent) => {
  if (!dragState.value.isDragging || !imageRef.value) return;

  const { regionId, handleType, startPos, originalRegion } = dragState.value;
  if (!regionId || !originalRegion) return;

  // Safety check: ensure image dimensions are valid
  if (imageDimensions.value.width <= 0 || imageDimensions.value.height <= 0) return;

  const deltaX = event.clientX - startPos.x;
  const deltaY = event.clientY - startPos.y;

  const svgElement = svgRef.value;
  if (!svgElement) return;

  const svgRect = svgElement.getBoundingClientRect();
  if (svgRect.width <= 0 || svgRect.height <= 0) return;

  // Simple normalized delta calculation:
  // deltaNormalized = deltaPixel / containerPixelSize
  const dx = deltaX / svgRect.width;
  const dy = deltaY / svgRect.height;

  // Safety check: ensure dx and dy are valid numbers
  if (!isFinite(dx) || !isFinite(dy)) return;

  let newBox = { ...originalRegion.normalizedBox };

  if (handleType === 'move') {
    newBox.x = originalRegion.normalizedBox.x + dx;
    newBox.y = originalRegion.normalizedBox.y + dy;
  } else {
    switch (handleType) {
      case 'nw':
        newBox.x = originalRegion.normalizedBox.x + dx;
        newBox.y = originalRegion.normalizedBox.y + dy;
        newBox.w = originalRegion.normalizedBox.w - dx;
        newBox.h = originalRegion.normalizedBox.h - dy;
        break;
      case 'ne':
        newBox.y = originalRegion.normalizedBox.y + dy;
        newBox.w = originalRegion.normalizedBox.w + dx;
        newBox.h = originalRegion.normalizedBox.h - dy;
        break;
      case 'sw':
        newBox.x = originalRegion.normalizedBox.x + dx;
        newBox.w = originalRegion.normalizedBox.w - dx;
        newBox.h = originalRegion.normalizedBox.h + dy;
        break;
      case 'se':
        newBox.w = originalRegion.normalizedBox.w + dx;
        newBox.h = originalRegion.normalizedBox.h + dy;
        break;
      case 'n':
        newBox.y = originalRegion.normalizedBox.y + dy;
        newBox.h = originalRegion.normalizedBox.h - dy;
        break;
      case 's':
        newBox.h = originalRegion.normalizedBox.h + dy;
        break;
      case 'e':
        newBox.w = originalRegion.normalizedBox.w + dx;
        break;
      case 'w':
        newBox.x = originalRegion.normalizedBox.x + dx;
        newBox.w = originalRegion.normalizedBox.w - dx;
        break;
    }
  }

  // Validate all box values are finite numbers
  if (!isFinite(newBox.x) || !isFinite(newBox.y) || !isFinite(newBox.w) || !isFinite(newBox.h)) {
    return;
  }

  // No clamping during drag (removed auto-snap behavior)

  // Update local drag box instead of emitting (avoids flickering)
  currentDragBox.value = {
    regionId,
    box: newBox,
  };
};

const handleSvgMouseUp = () => {
  if (dragState.value.isDragging) {
    const { regionId, originalRegion } = dragState.value;

    // Emit the final update if we have a current drag box
    if (regionId && currentDragBox.value.regionId === regionId && currentDragBox.value.box) {
      // Apply clamping on save (mouse up) to ensure valid bounds
      const clampedBox = CoordinateUtils.clampRegion(
        currentDragBox.value.box,
        { w: 1, h: 1 },
        props.minRegionSize
      );

      const updatedRegion: EditableRegion = {
        ...originalRegion!,
        normalizedBox: clampedBox,
      };
      emit('update:region', updatedRegion);
    }

    // Reset drag state
    dragState.value.isDragging = false;
    currentDragBox.value = { regionId: null, box: null };
  }
};

// 键盘快捷键
const handleKeyDown = (event: KeyboardEvent) => {
  if (props.readonly) return;

  if ((event.key === 'Delete' || event.key === 'Backspace') && selectedIdsLocal.value.length > 0) {
    deleteSelected();
    event.preventDefault();
    return;
  }

  if (event.key === 'a' && event.ctrlKey) {
    selectedIdsLocal.value = props.regions.map(r => r.id);
    emit('select', selectedIdsLocal.value);
    event.preventDefault();
    return;
  }

  if (selectedIdsLocal.value.length === 1) {
    const delta = event.shiftKey ? 0.01 : 0.002;
    const region = props.regions.find(r => r.id === selectedIdsLocal.value[0]);
    if (!region) return;

    let newBox = { ...region.normalizedBox };

    switch (event.key) {
      case 'ArrowUp':
        newBox.y -= delta;
        break;
      case 'ArrowDown':
        newBox.y += delta;
        break;
      case 'ArrowLeft':
        newBox.x -= delta;
        break;
      case 'ArrowRight':
        newBox.x += delta;
        break;
      default:
        return;
    }

    newBox = CoordinateUtils.clampRegion(newBox, { w: 1, h: 1 }, props.minRegionSize);

    const updatedRegion: EditableRegion = {
      ...region,
      normalizedBox: newBox,
    };

    emit('update:region', updatedRegion);
    event.preventDefault();
  }
};

// Watch
watch(() => props.selectedIds, (newVal) => {
  selectedIdsLocal.value = [...newVal];
});

watch(() => props.regions, () => {
  // pixelRegions computed will update automatically
}, { deep: true, immediate: true });

// Lifecycle
onMounted(() => {
  window.addEventListener('keydown', handleKeyDown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeyDown);
});
</script>

<style scoped>
.region-editor {
  width: 100%;
}

.region-group {
  cursor: pointer;
  transition: opacity 0.2s;
}

.region-group:hover {
  opacity: 0.8;
}

.region-group.selected {
  opacity: 1;
}

.region-group.locked {
  opacity: 0.5;
  cursor: not-allowed;
}

.region-rect {
  transition: all 0.2s;
}

.region-rect.cursor-move {
  cursor: move;
}

.resize-handle {
  cursor: pointer;
  transition: all 0.2s;
}

/* Removed :hover scale to prevent jitter */

.handle-nw { cursor: nw-resize; }
.handle-ne { cursor: ne-resize; }
.handle-sw { cursor: sw-resize; }
.handle-se { cursor: se-resize; }
.handle-n { cursor: n-resize; }
.handle-s { cursor: s-resize; }
.handle-e { cursor: e-resize; }
.handle-w { cursor: w-resize; }
</style>
