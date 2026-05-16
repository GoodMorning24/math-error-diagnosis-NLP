/**
 * useRegionDrag composable - 重构版
 * 
 * 改进：
 * 1. 集成 Pinia store，统一状态管理
 * 2. 添加 mousemove 防抖处理，减少不必要的更新
 * 3. 更清晰的拖拽生命周期管理
 */

import { computed, type Ref } from 'vue';
import { useRegionEditorStore, type ExtendedRegion } from '../stores/regionEditorStore';
import type { HandleType, CoordinateBox } from '../shared/types/question-editor';
import { CoordinateUtils } from '../utils/coordinate-utils';

// 防抖间隔（毫秒）
const DRAG_THROTTLE_MS = 16; // ~60fps

export function useRegionDrag(
  svgRef: Ref<SVGElement | null>,
  minRegionSize: number,
  onDragEnd?: () => void
) {
  const store = useRegionEditorStore();

  // 上次更新时间（用于防抖）
  let lastUpdateTime = 0;
  let pendingUpdate: CoordinateBox | null = null;
  let rafId: number | null = null;

  // 从 store 获取状态
  const dragState = computed(() => store.dragState);
  const currentDragBox = computed(() => store.currentDragBox);

  /**
   * 开始拖拽
   */
  const startDrag = (event: MouseEvent, regionId: string, handleType: HandleType) => {
    const region = store.regions.find((r: ExtendedRegion) => r.id === regionId);
    if (!region) return;

    store.startRegionDrag(regionId, handleType, {
      x: event.clientX,
      y: event.clientY,
    });

    event.preventDefault();
    event.stopPropagation();
  };

  /**
   * 计算新的区域框
   */
  const calculateNewBox = (
    originalBox: CoordinateBox,
    handleType: string,
    dx: number,
    dy: number,
    isWidthLocked: boolean = false
  ): CoordinateBox => {
    let newBox = { ...originalBox };

    if (handleType === 'move') {
      // 对于宽度锁定的区域，移动时仍允许 X 移动，但宽度保持不变
      newBox.x = originalBox.x + dx;
      newBox.y = originalBox.y + dy;
    } else {
      // 宽度锁定时：
      // - 'w' 手柄：允许 X 移动但保持 W 不变
      // - 'e' 手柄：完全忽略（会改变宽度）
      // - 'n', 's' 手柄：正常工作

      if (isWidthLocked && handleType === 'e') {
        // 宽度锁定时，完全忽略 'e' 手柄
        return newBox;
      }

      if (handleType.indexOf('w') >= 0) {
        newBox.x = originalBox.x + dx;
        // 宽度锁定时保持原宽度
        newBox.w = isWidthLocked ? originalBox.w : originalBox.w - dx;
      }
      if (handleType.indexOf('e') >= 0) {
        newBox.w = originalBox.w + dx;
      }
      if (handleType.indexOf('n') >= 0) {
        newBox.y = originalBox.y + dy;
        newBox.h = originalBox.h - dy;
      }
      if (handleType.indexOf('s') >= 0) {
        newBox.h = originalBox.h + dy;
      }
    }

    return newBox;
  };

  /**
   * 应用防抖更新
   */
  const applyThrottledUpdate = (box: CoordinateBox) => {
    const clampedBox = CoordinateUtils.clampRegion(
      box,
      { w: 1, h: 1 },
      minRegionSize
    );
    console.log('[useRegionDrag] applyThrottledUpdate', { box, clampedBox });
    store.updateDragBox(clampedBox);
  };

  /**
   * 处理拖拽移动（带防抖）
   */
  const handleDragMove = (event: MouseEvent) => {
    if (!dragState.value.isDragging) return;

    const { regionId, handleType, startPos, originalRegion } = dragState.value;
    if (!regionId || !originalRegion || !handleType) return;

    const svgElement = svgRef.value;
    if (!svgElement) return;

    const svgRect = svgElement.getBoundingClientRect();
    if (svgRect.width <= 0 || svgRect.height <= 0) return;

    const deltaX = event.clientX - startPos.x;
    const deltaY = event.clientY - startPos.y;

    const dx = deltaX / svgRect.width;
    const dy = deltaY / svgRect.height;

    if (!isFinite(dx) || !isFinite(dy)) return;

    const isWidthLocked = originalRegion.isWidthLocked || false;
    const newBox = calculateNewBox(originalRegion.normalizedBox, handleType, dx, dy, isWidthLocked);

    // 防抖处理：使用 requestAnimationFrame
    const now = performance.now();

    if (now - lastUpdateTime >= DRAG_THROTTLE_MS) {
      // 直接更新
      lastUpdateTime = now;
      applyThrottledUpdate(newBox);
    } else {
      // 存储待更新的值，在下一个 RAF 中应用
      pendingUpdate = newBox;

      if (rafId === null) {
        rafId = requestAnimationFrame(() => {
          if (pendingUpdate) {
            applyThrottledUpdate(pendingUpdate);
            pendingUpdate = null;
          }
          rafId = null;
          lastUpdateTime = performance.now();
        });
      }
    }
  };

  /**
   * 结束拖拽
   */
  const endDrag = () => {
    console.log('[useRegionDrag] endDrag called', {
      isDragging: dragState.value.isDragging,
      pendingUpdate,
      rafId,
    });
    
    // 取消待处理的 RAF
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }

    // 如果有待更新的值，先应用
    if (pendingUpdate && dragState.value.isDragging) {
      console.log('[useRegionDrag] applying pending update before end');
      applyThrottledUpdate(pendingUpdate);
      pendingUpdate = null;
    }

    if (dragState.value.isDragging) {
      console.log('[useRegionDrag] calling store.endRegionDrag()');
      store.endRegionDrag();
      console.log('[useRegionDrag] calling onDragEnd callback');
      onDragEnd?.();
    }
  };

  /**
   * 清理资源
   */
  const cleanup = () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    pendingUpdate = null;
  };

  return {
    dragState,
    currentDragBox,
    startDrag,
    handleDragMove,
    endDrag,
    cleanup,
  };
}
