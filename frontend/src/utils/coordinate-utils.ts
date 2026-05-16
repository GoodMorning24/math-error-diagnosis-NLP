import type { BBoxPoints, BBoxRect } from '../shared/types/image-schema';
import type { EditableRegion } from '../shared/types/question-editor';

/**
 * 坐标转换工具类
 * 用于在像素坐标、归一化坐标、边界框和四点坐标之间进行转换
 */
export class CoordinateUtils {
  /**
   * 将四点坐标转换为归一化边界框
   */
  static bboxPointsToNormalized(
    bboxPoints: BBoxPoints[],
    imgWidth: number,
    imgHeight: number
  ): { x: number; y: number; w: number; h: number } {
    const xs = bboxPoints.map(p => p.x);
    const ys = bboxPoints.map(p => p.y);

    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const maxX = Math.max(...xs);
    const maxY = Math.max(...ys);

    return {
      x: minX / imgWidth,
      y: minY / imgHeight,
      w: (maxX - minX) / imgWidth,
      h: (maxY - minY) / imgHeight,
    };
  }

  /**
   * 将归一化边界框转换为四点坐标
   */
  static normalizedToBBoxPoints(
    norm: { x: number; y: number; w: number; h: number },
    imgWidth: number,
    imgHeight: number
  ): BBoxPoints[] {
    const x1 = norm.x * imgWidth;
    const y1 = norm.y * imgHeight;
    const x2 = (norm.x + norm.w) * imgWidth;
    const y2 = (norm.y + norm.h) * imgHeight;

    return [
      { x: x1, y: y1 },  // 左上
      { x: x2, y: y1 },  // 右上
      { x: x2, y: y2 },  // 右下
      { x: x1, y: y2 },  // 左下
    ];
  }

  /**
   * 将边界框格式 [x1, y1, x2, y2] 转换为归一化坐标
   */
  static bboxToNormalized(
    bbox: BBoxRect,
    imgWidth: number,
    imgHeight: number
  ): { x: number; y: number; w: number; h: number } {
    const [x1, y1, x2, y2] = bbox;
    return {
      x: x1 / imgWidth,
      y: y1 / imgHeight,
      w: (x2 - x1) / imgWidth,
      h: (y2 - y1) / imgHeight,
    };
  }

  /**
   * 将归一化坐标转换为边界框格式
   */
  static normalizedToBBox(
    norm: { x: number; y: number; w: number; h: number },
    imgWidth: number,
    imgHeight: number
  ): BBoxRect {
    const x1 = norm.x * imgWidth;
    const y1 = norm.y * imgHeight;
    const x2 = (norm.x + norm.w) * imgWidth;
    const y2 = (norm.y + norm.h) * imgHeight;
    return [x1, y1, x2, y2];
  }

  /**
   * 将 RecognizedQuestion 转换为 EditableRegion
   */
  static questionToEditableRegion(
    question: { id: string; bboxPoints?: BBoxPoints[]; bbox?: BBoxRect; number?: number },
    imgWidth: number,
    imgHeight: number
  ): EditableRegion | null {
    let normalizedBox: { x: number; y: number; w: number; h: number };

    if (question.bboxPoints && question.bboxPoints.length >= 4) {
      normalizedBox = this.bboxPointsToNormalized(question.bboxPoints, imgWidth, imgHeight);
    } else if (question.bbox && question.bbox.length === 4) {
      normalizedBox = this.bboxToNormalized(question.bbox, imgWidth, imgHeight);
    } else {
      console.warn('[questionToEditableRegion] No valid bbox data for question:', question.id);
      return null;
    }

    return {
      id: question.id,
      normalizedBox,
      points: question.bboxPoints,
      label: question.number ? `第${question.number}题` : undefined,
      isLocked: false,
      metadata: {
        questionNumber: question.number,
      },
    };
  }

  /**
   * 将 EditableRegion 转换为 bboxPoints
   */
  static editableRegionToBBoxPoints(
    region: EditableRegion,
    imgWidth: number,
    imgHeight: number
  ): BBoxPoints[] {
    if (region.points && region.points.length >= 4) {
      return region.points;
    }
    return this.normalizedToBBoxPoints(region.normalizedBox, imgWidth, imgHeight);
  }

  /**
   * 计算两个点之间的距离
   */
  static distance(p1: { x: number; y: number }, p2: { x: number; y: number }): number {
    return Math.sqrt(Math.pow(p2.x - p1.x, 2) + Math.pow(p2.y - p1.y, 2));
  }

