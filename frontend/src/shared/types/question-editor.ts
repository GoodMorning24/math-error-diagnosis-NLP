import type { BBoxPoints } from './image-schema';

/**
 * 坐标盒（归一化）
 */
export interface CoordinateBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * 可编辑的区域（归一化坐标 0-1）
 */
export interface EditableRegion {
  id: string;
  normalizedBox: CoordinateBox;
  points?: BBoxPoints[];  // 四点坐标（可选，用于精确多边形）
  label?: string;
  isLocked: boolean;
  metadata?: {
    questionNumber?: number;
    originalType?: string;
  };
}

/**
 * 区域编辑器 Props
 */
export interface RegionEditorProps {
  imageUrl: string;              // 原图 URL
  regions: EditableRegion[];     // 可编辑的区域列表
  readonly?: boolean;            // 是否只读模式
  showLabels?: boolean;          // 是否显示题号标签
  selectedIds?: string[];        // 选中的区域 ID
  minRegionSize?: number;        // 最小区域尺寸（归一化）
}

/**
 * 区域编辑器 Events
 */
export interface RegionEditorEmits {
  (e: 'update:regions', regions: EditableRegion[]): void;
  (e: 'add', region: EditableRegion): void;
  (e: 'delete', id: string): void;
  (e: 'select', ids: string[]): void;
  (e: 'update:region', region: EditableRegion): void;
}

/**
 * 拖拽手柄类型
 */
export type HandleType = 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w' | 'move';

/**
 * 拖拽状态
 */
export interface DragState {
  isDragging: boolean;
  handleType: HandleType | null;
  regionId: string | null;
  startPos: { x: number; y: number };
  originalRegion: EditableRegion | null;
}

/**
 * 题目类型选项
 */
export interface QuestionTypeOption {
  value: string;
  label: string;
  color: string;
  icon?: string;
}

/**
 * 扩展的识别题目接口（支持编辑和跨页）
 */
export interface ExtendedRecognizedQuestion {
  // 基础字段
  id: string;
  number: number;
  type: string;
  content: string;
  options?: string[];
  maxScore: number;

  // 图片相关
  imageUrl: string;           // 当前显示的图片（裁切后或合并后）
  originalImageUrl?: string;  // 原始图片 URL
  bboxPoints?: BBoxPoints[];  // 四点坐标
  bbox?: [number, number, number, number];  // 边界框格式

  // 跨页支持
  isCrossPage?: boolean;
  crossPageParts?: Array<{
    imageUrl: string;
    bboxPoints: BBoxPoints[];
    sourceImageIndex: number;
    content: string;
  }>;
  mergedImageUrl?: string;

  // 编辑状态
  isEdited?: boolean;         // 是否已被人工编辑
  editHistory?: EditHistoryEntry[];

  // 确认状态
  confirmed?: boolean;
  validationStatus?: 'pending' | 'valid' | 'invalid';

  // AI 分析
  analysis?: {
    questionAnalysis?: string;
    solution?: string;
    answer?: string;
    knowledgePoints?: string[];
  };
}

/**
 * 编辑历史记录
 */
export interface EditHistoryEntry {
  timestamp: number;
  action: 'region' | 'type' | 'content' | 'merge' | 'split';
  oldValue: any;
  newValue: any;
  description?: string;
}

/**
 * 跨页题目信息
 */
export interface CrossPageQuestionInfo {
  id: string;
  questionIndices: Array<[imgIdx: number, subjectIdx: number]>;  // [图片索引, 题目索引]
  totalParts: number;
}

/**
 * 批量类型修改载荷
 */
export interface BatchTypeChangePayload {
  ids: string[];
  newType: string;
}
