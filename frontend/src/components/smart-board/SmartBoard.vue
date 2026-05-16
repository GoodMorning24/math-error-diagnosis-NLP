<script setup lang="ts">
import { ref, reactive, computed, onMounted, onUnmounted, nextTick } from 'vue';
import type { IRegion, INormalizedRect } from '../../shared/types/image-schema';

type HandleType = 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w';

interface ExtensionMode {
  isActive: boolean;
  originalRegionId?: string | null;
  extensionRegionId?: string | null;
  step: 0 | 1 | 2;
}

interface Props {
  imageSrc: string;
  regions: IRegion[];
  mode?: 'readonly' | 'draw' | 'edit';
  activeId?: string | null;
  config?: {
    showLabels?: boolean;
    allowDrag?: boolean;
    allowResize?: boolean;
  };
  widthLock?: {
    enabled: boolean;
    x: number;
    w: number;
  };
  extensionMode?: ExtensionMode;
}

const props = withDefaults(defineProps<Props>(), {
  mode: 'readonly',
  activeId: null,
  config: () => ({
    showLabels: true,
    allowDrag: true,
    allowResize: true,
  }),
  widthLock: undefined,
  extensionMode: undefined,
});

const emit = defineEmits<{
  (e: 'update:regions', regions: IRegion[]): void;
  (e: 'select', id: string | null): void;
  (e: 'add', region: IRegion): void;
  (e: 'remove', id: string): void;
  (e: 'change', region: IRegion): void;
  (e: 'extension:start', regionId: string): void;
  (e: 'extension:confirm'): void;
}>();

// --- State ---
const workspaceRef = ref<HTMLElement | null>(null);
const imageRef = ref<HTMLImageElement | null>(null);

const state = reactive({
  zoom: 1.0,
  isPanning: false,
  isMouseDown: false,
  isDrawing: false,
  isDragging: false,
  naturalWidth: 0,
  naturalHeight: 0,
  panStart: { x: 0, y: 0, scrollLeft: 0, scrollTop: 0 },
  drawStart: { x: 0, y: 0 },
  dragStart: { x: 0, y: 0, initialX: 0, initialY: 0 },
  selectionBox: { x: 0, y: 0, w: 0, h: 0 } as INormalizedRect,
});

// Resize state
const resizeState = reactive({
  isResizing: false,
  regionId: '',
  handleType: '' as HandleType | '',
  startPos: { x: 0, y: 0 },
  originalRegion: null as IRegion | null,
});

// --- Computed ---
const containerStyle = computed(() => ({
  width: `${state.naturalWidth * state.zoom}px`,
  height: `${state.naturalHeight * state.zoom}px`,
}));

// Sort regions so selected one renders last (on top)
const sortedRegions = computed(() => {
  if (!props.activeId) return props.regions;

  const activeRegion = props.regions.find(r => r.id === props.activeId);
  const otherRegions = props.regions.filter(r => r.id !== props.activeId);

  return activeRegion ? [...otherRegions, activeRegion] : props.regions;
});

// --- Methods ---
const onImageLoad = () => {
  if (imageRef.value) {
    state.naturalWidth = imageRef.value.naturalWidth;
    state.naturalHeight = imageRef.value.naturalHeight;
    nextTick(fitToHeight);
  }
};

const fitToWidth = () => {
  if (workspaceRef.value && state.naturalWidth) {
    const wsWidth = workspaceRef.value.clientWidth - 40;
    state.zoom = wsWidth / state.naturalWidth;
  }
};

const fitToHeight = () => {
  if (workspaceRef.value && state.naturalHeight) {
    const wsHeight = workspaceRef.value.clientHeight - 40; // 40px margin
    state.zoom = wsHeight / state.naturalHeight;
  }
};

const resetZoom = () => state.zoom = 1.0;
const zoomIn = () => state.zoom = Math.min(state.zoom + 0.1, 3.0);
const zoomOut = () => state.zoom = Math.max(state.zoom - 0.1, 0.1);

// --- Coordinates Helper ---
const getPoint = (e: MouseEvent) => {
  if (!imageRef.value) return { x: 0, y: 0 };
  const rect = imageRef.value.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) / state.zoom,
    y: (e.clientY - rect.top) / state.zoom,
  };
};

