/**
 * Pinia Store - 区域编辑器状态管理
 * 
 * 解决的问题：
 * 1. 父子组件状态同步的竞争条件
 * 2. 拖拽遮罩和排序时的状态覆盖问题
 * 3. 统一管理编辑状态，避免 watch deep 导致的不必要更新
 */

import { defineStore } from 'pinia';
import type { CoordinateBox } from '../shared/types/question-editor';

/**
 * 子区域信息（用于合并区域）
 */
export interface SubRegion {
  id: string;
  normalizedBox: CoordinateBox;
}

/**
 * 扩展的区域类型
 */
export interface ExtendedRegion {
  id: string;
  normalizedBox: CoordinateBox;
  label?: string;
  isLocked: boolean;
  number?: number;
  imageUrl?: string;
  content?: string;
  confirmed?: boolean;
  isEdited?: boolean;
  isWidthLocked?: boolean;  // 扩展区域宽度锁定
  metadata?: {
    questionNumber?: number;
    originalType?: string;
    isMerged?: boolean;
    subRegions?: SubRegion[];
    isExtension?: boolean;       // 标识为扩展区域
    extensionOf?: string;        // 所属原区域ID
    isExtendedBy?: string;       // 关联的扩展区域ID
    mergedFromExtension?: {      // 合并信息
      originalRegionId: string;
      extensionRegionId: string;
      mergeTimestamp: number;
    };
  };
}

/**
 * 拖拽状态
 */
export interface DragState {
  isDragging: boolean;
  handleType: string | null;
  regionId: string | null;
  startPos: { x: number; y: number };
  originalRegion: ExtendedRegion | null;
}

/**
 * 扩展模式状态
 */
export interface ExtensionModeState {
  isActive: boolean;
  originalRegionId: string | null;
  extensionRegionId: string | null;
  step: 0 | 1 | 2;  // 0=空闲, 1=扩展创建, 2=准备合并
}

/**
 * Store 状态接口
 */
interface RegionEditorState {
  // 核心状态
  regions: ExtendedRegion[];
  selectedIds: string[];
  editMode: boolean;
  isSidebarOpen: boolean;

  // 锁定状态
  isSorting: boolean;
  isDraggingRegion: boolean;
  isInternalUpdating: boolean;

  // 拖拽相关
  dragState: DragState;
  currentDragBox: { regionId: string | null; box: CoordinateBox | null };
  draggingIndex: number | null;

  // 最近更新的区域ID（用于防止被外部数据覆盖）
  recentlyUpdatedRegionIds: string[];

  // 扩展模式状态
  extensionMode: ExtensionModeState;
}

/**
 * 辅助函数：查找区域索引
 */
function findRegionIndex(regions: ExtendedRegion[], id: string): number {
  for (let i = 0; i < regions.length; i++) {
    if (regions[i].id === id) return i;
  }
  return -1;
}

/**
 * 辅助函数：查找区域
 */
function findRegion(regions: ExtendedRegion[], id: string): ExtendedRegion | undefined {
  for (let i = 0; i < regions.length; i++) {
    if (regions[i].id === id) return regions[i];
  }
  return undefined;
}

/**
 * 获取默认题目类型
 */
function getDefaultQuestionType(num: number): string {
  if (num <= 8) return 'choice';
  if (num <= 11) return 'multiple_choice';
  if (num <= 15) return 'fill';
  return 'essay';
}