  /**
   * 判断点是否在多边形内（射线法）
   */
  static isPointInPolygon(
    point: { x: number; y: number },
    polygon: Array<{ x: number; y: number }>
  ): boolean {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const xi = polygon[i].x, yi = polygon[i].y;
      const xj = polygon[j].x, yj = polygon[j].y;

      const intersect = ((yi > point.y) !== (yj > point.y)) &&
        (point.x < (xj - xi) * (point.y - yi) / (yj - yi) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  /**
   * 判断点是否在矩形内
   */
  static isPointInRect(
    point: { x: number; y: number },
    rect: { x: number; y: number; w: number; h: number }
  ): boolean {
    return point.x >= rect.x &&
      point.x <= rect.x + rect.w &&
      point.y >= rect.y &&
      point.y <= rect.y + rect.h;
  }

  /**
   * 获取拖拽手柄的屏幕坐标
   */
  static getHandleCoordinates(
    region: { x: number; y: number; w: number; h: number }
  ): Record<string, { x: number; y: number }> {
    const { x, y, w, h } = region;
    return {
      nw: { x, y },           // 左上
      ne: { x: x + w, y },     // 右上
      sw: { x, y: y + h },     // 左下
      se: { x: x + w, y: y + h }, // 右下
      n:  { x: x + w / 2, y },   // 上中
      s:  { x: x + w / 2, y: y + h }, // 下中
      e:  { x: x + w, y: y + h / 2 }, // 右中
      w:  { x, y: y + h / 2 },   // 左中
      move: { x: x + w / 2, y: y + h / 2 }, // 中心
    };
  }

  /**
   * 限制区域在边界内
   */
  static clampRegion(
    region: { x: number; y: number; w: number; h: number },
    bounds: { w: number; h: number },
    minSize: number = 0.01
  ): { x: number; y: number; w: number; h: number } {
    let { x, y, w, h } = region;

    // 限制尺寸
    w = Math.max(minSize, Math.min(w, bounds.w - x));
    h = Math.max(minSize, Math.min(h, bounds.h - y));

    // 限制位置
    x = Math.max(0, Math.min(x, bounds.w - w));
    y = Math.max(0, Math.min(y, bounds.h - h));

    return { x, y, w, h };
  }

  /**
   * 将屏幕坐标转换为归一化坐标
   */
  static screenToNormalized(
    screenX: number,
    screenY: number,
    containerRect: { width: number; height: number },
    imageRect: { x: number; y: number; width: number; height: number }
  ): { x: number; y: number } {
    // 计算相对于图片容器的坐标
    const relX = screenX - containerRect.x - imageRect.x;
    const relY = screenY - containerRect.y - imageRect.y;

    // 转换为归一化坐标
    return {
      x: relX / imageRect.width,
      y: relY / imageRect.height,
    };
  }

  /**
   * 将归一化坐标转换为屏幕坐标
   */
  static normalizedToScreen(
    normX: number,
    normY: number,
    containerRect: { x: number; y: number },
    imageRect: { x: number; y: number; width: number; height: number }
  ): { x: number; y: number } {
    return {
      x: containerRect.x + imageRect.x + normX * imageRect.width,
      y: containerRect.y + imageRect.y + normY * imageRect.height,
    };
  }

  /**
   * 验证四点坐标是否有效
   */
  static validateBBoxPoints(points: Array<{ x: number; y: number }>): boolean {
    if (!points || points.length < 4) return false;
    return points.every(p => typeof p.x === 'number' && typeof p.y === 'number' && !isNaN(p.x) && !isNaN(p.y));
  }

  /**
   * 计算多边形面积
   */
  static polygonArea(points: Array<{ x: number; y: number }>): number {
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
   * 计算多边形中心点
   */
  static polygonCentroid(points: Array<{ x: number; y: number }>): { x: number; y: number } {
    let cx = 0, cy = 0;
    let area = 0;
    const n = points.length;

    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const cross = points[i].x * points[j].y - points[j].x * points[i].y;
      area += cross;
      cx += (points[i].x + points[j].x) * cross;
      cy += (points[i].y + points[j].y) * cross;
    }

    area /= 2;
    return {
      x: Math.abs(cx / (6 * area)),
      y: Math.abs(cy / (6 * area)),
    };
  }
}