// --- Event Handlers ---
const handleMouseDown = (e: MouseEvent) => {
  if (!props.imageSrc) return;
  state.isMouseDown = true;

  // Middle click or Space + Left click = Pan
  if (e.button === 1 || state.isPanning) {
    if (workspaceRef.value) {
      state.panStart = {
        x: e.pageX - workspaceRef.value.offsetLeft,
        y: e.pageY - workspaceRef.value.offsetTop,
        scrollLeft: workspaceRef.value.scrollLeft,
        scrollTop: workspaceRef.value.scrollTop,
      };
    }
    return;
  }

  const point = getPoint(e);
  // When width lock is enabled, prevent drawing new regions - switch to edit mode automatically
  if (props.mode === 'draw' && props.widthLock?.enabled) {
    // Only allow adjusting existing region
    emit('select', props.regions[0]?.id || null);
    return;
  }

  if (props.mode === 'draw') {
    state.isDrawing = true;
    state.drawStart = point;
    state.selectionBox = { x: point.x / state.naturalWidth, y: point.y / state.naturalHeight, w: 0, h: 0 };
  } else {
    emit('select', null);
  }
};

const handleMouseMove = (e: MouseEvent) => {
  if (!state.isMouseDown && !resizeState.isResizing) return;

  if (state.isPanning || e.buttons === 4) {
    if (workspaceRef.value) {
      const x = e.pageX - workspaceRef.value.offsetLeft;
      const y = e.pageY - workspaceRef.value.offsetTop;
      workspaceRef.value.scrollLeft = state.panStart.scrollLeft - (x - state.panStart.x);
      workspaceRef.value.scrollTop = state.panStart.scrollTop - (y - state.panStart.y);
    }
    return;
  }

  const point = getPoint(e);

  if (state.isDrawing) {
    const x = Math.min(state.drawStart.x, point.x);
    const y = Math.min(state.drawStart.y, point.y);
    const w = Math.abs(point.x - state.drawStart.x);
    const h = Math.abs(point.y - state.drawStart.y);
    state.selectionBox = {
      x: x / state.naturalWidth,
      y: y / state.naturalHeight,
      w: w / state.naturalWidth,
      h: h / state.naturalHeight,
    };
  }

  if (state.isDragging && props.activeId) {
    const region = props.regions.find(r => r.id === props.activeId);
    if (region) {
      const dx = (point.x - state.dragStart.x) / state.naturalWidth;
      const dy = (point.y - state.dragStart.y) / state.naturalHeight;
      // For width-locked regions, allow X movement but constrain by original width
      if (region.isWidthLocked) {
        region.x = Math.max(0, Math.min(state.dragStart.initialX + dx, 1 - region.w));
      } else {
        region.x = Math.max(0, Math.min(state.dragStart.initialX + dx, 1 - region.w));
      }
      region.y = Math.max(0, Math.min(state.dragStart.initialY + dy, 1 - region.h));
      emit('change', region);
    }
  }

  // Handle resize
  if (resizeState.isResizing && resizeState.originalRegion) {
    const dx = point.x - resizeState.startPos.x;
    const dy = point.y - resizeState.startPos.y;

    const region = props.regions.find(r => r.id === resizeState.regionId);
    if (!region) return;

    const original = resizeState.originalRegion;
    const dxNorm = dx / state.naturalWidth;
    const dyNorm = dy / state.naturalHeight;

    // 根据手柄类型调整区域
    const handleType = resizeState.handleType;

    // For width-locked regions:
    // - 'w' handle: allow X movement but keep W fixed
    // - 'e' handle: completely ignore (would change W)
    if (region.isWidthLocked && handleType === 'e') {
      return;
    }

    if (handleType.includes('w')) {
      region.x = Math.max(0, original.x + dxNorm);
      // For width-locked regions, keep original width
      if (region.isWidthLocked) {
        region.w = original.w;
      } else {
        region.w = Math.max(0.01, original.w - dxNorm);
      }
    }
    if (handleType.includes('e')) {
      region.w = Math.max(0.01, original.w + dxNorm);
    }
    if (handleType.includes('n')) {
      region.y = Math.max(0, original.y + dyNorm);
      region.h = Math.max(0.01, original.h - dyNorm);
    }
    if (handleType.includes('s')) {
      region.h = Math.max(0.01, original.h + dyNorm);
    }

    emit('change', region);
  }
};

const handleMouseUp = () => {
  if (state.isDrawing) {
    if (state.selectionBox.w > 0.005 && state.selectionBox.h > 0.005) {
      const newRegion: IRegion = {
        id: `reg_${Date.now()}`,
        type: 'question_stem',
        ...state.selectionBox,
      };
      // Apply width lock if enabled
      if (props.widthLock?.enabled) {
        newRegion.x = props.widthLock.x;
        newRegion.w = props.widthLock.w;
      }
      emit('add', newRegion);
    }
  }
  state.isMouseDown = false;
  state.isDrawing = false;
  state.isDragging = false;
  resizeState.isResizing = false;
  resizeState.originalRegion = null;
};

