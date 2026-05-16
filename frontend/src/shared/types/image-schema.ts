/**
 * 四点坐标格式（从阿里云 OCR 返回）
 * 按顺时针排列：左上、右上、右下、左下
 */
export interface BBoxPoints {
  x: number;
  y: number;
}

/**
 * 归一化坐标系统 (0-1)，独立于画布尺寸
 */
export interface INormalizedRect {
  x: number; // 0-1
  y: number; // 0-1
  w: number; // 0-1
  h: number; // 0-1
}

/**
 * 区域类型
 */
export type RegionType =
  | 'question_stem'        // 题干
  | 'student_answer'       // 学生作答区域
  | 'anchor'               // 答题卡定位点
  | 'qrcode'               // 二维码
  | 'header'               // 考号/姓名栏
  | 'objective_option'     // 客观题选项区域
  | 'double_page_question' // 跨页题目（MVP - 仅支持2页）

/**
 * 统一的 ROI (Region of Interest) 定义
 */
export interface IRegion extends INormalizedRect {
  id: string;
  type: RegionType;
  label?: string;      // 例如 "1", "2-5", "解答题"
  meta?: Record<string, any>; // 关联的题号、分值、正确答案等元数据
  isLocked?: boolean;  // 是否允许用户手动调整
  isWidthLocked?: boolean; // 是否锁定宽度（用于跨页切题）
}

/**
 * 图像上下文信息
 */
export interface IImageContext {
  imageUrl: string;
  width: number;       // 原始像素宽
  height: number;      // 原始像素高
  regions: IRegion[];
  anchors?: INormalizedRect[]; // 答题卡定位点 (如果存在)
}

/**
 * 切片结果
 */
export interface ISliceResult {
  regionId: string;
  blob: Blob;
  rect: INormalizedRect;
  metadata?: any;
}

/**
 * 单页区域定义（用于跨页题目）
 */
export interface IPageRegion {
  pageIndex: number;        // 页码索引（0-based）
  x: number;                // 归一化坐标 0-1
  y: number;
  w: number;
  h: number;
}

/**
 * 双页区域定义 (MVP - 仅支持相邻2页)
 * 表示一个跨越第N页和第N+1页的题目区域
 */
export interface IDoublePageRegion {
  id: string;
  type: 'double_page_question';
  label: string;

  // 第一页（上页）区域
  topPage: IPageRegion;

  // 第二页（下页）区域
  bottomPage: IPageRegion;

  // 合并后的图片 URL
  mergedImageUrl?: string;

  // 是否已完成两页框选
  isComplete?: boolean;
}

/**
 * 跨页题目元数据
 */
export interface ICrossPageInfo {
  pageIndices: number[];           // 涉及的页码
  pageRegions: IPageRegion[];       // 每页的区域定义
  mergedImageUrl: string;          // 合并后的图片 URL
  originalImageUrls: string[];     // 所有原始图片 URLs
  createdAt?: Date;
}
