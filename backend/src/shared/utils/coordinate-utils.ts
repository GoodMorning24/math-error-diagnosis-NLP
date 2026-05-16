import { BBoxPoints } from '../types';

/**
 * 坐标转换工具
 * 支持阿里云 OCR 返回的四点坐标格式与标准边界框格式的相互转换
 */

/**
 * 标准边界框格式 [x1, y1, x2, y2]
 * x1, y1: 左上角坐标
 * x2, y2: 右下角坐标
 */
export type BBoxRect = [number, number, number, number];

/**
 * 将四点坐标转换为边界框
 * @param points 四点坐标数组
 * @returns 边界框 [x1, y1, x2, y2]
 */
export function bboxPointsToRect(points: BBoxPoints[]): BBoxRect {
  if (!points || points.length < 4) {
    throw new Error('Invalid points: at least 4 points required');
  }

  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);

  const x1 = Math.min(...xs);
  const y1 = Math.min(...ys);
  const x2 = Math.max(...xs);
  const y2 = Math.max(...ys);

  return [x1, y1, x2, y2];
}

/**
 * 将边界框转换为四点坐标（左上顺时针）
 * @param rect 边界框 [x1, y1, x2, y2]
 * @returns 四点坐标数组
 */
export function rectToBBoxPoints(rect: BBoxRect): BBoxPoints[] {
  const [x1, y1, x2, y2] = rect;

  return [
    { x: x1, y: y1 }, // 左上
    { x: x2, y: y1 }, // 右上
    { x: x2, y: y2 }, // 右下
    { x: x1, y: y2 }, // 左下
  ];
}

/**
 * 计算四点坐标的面积
 * @param points 四点坐标数组
 * @returns 面积
 */
export function calculatePolygonArea(points: BBoxPoints[]): number {
  if (points.length < 3) return 0;

  let area = 0;
  const n = points.length;

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    area += points[i].x * points[j].y;
    area -= points[j].x * points[i].y;
  }

  return Math.abs(area / 2);
}

/**
 * 计算边界框的面积
 * @param rect 边界框 [x1, y1, x2, y2]
 * @returns 面积
 */
export function calculateRectArea(rect: BBoxRect): number {
  const [x1, y1, x2, y2] = rect;
  return (x2 - x1) * (y2 - y1);
}

/**
 * 判断点是否在边界框内
 * @param point 待判断的点
 * @param rect 边界框
 * @returns 是否在边界框内
 */
export function isPointInRect(point: BBoxPoints, rect: BBoxRect): boolean {
  const [x1, y1, x2, y2] = rect;
  return point.x >= x1 && point.x <= x2 && point.y >= y1 && point.y <= y2;
}

/**
 * 扩展边界框（向四周扩展指定像素）
 * @param rect 原始边界框
 * @param padding 扩展像素数
 * @param imageWidth 图片宽度（用于限制边界）
 * @param imageHeight 图片高度（用于限制边界）
 * @returns 扩展后的边界框
 */
export function expandRect(
  rect: BBoxRect,
  padding: number,
  imageWidth?: number,
  imageHeight?: number,
): BBoxRect {
  let [x1, y1, x2, y2] = rect;

  x1 = Math.max(0, x1 - padding);
  y1 = Math.max(0, y1 - padding);
  x2 = x2 + padding;
  y2 = y2 + padding;

  if (imageWidth) x2 = Math.min(imageWidth, x2);
  if (imageHeight) y2 = Math.min(imageHeight, y2);

  return [x1, y1, x2, y2];
}

/**
 * 将归一化坐标转换为像素坐标
 * @param normalized 归一化坐标 (0-1)
 * @param width 图片宽度
 * @param height 图片高度
 * @returns 像素坐标
 */
export function normalizedToPixel(
  normalized: BBoxPoints,
  width: number,
  height: number,
): BBoxPoints {
  return {
    x: normalized.x * width,
    y: normalized.y * height,
  };
}

/**
 * 将像素坐标转换为归一化坐标
 * @param pixel 像素坐标
 * @param width 图片宽度
 * @param height 图片高度
 * @returns 归一化坐标 (0-1)
 */
export function pixelToNormalized(
  pixel: BBoxPoints,
  width: number,
  height: number,
): BBoxPoints {
  return {
    x: pixel.x / width,
    y: pixel.y / height,
  };
}