const handleRegionDown = (e: MouseEvent, region: IRegion) => {
  if (props.mode === 'readonly') return;
  e.stopPropagation();
  emit('select', region.id);

  if (props.config.allowDrag) {
    const point = getPoint(e);
    state.isDragging = true;
    state.isMouseDown = true;
    state.dragStart = {
      x: point.x,
      y: point.y,
      initialX: region.x,
      initialY: region.y,
    };
  }
};

// Get region handles for resize
const getRegionHandles = (region: IRegion) => {
  if (!props.config.allowResize || props.activeId !== region.id) return null;

  // When width is locked, allow X movement via W handle, but hide E handle
  const isWidthLocked = region.isWidthLocked;

  const x = region.x * state.naturalWidth;
  const y = region.y * state.naturalHeight;
  const w = region.w * state.naturalWidth;
  const h = region.h * state.naturalHeight;
  const handleSize = 10;
  const cornerSize = 8;

  return {
    // For width-locked regions, show only top/bottom center handles
    cornerHandles: isWidthLocked ? [] : [
      { type: 'nw' as HandleType, x, y, w: cornerSize, h: cornerSize },
      { type: 'ne' as HandleType, x: x + w - cornerSize, y, w: cornerSize, h: cornerSize },
      { type: 'sw' as HandleType, x, y: y + h - cornerSize, w: cornerSize, h: cornerSize },
      { type: 'se' as HandleType, x: x + w - cornerSize, y: y + h - cornerSize, w: cornerSize, h: cornerSize },
    ],
    edgeHandles: [
      { type: 'n' as HandleType, x: x + w / 2, y, w: handleSize, h: handleSize },
      { type: 's' as HandleType, x: x + w / 2, y: y + h - handleSize / 2, w: handleSize, h: handleSize },
      // For width-locked: show W handle (moves X, keeps W), hide E handle (would change W)
      ...(isWidthLocked ? [
        { type: 'w' as HandleType, x, y: y + h / 2, w: handleSize, h: handleSize },
      ] : [
        { type: 'e' as HandleType, x: x + w - handleSize / 2, y: y + h / 2, w: handleSize, h: handleSize },
        { type: 'w' as HandleType, x, y: y + h / 2, w: handleSize, h: handleSize },
      ]),
    ],
  };
};

// Start resize operation
const startResize = (e: MouseEvent, region: IRegion, handleType: HandleType) => {
  if (!props.config.allowResize) return;

  const point = getPoint(e);
  resizeState.isResizing = true;
  resizeState.regionId = region.id;
  resizeState.handleType = handleType;
  resizeState.startPos = point;
  resizeState.originalRegion = { ...region };

  emit('select', region.id);
  e.preventDefault();
  e.stopPropagation();
};