export const useRegionEditorStore = defineStore('regionEditor', {
  state: (): RegionEditorState => ({
    // 核心状态
    regions: [],
    selectedIds: [],
    editMode: false,
    isSidebarOpen: true,

    // 锁定状态
    isSorting: false,
    isDraggingRegion: false,
    isInternalUpdating: false,

    // 拖拽相关
    dragState: {
      isDragging: false,
      handleType: null,
      regionId: null,
      startPos: { x: 0, y: 0 },
      originalRegion: null,
    },
    currentDragBox: { regionId: null, box: null },
    draggingIndex: null,

    // 最近更新的区域ID
    recentlyUpdatedRegionIds: [],

    // 扩展模式状态
    extensionMode: {
      isActive: false,
      originalRegionId: null,
      extensionRegionId: null,
      step: 0,
    },
  }),

  getters: {
    /**
     * 是否处于锁定状态
     */
    isLocked(): boolean {
      return this.isSorting || this.isDraggingRegion || this.isInternalUpdating;
    },

    /**
     * 按题号排序的区域列表
     */
    sortedRegions(): ExtendedRegion[] {
      return [...this.regions].sort((a, b) => {
        const numA = a.metadata?.questionNumber || a.number || 0;
        const numB = b.metadata?.questionNumber || b.number || 0;
        return numA - numB;
      });
    },
  },

  actions: {
    /**
     * 初始化/同步外部区域数据
     * 核心原则：保护最近被用户修改过的 normalizedBox，不被外部旧数据覆盖
     */
    syncFromExternal(externalRegions: ExtendedRegion[], force = false) {
      console.log('[Store] syncFromExternal called', {
        force,
        isLocked: this.isLocked,
        recentlyUpdatedRegionIds: [...this.recentlyUpdatedRegionIds],
        externalRegionsCount: externalRegions.length,
        currentRegionsCount: this.regions.length,
      });
      
      // 锁定状态下完全跳过
      if (!force && this.isLocked) {
        console.log('[Store] syncFromExternal SKIPPED - store is locked');
        return;
      }

      const newIds = externalRegions.map((r: ExtendedRegion) => r.id).sort().join(',');
      const currentIds = this.regions.map((r: ExtendedRegion) => r.id).sort().join(',');
      
      // 保存所有需要保护的 box
      const protectedBoxes: { [id: string]: CoordinateBox } = {};
      this.recentlyUpdatedRegionIds.forEach((id: string) => {
        const region = findRegion(this.regions, id);
        if (region) {
          protectedBoxes[id] = { ...region.normalizedBox };
          console.log('[Store] Protecting box for region:', id, region.normalizedBox);
        }
      });
      
      if (newIds !== currentIds || force) {
        console.log('[Store] syncFromExternal - ID structure changed, full reset');
        this.regions = JSON.parse(JSON.stringify(externalRegions));
        this.sortRegionsByNumber();
      } else {
        console.log('[Store] syncFromExternal - ID same, selective update');
        // ID 相同，选择性更新
        externalRegions.forEach((extRegion: ExtendedRegion) => {
          const idx = findRegionIndex(this.regions, extRegion.id);
          if (idx !== -1) {
            const current = this.regions[idx];
            // 仅更新非 normalizedBox 的属性
            this.regions[idx] = {
              ...current,
              content: extRegion.content,
              confirmed: extRegion.confirmed,
              isEdited: extRegion.isEdited,
              imageUrl: extRegion.imageUrl,
              label: extRegion.label,
              metadata: extRegion.metadata ? { ...extRegion.metadata } : current.metadata,
              // normalizedBox 保持不变！不用外部数据覆盖
            };
          }
        });
      }
      
      // 恢复所有被保护的 box
      for (const id in protectedBoxes) {
        const idx = findRegionIndex(this.regions, id);
        if (idx !== -1) {
          console.log('[Store] Restoring protected box for region:', id, protectedBoxes[id]);
          this.regions[idx].normalizedBox = protectedBoxes[id];
        }
      }
      
      // 不要立即清除 recentlyUpdatedRegionIds，让它持续保护一段时间
      // 在确认操作或者一定时间后才清除
    },

    /**
     * 按题号排序区域
     */
    sortRegionsByNumber() {
      this.regions.sort((a: ExtendedRegion, b: ExtendedRegion) => {
        const numA = a.metadata?.questionNumber || a.number || 0;
        const numB = b.metadata?.questionNumber || b.number || 0;
        return numA - numB;
      });
    },

    /**
     * 重新索引所有区域的题号
     */
    reIndexAll() {
      this.regions.forEach((q: ExtendedRegion, idx: number) => {
        const newNum = idx + 1;
        q.number = newNum;
        if (!q.metadata) q.metadata = {};
        q.metadata.questionNumber = newNum;
        if (!q.metadata.originalType) {
          q.metadata.originalType = getDefaultQuestionType(newNum);
        }
        q.label = `第${newNum}题`;
      });
    },

    /**
     * 添加新区域
     */
    addRegion(): ExtendedRegion {
      const newRegion: ExtendedRegion = {
        id: 'region_' + Date.now(),
        normalizedBox: { x: 0.1, y: 0.1, w: 0.3, h: 0.15 },
        isLocked: false,
      };
      this.regions.push(newRegion);
      this.reIndexAll();
      this.selectedIds = [newRegion.id];
      return newRegion;
    },

    /**
     * 删除选中的区域
     */
    deleteSelected(): string[] {
      const deletedIds = [...this.selectedIds];
      this.regions = this.regions.filter((r: ExtendedRegion) => !this.selectedIds.includes(r.id));
      this.reIndexAll();
      this.selectedIds = [];
      return deletedIds;
    },

    /**
     * 合并选中的区域
     * 返回新创建的合并区域
     */
    mergeSelectedRegions(): ExtendedRegion | null {
      if (this.selectedIds.length < 2) return null;

      const selectedRegions = this.regions.filter((r: ExtendedRegion) =>
        this.selectedIds.includes(r.id)
      );

      // 计算包围盒
      const minX = Math.min(...selectedRegions.map((r: ExtendedRegion) => r.normalizedBox.x));
      const minY = Math.min(...selectedRegions.map((r: ExtendedRegion) => r.normalizedBox.y));
      const maxX = Math.max(...selectedRegions.map((r: ExtendedRegion) =>
        r.normalizedBox.x + r.normalizedBox.w
      ));
      const maxY = Math.max(...selectedRegions.map((r: ExtendedRegion) =>
        r.normalizedBox.y + r.normalizedBox.h
      ));

      const mergedBox: CoordinateBox = {
        x: minX,
        y: minY,
        w: maxX - minX,
        h: maxY - minY,
      };

      // 创建合并区域
      const merged: ExtendedRegion = {
        id: 'merged_' + Date.now(),
        normalizedBox: mergedBox,
        isLocked: false,
        metadata: {
          isMerged: true,
          subRegions: selectedRegions.map((r: ExtendedRegion) => ({
            id: r.id,
            normalizedBox: { ...r.normalizedBox },
          })),
        },
      };

      // 删除原区域，添加合并区域
      this.regions = this.regions.filter((r: ExtendedRegion) => !this.selectedIds.includes(r.id));
      this.regions.push(merged);
      this.selectedIds = [merged.id];
      this.reIndexAll();

      return merged;
    },

    /**
     * 更新单个区域
     */
    updateRegion(region: ExtendedRegion) {
      const idx = findRegionIndex(this.regions, region.id);
      if (idx !== -1) {
        this.regions[idx] = { ...this.regions[idx], ...region };
      }
    },

    /**
     * 更新区域的 normalizedBox
     */
    updateRegionBox(regionId: string, box: CoordinateBox) {
      console.log('[Store] updateRegionBox', { regionId, box });
      const idx = findRegionIndex(this.regions, regionId);
      if (idx !== -1) {
        this.regions[idx].normalizedBox = { ...box };
        // 标记此区域最近被更新过，防止被外部数据覆盖
        if (this.recentlyUpdatedRegionIds.indexOf(regionId) < 0) {
          this.recentlyUpdatedRegionIds.push(regionId);
        }
        console.log('[Store] updateRegionBox - region updated, recentlyUpdatedRegionIds:', [...this.recentlyUpdatedRegionIds]);
      }
    },

    /**
     * 更新题目类型
     */
    updateQuestionType(regionId: string, type: string) {
      const idx = findRegionIndex(this.regions, regionId);
      if (idx !== -1) {
        if (!this.regions[idx].metadata) this.regions[idx].metadata = {};
        this.regions[idx].metadata!.originalType = type;
      }
    },

    /**
     * 更新题号
     */
    updateQuestionNumber(regionId: string, number: number) {
      const idx = findRegionIndex(this.regions, regionId);
      if (idx !== -1) {
        const region = this.regions[idx];
        region.number = number;
        if (!region.metadata) region.metadata = {};
        region.metadata.questionNumber = number;
        this.sortRegionsByNumber();
        this.reIndexAll();
      }
    },

    /**
     * 自动按位置排序
     */
    autoSortByPosition() {
      this.regions.sort((a: ExtendedRegion, b: ExtendedRegion) => {
        const yDiff = a.normalizedBox.y - b.normalizedBox.y;
        return Math.abs(yDiff) > 0.005 ? yDiff : a.normalizedBox.x - b.normalizedBox.x;
      });
      this.reIndexAll();
    },

    // ========== 列表拖拽排序 ==========

    startListDrag(index: number) {
      this.isSorting = true;
      this.draggingIndex = index;
    },

    moveToIndex(fromIndex: number, toIndex: number) {
      if (fromIndex === toIndex) return;
      
      const item = this.regions.splice(fromIndex, 1)[0];
      this.regions.splice(toIndex, 0, item);
      this.draggingIndex = toIndex;
      this.reIndexAll();
    },

    endListDrag() {
      this.draggingIndex = null;
      this.isSorting = false;
    },

    // ========== 区域拖拽（遮罩调整） ==========

    startRegionDrag(regionId: string, handleType: string, startPos: { x: number; y: number }) {
      const region = findRegion(this.regions, regionId);
      if (!region) return;

      this.isDraggingRegion = true;
      this.dragState = {
        isDragging: true,
        handleType,
        regionId,
        startPos,
        originalRegion: JSON.parse(JSON.stringify(region)),
      };
    },

    updateDragBox(box: CoordinateBox | null) {
      if (this.dragState.isDragging && this.dragState.regionId) {
        console.log('[Store] updateDragBox', { regionId: this.dragState.regionId, box });
        this.currentDragBox = {
          regionId: this.dragState.regionId,
          box,
        };
      }
    },

    endRegionDrag() {
      console.log('[Store] endRegionDrag called', {
        isDragging: this.dragState.isDragging,
        regionId: this.dragState.regionId,
        currentDragBox: this.currentDragBox.box,
      });
      
      if (this.dragState.isDragging && this.dragState.regionId) {
        if (this.currentDragBox.box) {
          console.log('[Store] endRegionDrag - applying box to region');
          this.updateRegionBox(this.dragState.regionId, this.currentDragBox.box);
        }
      }

      this.dragState = {
        isDragging: false,
        handleType: null,
        regionId: null,
        startPos: { x: 0, y: 0 },
        originalRegion: null,
      };
      this.currentDragBox = { regionId: null, box: null };
      this.isDraggingRegion = false;
      console.log('[Store] endRegionDrag - completed, isDraggingRegion:', this.isDraggingRegion);
    },

    // ========== 选择操作 ==========

    selectRegion(id: string, additive = false) {
      if (additive) {
        const idx = this.selectedIds.indexOf(id);
        if (idx >= 0) {
          this.selectedIds.splice(idx, 1);
        } else {
          this.selectedIds.push(id);
        }
      } else {
        this.selectedIds = [id];
      }
    },

    clearSelection() {
      this.selectedIds = [];
    },

    toggleEditMode() {
      this.editMode = !this.editMode;
      if (!this.editMode) {
        this.clearSelection();
      }
    },

    toggleSidebar() {
      this.isSidebarOpen = !this.isSidebarOpen;
    },

    /**
     * 获取当前区域的深拷贝
     */
    getRegionsSnapshot(): ExtendedRegion[] {
      const snapshot = JSON.parse(JSON.stringify(this.regions));
      console.log('[Store] getRegionsSnapshot', {
        count: snapshot.length,
        firstBox: snapshot[0]?.normalizedBox,
      });
      return snapshot;
    },

    beginInternalUpdate() {
      console.log('[Store] beginInternalUpdate');
      this.isInternalUpdating = true;
    },

    endInternalUpdate() {
      console.log('[Store] endInternalUpdate');
      this.isInternalUpdating = false;
    },
    
    /**
     * 清除最近更新的区域保护标记
     * 在确认操作完成后调用
     */
    clearRecentlyUpdated() {
      console.log('[Store] clearRecentlyUpdated');
      this.recentlyUpdatedRegionIds = [];
    },

    // ========== 扩展模式操作 ==========

    /**
     * 启动扩展模式
     * @param regionId 原区域ID
     */
    startExtensionMode(regionId: string) {
      const region = findRegion(this.regions, regionId);
      if (!region) {
        console.warn('[Store] startExtensionMode - region not found:', regionId);
        return;
      }

      this.extensionMode = {
        isActive: true,
        originalRegionId: regionId,
        extensionRegionId: null,
        step: 1,
      };

      // 更新原区域的元数据，标记它有扩展区域
      if (!region.metadata) region.metadata = {};
      region.metadata.isExtendedBy = '__pending__';

      console.log('[Store] startExtensionMode', { regionId, extensionMode: this.extensionMode });
    },

    /**
     * 创建扩展区域（在原区域右侧）
     * @returns 创建的扩展区域，如果失败返回 null
     */
    createExtensionRegion(): ExtendedRegion | null {
      const originalRegion = findRegion(this.regions, this.extensionMode.originalRegionId || '');
      if (!originalRegion) {
        console.warn('[Store] createExtensionRegion - original region not found');
        return null;
      }

      // 计算扩展区域位置（原区域右侧，同宽同高）
      const originalBox = originalRegion.normalizedBox;
      const extensionX = Math.min(originalBox.x + originalBox.w, 0.95); // 确保不超过图片边界

      const extensionBox: CoordinateBox = {
        x: extensionX,
        y: originalBox.y,
        w: originalBox.w,
        h: originalBox.h,
      };

      const extensionRegion: ExtendedRegion = {
        id: 'ext_' + Date.now(),
        normalizedBox: extensionBox,
        isLocked: false,
        isWidthLocked: true,  // 宽度锁定
        label: '扩展',
        metadata: {
          isExtension: true,
          extensionOf: originalRegion.id,
        },
      };

      // 添加到 regions
      this.regions.push(extensionRegion);

      // 更新扩展模式状态
      this.extensionMode.extensionRegionId = extensionRegion.id;
      this.extensionMode.step = 2;

      // 更新原区域的元数据
      if (!originalRegion.metadata) originalRegion.metadata = {};
      originalRegion.metadata.isExtendedBy = extensionRegion.id;

      // 选中扩展区域
      this.selectedIds = [extensionRegion.id];

      console.log('[Store] createExtensionRegion', {
        extensionRegion,
        extensionMode: this.extensionMode,
      });

      return extensionRegion;
    },

    /**
     * 确认扩展合并
     * 返回合并后的区域信息
     */
    confirmExtensionMerge(): { mergedRegion: ExtendedRegion; originalBox: CoordinateBox; extensionBox: CoordinateBox } | null {
      const originalRegion = findRegion(this.regions, this.extensionMode.originalRegionId || '');
      const extensionRegion = findRegion(this.regions, this.extensionMode.extensionRegionId || '');

      if (!originalRegion || !extensionRegion) {
        console.warn('[Store] confirmExtensionMerge - regions not found', {
          originalRegionId: this.extensionMode.originalRegionId,
          extensionRegionId: this.extensionMode.extensionRegionId,
        });
        return null;
      }

      const originalBox = { ...originalRegion.normalizedBox };
      const extensionBox = { ...extensionRegion.normalizedBox };

      // 计算合并后的区域框
      const minX = Math.min(originalBox.x, extensionBox.x);
      const maxX = Math.max(originalBox.x + originalBox.w, extensionBox.x + extensionBox.w);
      const minY = Math.min(originalBox.y, extensionBox.y);
      const maxY = Math.max(originalBox.y + originalBox.h, extensionBox.y + extensionBox.h);

      const mergedBox: CoordinateBox = {
        x: minX,
        y: minY,
        w: maxX - minX,
        h: maxY - minY,
      };

      // 更新原区域为合并后的状态
      originalRegion.normalizedBox = mergedBox;
      originalRegion.isWidthLocked = false; // 合并后解除宽度锁定

      if (!originalRegion.metadata) originalRegion.metadata = {};
      originalRegion.metadata.isMerged = true;
      originalRegion.metadata.mergedFromExtension = {
        originalRegionId: originalRegion.id,
        extensionRegionId: extensionRegion.id,
        mergeTimestamp: Date.now(),
      };
      originalRegion.label = '合并';

      // 删除扩展区域
      const idx = findRegionIndex(this.regions, extensionRegion.id);
      if (idx !== -1) {
        this.regions.splice(idx, 1);
      }

      // 重置扩展模式
      this.extensionMode = {
        isActive: false,
        originalRegionId: null,
        extensionRegionId: null,
        step: 0,
      };

      // 选中合并后的区域
      this.selectedIds = [originalRegion.id];

      console.log('[Store] confirmExtensionMerge', {
        mergedRegion: originalRegion,
        originalBox,
        extensionBox,
      });

      return {
        mergedRegion: originalRegion,
        originalBox,
        extensionBox,
      };
    },

    /**
     * 取消扩展模式
     */
    cancelExtension() {
      const originalRegion = findRegion(this.regions, this.extensionMode.originalRegionId || '');
      const extensionRegion = findRegion(this.regions, this.extensionMode.extensionRegionId || '');

      // 删除扩展区域
      if (extensionRegion) {
        const idx = findRegionIndex(this.regions, extensionRegion.id);
        if (idx !== -1) {
          this.regions.splice(idx, 1);
        }
      }

      // 清除原区域的扩展标记
      if (originalRegion && originalRegion.metadata) {
        delete originalRegion.metadata.isExtendedBy;
      }

      // 重置扩展模式
      this.extensionMode = {
        isActive: false,
        originalRegionId: null,
        extensionRegionId: null,
        step: 0,
      };

      // 恢复选中原区域
      if (originalRegion) {
        this.selectedIds = [originalRegion.id];
      } else {
        this.selectedIds = [];
      }

      console.log('[Store] cancelExtension');
    },
  },
});