// --- Hotkeys ---
const handleKeyDown = (e: KeyboardEvent) => {
  if (e.code === 'Space') state.isPanning = true;
  if (e.key === 'Delete' || e.key === 'Backspace') {
    if (props.activeId && !['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)) {
      emit('remove', props.activeId);
    }
  }
};
const handleKeyUp = (e: KeyboardEvent) => {
  if (e.code === 'Space') state.isPanning = false;
};

onMounted(() => {
  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('keyup', handleKeyUp);
});
onUnmounted(() => {
  window.removeEventListener('keydown', handleKeyDown);
  window.removeEventListener('keyup', handleKeyUp);
});

// --- Extension Mode Handlers ---
const handleStartExtension = (regionId: string) => {
  emit('extension:start', regionId);
};

const handleConfirmExtension = () => {
  emit('extension:confirm');
};

// Expose for parent
defineExpose({ fitToWidth, fitToHeight, zoomIn, zoomOut, resetZoom });
</script>

<template>
  <div 
    ref="workspaceRef"
    class="relative w-full h-full overflow-auto bg-gray-100 scrollbar-thin select-none"
    :class="{ 'cursor-grab': state.isPanning, 'cursor-grabbing': state.isPanning && state.isMouseDown }"
    @mousedown="handleMouseDown"
    @mousemove="handleMouseMove"
    @mouseup="handleMouseUp"
    @mouseleave="handleMouseUp"
  >
    <div 
      v-if="imageSrc"
      class="relative shadow-lg bg-white origin-top-left"
      :style="containerStyle"
    >
      <img
        ref="imageRef"
        :src="imageSrc"
        class="w-full h-full block pointer-events-none"
        @load="onImageLoad"
      />

      <!-- Width Lock Indicator -->
      <div
        v-if="widthLock?.enabled"
        class="absolute pointer-events-none border-l-2 border-r-2 border-dashed border-blue-400 bg-blue-50/30"
        :style="{
          left: `${widthLock.x * state.naturalWidth}px`,
          top: '0',
          width: `${widthLock.w * state.naturalWidth}px`,
          height: '100%',
        }"
      >
        <span class="absolute top-2 left-1/2 -translate-x-1/2 text-xs text-blue-600 bg-white/90 px-2 py-1 rounded shadow whitespace-nowrap">
          宽度已锁定
        </span>
      </div>

      <!-- SVG Overlay -->
      <svg 
        class="absolute inset-0 w-full h-full"
        :viewBox="`0 0 ${state.naturalWidth} ${state.naturalHeight}`"
        :class="{ 'cursor-crosshair': mode === 'draw' }"
      >
        <!-- Existing Regions -->
        <g v-for="region in sortedRegions" :key="region.id">
          <rect
            :x="region.x * state.naturalWidth"
            :y="region.y * state.naturalHeight"
            :width="region.w * state.naturalWidth"
            :height="region.h * state.naturalHeight"
            class="transition-colors duration-200"
            :class="[
              // Extension region styles
              region.meta?.isExtension
                ? (activeId === region.id
                    ? 'region-extension-active'
                    : 'region-extension')
                : region.meta?.isExtendedBy
                ? (activeId === region.id
                    ? 'region-extension-source-active'
                    : 'region-extension-source')
                : // Normal region styles
                activeId === region.id
                ? (region.isWidthLocked
                    ? 'fill-orange-400/40 stroke-orange-500 stroke-[2px]'
                    : 'fill-primary/30 stroke-primary stroke-[2px]')
                : (region.isWidthLocked
                    ? 'fill-orange-400/20 stroke-orange-400/60 stroke-[1px] hover:fill-orange-400/30'
                    : 'fill-primary/10 stroke-primary/50 stroke-[1px] hover:fill-primary/20')
            ]"
            style="vector-effect: non-scaling-stroke;"
            @mousedown="handleRegionDown($event, region)"
          />

          <!-- Label -->
          <foreignObject
            v-if="config.showLabels && region.label"
            :x="region.x * state.naturalWidth"
            :y="region.y * state.naturalHeight"
            width="200"
            height="30"
            class="overflow-visible pointer-events-none"
            :style="{ transform: `translateY(-${24 / state.zoom}px)` }"
          >
            <div class="flex items-center origin-bottom-left" :style="{ transform: `scale(${1 / state.zoom})` }">
              <span class="text-white text-[12px] px-1.5 py-0.5 rounded shadow-sm font-bold whitespace-nowrap" :class="region.isWidthLocked ? 'bg-orange-500' : 'bg-primary'">
                {{ region.label }}
              </span>
            </div>
          </foreignObject>

          <!-- Resize Handles -->
          <g v-if="getRegionHandles(region) && activeId === region.id && config.allowResize">
            <!-- Corner Handles -->
            <rect
              v-for="handle in getRegionHandles(region)!.cornerHandles"
              :key="'corner-' + handle.type"
              :x="handle.x" :y="handle.y" :width="handle.w" :height="handle.h"
              fill="#fff" stroke="var(--el-color-primary)" stroke-width="1"
              style="cursor: nwse-resize;"
              :style="{ cursor: handle.type + '-resize' }"
              @mousedown.stop="startResize($event, region, handle.type)"
            />
            <!-- Edge Handles -->
            <rect
              v-for="handle in getRegionHandles(region)!.edgeHandles"
              :key="'edge-' + handle.type"
              :x="handle.x - handle.w/2" :y="handle.y - handle.h/2"
              :width="handle.w" :height="handle.h"
              fill="#fff" stroke="var(--el-color-primary)" stroke-width="1"
              :style="{ cursor: (handle.type === 'n' || handle.type === 's' ? 'ns' : 'ew') + '-resize' }"
              @mousedown.stop="startResize($event, region, handle.type)"
            />
          </g>

          <!-- Extension Button (Step 1: Show arrow button on original region) -->
          <g v-if="extensionMode?.step === 1 && props.activeId === region.id && !region.meta?.isExtension && !region.meta?.isExtendedBy">
            <foreignObject
              :x="(region.x + region.w) * state.naturalWidth + 4"
              :y="region.y * state.naturalHeight + region.h * state.naturalHeight / 2 - 16"
              width="32"
              height="32"
            >
              <div
                @click.stop="handleStartExtension(region.id)"
                class="extension-btn start-btn"
              >
                <svg viewBox="0 0 1024 1024" width="14" height="14" fill="#fff">
                  <path d="M761.6 489.6l-432-435.2c-9.6-9.6-25.6-9.6-35.2 0-9.6 9.6-9.6 25.6 0 35.2l416 416-416 416c-9.6 9.6-9.6 25.6 0 35.2 9.6 9.6 25.6 9.6 35.2 0l432-435.2C771.2 515.2 771.2 499.2 761.6 489.6z"/>
                </svg>
              </div>
            </foreignObject>
          </g>

          <!-- Confirm Button (Step 2: Show check button on extension region) -->
          <g v-if="extensionMode?.step === 2 && region.meta?.isExtension">
            <foreignObject
              :x="(region.x + region.w) * state.naturalWidth + 4"
              :y="region.y * state.naturalHeight + region.h * state.naturalHeight / 2 - 16"
              width="32"
              height="32"
            >
              <div
                @click.stop="handleConfirmExtension"
                class="extension-btn confirm-btn"
              >
                <svg viewBox="0 0 1024 1024" width="14" height="14" fill="#fff">
                  <path d="M406.025 698.732l-323.336-336.136c-6.48-6.736-6.192-17.472 0.592-23.92 6.8-6.432 17.504-6.192 23.968 0.544l311.912 324.384 477.952-517.84c6.256-6.752 16.944-7.184 23.68-0.928 6.752 6.256 7.2 16.944 0.944 23.68l-515.712 530.224z"/>
                </svg>
              </div>
            </foreignObject>
          </g>
        </g>

        <!-- Current Drawing Rect -->
        <rect
          v-if="state.isDrawing"
          :x="state.selectionBox.x * state.naturalWidth"
          :y="state.selectionBox.y * state.naturalHeight"
          :width="state.selectionBox.w * state.naturalWidth"
          :height="state.selectionBox.h * state.naturalHeight"
          fill="rgba(var(--el-color-primary-rgb), 0.2)"
          stroke="var(--el-color-primary)"
          stroke-width="1"
          stroke-dasharray="4,4"
        />
      </svg>
    </div>

    <!-- Empty State -->
    <div v-else class="flex items-center justify-center h-full text-gray-400">
      <slot name="empty">
        <div class="text-center">
          <p>暂无图片</p>
        </div>
      </slot>
    </div>
  </div>
</template>

<style scoped>
.fill-primary\/10 { fill: rgba(var(--el-color-primary-rgb), 0.1); }
.fill-primary\/20 { fill: rgba(var(--el-color-primary-rgb), 0.2); }
.fill-primary\/30 { fill: rgba(var(--el-color-primary-rgb), 0.3); }
.stroke-primary { stroke: var(--el-color-primary); }
.stroke-primary\/50 { stroke: rgba(var(--el-color-primary-rgb), 0.5); }
.bg-primary { background-color: var(--el-color-primary); }

/* Orange styles for width-locked regions */
.fill-orange-400\/20 { fill: rgba(251, 146, 60, 0.2); }
.fill-orange-400\/30 { fill: rgba(251, 146, 60, 0.3); }
.fill-orange-400\/40 { fill: rgba(251, 146, 60, 0.4); }
.stroke-orange-400 { stroke: rgb(251, 146, 60); }
.stroke-orange-400\/60 { stroke: rgba(251, 146, 60, 0.6); }
.stroke-orange-500 { stroke: rgb(249, 115, 22); }
.bg-orange-500 { background-color: rgb(249, 115, 22); }

/* Extension button styles */
.extension-btn {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  box-shadow: 0 2px 8px rgba(0,0,0,0.2);
  transition: all 0.2s;
}

.extension-btn:hover {
  transform: scale(1.1);
}

.start-btn {
  background: #f97316;
}

.start-btn:hover {
  background: #ea580c;
}

.confirm-btn {
  background: #22c55e;
}

.confirm-btn:hover {
  background: #16a34a;
}

/* Extension region styles */
.region-extension {
  fill: rgba(249, 115, 22, 0.2);
  stroke: #f97316;
  stroke-width: 1px;
  stroke-dasharray: 6, 4;
}

.region-extension-active {
  fill: rgba(249, 115, 22, 0.35);
  stroke: #f97316;
  stroke-width: 2px;
  stroke-dasharray: 6, 4;
}

.region-extension-source {
  fill: rgba(249, 115, 22, 0.12);
  stroke: #fb923c;
  stroke-width: 1px;
}

.region-extension-source-active {
  fill: rgba(249, 115, 22, 0.25);
  stroke: #fb923c;
  stroke-width: 2px;
}
</style>
