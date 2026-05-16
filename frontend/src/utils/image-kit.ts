import type { IRegion, ISliceResult, INormalizedRect, BBoxPoints } from '../shared/types/image-schema';

/**
 * ImageKit: 统一的图像处理工具箱
 */
export class ImageKit {
  /**
   * 加载图片并获取其尺寸
   */
  static async loadImage(source: string | File | Blob): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      let objectUrl: string | null = null;

      img.onload = () => {
        // Clean up object URL if we created one
        if (objectUrl) {
          URL.revokeObjectURL(objectUrl);
        }
        resolve(img);
      };
      img.onerror = (e) => reject(new Error(`Image load failed: ${e}`));

      if (typeof source === 'string') {
        // source is already a URL (http, blob, data, etc.)
        // Set crossOrigin for external URLs to avoid tainted canvas
        if (source.startsWith('http://') || source.startsWith('https://')) {
          img.crossOrigin = 'anonymous';
        }
        img.src = source;
      } else if (source instanceof Blob || source instanceof File) {
        // Create object URL for Blob/File
        objectUrl = URL.createObjectURL(source);
        img.src = objectUrl;
      } else {
        reject(new Error('Invalid image source type'));
      }
    });
  }

  /**
   * 根据归一化区域切分图片
   */
  static async sliceImage(
    imageSource: string | File | Blob,
    regions: IRegion[],
    options: { quality?: number; format?: string } = {}
  ): Promise<ISliceResult[]> {
    if (regions.length === 0) return [];

    const img = await this.loadImage(imageSource);
    const { naturalWidth: iw, naturalHeight: ih } = img;

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Failed to get 2D context');

    const results: ISliceResult[] = [];

    for (const region of regions) {
      const sx = region.x * iw;
      const sy = region.y * ih;
      const sw = region.w * iw;
      const sh = region.h * ih;

      // 确保尺寸有效
      if (sw <= 0 || sh <= 0) continue;

      canvas.width = sw;
      canvas.height = sh;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, sw, sh);
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob(
          (b) => resolve(b),
          options.format || 'image/jpeg',
          options.quality || 0.9
        );
      });

      if (blob) {
        results.push({
          regionId: region.id,
          blob,
          rect: { x: region.x, y: region.y, w: region.w, h: region.h },
          metadata: region.meta
        });
      }
    }
    return results;
  }

  /**
   * 归一化坐标转换：像素坐标 -> 0-1 坐标
   */
  static toNormalized(
    rect: { x: number; y: number; w: number; h: number },
    container: { w: number; h: number }
  ): INormalizedRect {
    return {
      x: rect.x / container.w,
      y: rect.y / container.h,
      w: rect.w / container.w,
      h: rect.h / container.h
    };
  }

  /**
   * 归一化坐标转换：0-1 坐标 -> 像素坐标
   */
  static fromNormalized(
    rect: INormalizedRect,
    container: { w: number; h: number }
  ) {
    return {
      x: rect.x * container.w,
      y: rect.y * container.h,
      width: rect.w * container.w,
      height: rect.h * container.h
    };
  }

  /**
   * 合并多个 Blob 为一个纵向长图
   */
  static async mergeSlices(blobs: Blob[], gap = 10): Promise<Blob> {
    if (blobs.length === 0) throw new Error('No blobs to merge');
    if (blobs.length === 1) return blobs[0];

    const images = await Promise.all(blobs.map(b => this.loadImage(b)));
    
    let totalHeight = 0;
    let maxWidth = 0;
    
    images.forEach(img => {
      totalHeight += img.naturalHeight + (totalHeight > 0 ? gap : 0);
      maxWidth = Math.max(maxWidth, img.naturalWidth);
    });

    const canvas = document.createElement('canvas');
    canvas.width = maxWidth;
    canvas.height = totalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Failed to get 2D context');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, maxWidth, totalHeight);

    let currentY = 0;
    images.forEach(img => {
      const offsetX = (maxWidth - img.naturalWidth) / 2;
      ctx.drawImage(img, offsetX, currentY);
      currentY += img.naturalHeight + gap;
    });

    return new Promise((resolve) => {
      canvas.toBlob((b) => resolve(b!), 'image/jpeg', 0.9);
    });
  }

  /**
   * 检查图片尺寸是否符合阿里云 OCR 要求
   * 最大尺寸: 8192px, 最小尺寸: 5px
   */
  static async checkImageSize(source: string | File | Blob): Promise<{
    width: number;
    height: number;
    isValid: boolean;
    needsSplit: boolean;
  }> {
    const img = await this.loadImage(source);
    const { naturalWidth: width, naturalHeight: height } = img;

    return {
      width,
      height,
      isValid: width >= 5 && height >= 5 && width <= 8192 && height <= 8192,
      needsSplit: width > 8192 || height > 8192,
    };
  }

  /**
   * 智能切图 - 将大图分割成多个符合尺寸限制的小图
   * @param source 图片源
   * @param maxSize 最大尺寸限制 (默认 8192px)
   * @returns 切分后的图片 Blob 数组
   */
  static async splitImage(
    source: string | File | Blob,
    maxSize: number = 8192
  ): Promise<Blob[]> {
    const img = await this.loadImage(source);
    const { naturalWidth: width, naturalHeight: height } = img;

    // 如果不需要分割，直接返回
    if (width <= maxSize && height <= maxSize) {
      const blob = await this.toBlob(img);
      return [blob];
    }

    const results: Blob[] = [];

    // 确定分割策略
    if (width > maxSize && height > maxSize) {
      // 宽度和高度都超限 - 分割成网格
      const cols = Math.ceil(width / maxSize);
      const rows = Math.ceil(height / maxSize);
      const tileWidth = Math.ceil(width / cols);
      const tileHeight = Math.ceil(height / rows);

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const sx = col * tileWidth;
          const sy = row * tileHeight;
          const sw = Math.min(tileWidth, width - sx);
          const sh = Math.min(tileHeight, height - sy);

          const blob = await this.cropImage(img, sx, sy, sw, sh);
          results.push(blob);
        }
      }
    } else if (width > maxSize) {
      // 只有宽度超限 - 纵向分割
      const cols = Math.ceil(width / maxSize);
      const tileWidth = Math.ceil(width / cols);

      for (let col = 0; col < cols; col++) {
        const sx = col * tileWidth;
        const sw = Math.min(tileWidth, width - sx);
        const blob = await this.cropImage(img, sx, 0, sw, height);
        results.push(blob);
      }
    } else {
      // 只有高度超限 - 横向分割
      const rows = Math.ceil(height / maxSize);
      const tileHeight = Math.ceil(height / rows);

      for (let row = 0; row < rows; row++) {
        const sy = row * tileHeight;
        const sh = Math.min(tileHeight, height - sy);
        const blob = await this.cropImage(img, 0, sy, width, sh);
        results.push(blob);
      }
    }

    return results;
  }

  /**
   * 裁剪图片的指定区域
   */
  private static async cropImage(
    img: HTMLImageElement,
    sx: number,
    sy: number,
    sw: number,
    sh: number
  ): Promise<Blob> {
    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Failed to get 2D context');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, sw, sh);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

    return new Promise((resolve) => {
      canvas.toBlob((b) => resolve(b!), 'image/jpeg', 0.95);
    });
  }

  /**
   * 将 HTMLImageElement 转换为 Blob
   */
  private static async toBlob(img: HTMLImageElement): Promise<Blob> {
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Failed to get 2D context');

    ctx.drawImage(img, 0, 0);

    return new Promise((resolve) => {
      canvas.toBlob((b) => resolve(b!), 'image/jpeg', 0.95);
    });
  }

  /**
   * 根据四点坐标裁切图片
   * @param source 图片源
   * @param bboxPoints 四点坐标数组 [{x, y}, ...]
   * @param padding 额外留白（像素）
   * @returns 裁切后的 Blob
   */
  static async cropByBBoxPoints(
    source: string | File | Blob | HTMLImageElement,
    bboxPoints: BBoxPoints[],
    padding: number = 10
  ): Promise<Blob> {
    const img = typeof source === 'string' || source instanceof Blob || source instanceof File
      ? await this.loadImage(source)
      : source;

    if (bboxPoints.length < 4) {
      throw new Error('bboxPoints must have at least 4 points');
    }

    // 计算边界框的外接矩形
    const xs = bboxPoints.map(p => p.x);
    const ys = bboxPoints.map(p => p.y);
    const minX = Math.max(0, Math.min(...xs) - padding);
    const minY = Math.max(0, Math.min(...ys) - padding);
    const maxX = Math.min(img.naturalWidth, Math.max(...xs) + padding);
    const maxY = Math.min(img.naturalHeight, Math.max(...ys) + padding);

    const width = maxX - minX;
    const height = maxY - minY;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Failed to get 2D context');

    // 填充白色背景
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);

    // 裁切图片
    ctx.drawImage(img, minX, minY, width, height, 0, 0, width, height);

    return new Promise((resolve) => {
      canvas.toBlob((b) => resolve(b!), 'image/jpeg', 0.95);
    });
  }

  /**
   * 根据矩形边界框裁切图片
   * @param source 图片源
   * @param bbox 边界框 [x1, y1, x2, y2]
   * @param padding 额外留白（像素）
   * @returns 裁切后的 Blob
   */
  static async cropByBBox(
    source: string | File | Blob | HTMLImageElement,
    bbox: [number, number, number, number],
    padding: number = 10
  ): Promise<Blob> {
    const img = typeof source === 'string' || source instanceof Blob || source instanceof File
      ? await this.loadImage(source)
      : source;

    const [x1, y1, x2, y2] = bbox;
    const minX = Math.max(0, x1 - padding);
    const minY = Math.max(0, y1 - padding);
    const maxX = Math.min(img.naturalWidth, x2 + padding);
    const maxY = Math.min(img.naturalHeight, y2 + padding);

    const width = maxX - minX;
    const height = maxY - minY;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Failed to get 2D context');

    // 填充白色背景
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);

    // 裁切图片
    ctx.drawImage(img, minX, minY, width, height, 0, 0, width, height);

    return new Promise((resolve) => {
      canvas.toBlob((b) => resolve(b!), 'image/jpeg', 0.95);
    });
  }

  /**
   * 从相邻两张图片中提取区域并合并 (MVP - 仅支持2页)
   * @param topImage 第一张图片（上页）
   * @param bottomImage 第二张图片（下页）
   * @param topRegion 第一页的区域定义（归一化坐标）
   * @param bottomRegion 第二页的区域定义（归一化坐标）
   * @param gap 页面间距（像素，默认 20）
   * @returns 合并后的 Blob
   */
  static async extractDoublePageRegion(
    topImage: string | File | Blob,
    bottomImage: string | File | Blob,
    topRegion: { x: number; y: number; w: number; h: number },
    bottomRegion: { x: number; y: number; w: number; h: number },
    gap: number = 20
  ): Promise<Blob> {
    // 加载两张图片
    const [topImg, bottomImg] = await Promise.all([
      this.loadImage(topImage),
      this.loadImage(bottomImage),
    ]);

    // 转换归一化坐标到像素坐标
    const topSlice = {
      x: topRegion.x * topImg.naturalWidth,
      y: topRegion.y * topImg.naturalHeight,
      w: topRegion.w * topImg.naturalWidth,
      h: topRegion.h * topImg.naturalHeight,
    };

    const bottomSlice = {
      x: bottomRegion.x * bottomImg.naturalWidth,
      y: bottomRegion.y * bottomImg.naturalHeight,
      w: bottomRegion.w * bottomImg.naturalWidth,
      h: bottomRegion.h * bottomImg.naturalHeight,
    };

    // 验证宽度一致性（用于调试）
    const widthDiff = Math.abs(topRegion.w - bottomRegion.w);
    if (widthDiff > 0.001) {
      console.warn(`跨页切片宽度不完全一致: top=${topRegion.w.toFixed(4)}, bottom=${bottomRegion.w.toFixed(4)}, diff=${widthDiff.toFixed(4)}`);
    }

    // 计算合并后的尺寸（取最大宽度）
    const maxWidth = Math.max(topSlice.w, bottomSlice.w);
    const totalHeight = topSlice.h + gap + bottomSlice.h;

    // 创建合并画布
    const canvas = document.createElement('canvas');
    canvas.width = maxWidth;
    canvas.height = totalHeight;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Failed to get 2D context');

    // 填充白色背景
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, maxWidth, totalHeight);

    // 绘制第一页区域（居中对齐）
    const topOffsetX = (maxWidth - topSlice.w) / 2;
    ctx.drawImage(
      topImg,
      topSlice.x, topSlice.y, topSlice.w, topSlice.h,
      topOffsetX, 0, topSlice.w, topSlice.h
    );

    // 绘制第二页区域（居中对齐）
    const bottomOffsetX = (maxWidth - bottomSlice.w) / 2;
    ctx.drawImage(
      bottomImg,
      bottomSlice.x, bottomSlice.y, bottomSlice.w, bottomSlice.h,
      bottomOffsetX, topSlice.h + gap, bottomSlice.w, bottomSlice.h
    );

    return new Promise((resolve) => {
      canvas.toBlob((b) => resolve(b!), 'image/jpeg', 0.95);
    });
  }

  /**
   * 从同一图片中水平合并两个区域（用于扩展区域合并）
   * @param source 图片源
   * @param leftRegion 左侧区域（归一化坐标）
   * @param rightRegion 右侧区域（归一化坐标）
   * @param gap 区域间距（像素，默认 10）
   * @returns 合并后的 Blob
   */
  static async extractHorizontalMergedRegion(
    source: string | File | Blob,
    leftRegion: { x: number; y: number; w: number; h: number },
    rightRegion: { x: number; y: number; w: number; h: number },
    gap: number = 10
  ): Promise<Blob> {
    const img = await this.loadImage(source);

    // 转换归一化坐标到像素坐标
    const leftSlice = {
      x: leftRegion.x * img.naturalWidth,
      y: leftRegion.y * img.naturalHeight,
      w: leftRegion.w * img.naturalWidth,
      h: leftRegion.h * img.naturalHeight,
    };

    const rightSlice = {
      x: rightRegion.x * img.naturalWidth,
      y: rightRegion.y * img.naturalHeight,
      w: rightRegion.w * img.naturalWidth,
      h: rightRegion.h * img.naturalHeight,
    };

    // 计算合并后的尺寸（水平拼接）
    const totalWidth = leftSlice.w + gap + rightSlice.w;
    const maxHeight = Math.max(leftSlice.h, rightSlice.h);

    // 创建合并画布
    const canvas = document.createElement('canvas');
    canvas.width = totalWidth;
    canvas.height = maxHeight;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Failed to get 2D context');

    // 填充白色背景
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, totalWidth, maxHeight);

    // 绘制左侧区域（顶部对齐）
    const leftOffsetY = (maxHeight - leftSlice.h) / 2;
    ctx.drawImage(
      img,
      leftSlice.x, leftSlice.y, leftSlice.w, leftSlice.h,
      0, leftOffsetY, leftSlice.w, leftSlice.h
    );

    // 绘制右侧区域（顶部对齐）
    const rightOffsetY = (maxHeight - rightSlice.h) / 2;
    ctx.drawImage(
      img,
      rightSlice.x, rightSlice.y, rightSlice.w, rightSlice.h,
      leftSlice.w + gap, rightOffsetY, rightSlice.w, rightSlice.h
    );

    return new Promise((resolve) => {
      canvas.toBlob((b) => resolve(b!), 'image/jpeg', 0.95);
    });
  }

  /**
   * 从同一图片中垂直合并两个区域（用于跨栏题目合并）
   * 左右两栏的题目应该垂直拼接，而不是水平拼接
   * @param source 图片源
   * @param leftRegion 左侧区域（归一化坐标）
   * @param rightRegion 右侧区域（归一化坐标）
   * @param gap 区域间距（像素，默认 10）
   * @returns 合并后的 Blob
   */
  static async extractVerticalMergedRegion(
    source: string | File | Blob,
    leftRegion: { x: number; y: number; w: number; h: number },
    rightRegion: { x: number; y: number; w: number; h: number },
    gap: number = 0
  ): Promise<Blob> {
    const img = await this.loadImage(source);

    // 转换归一化坐标到像素坐标
    const leftSlice = {
      x: leftRegion.x * img.naturalWidth,
      y: leftRegion.y * img.naturalHeight,
      w: leftRegion.w * img.naturalWidth,
      h: leftRegion.h * img.naturalHeight,
    };

    const rightSlice = {
      x: rightRegion.x * img.naturalWidth,
      y: rightRegion.y * img.naturalHeight,
      w: rightRegion.w * img.naturalWidth,
      h: rightRegion.h * img.naturalHeight,
    };

    // 计算合并后的尺寸（垂直拼接）
    const totalHeight = leftSlice.h + gap + rightSlice.h;
    const maxWidth = Math.max(leftSlice.w, rightSlice.w);

    // 创建合并画布
    const canvas = document.createElement('canvas');
    canvas.width = maxWidth;
    canvas.height = totalHeight;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Failed to get 2D context');

    // 填充白色背景
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, maxWidth, totalHeight);

    // 绘制左侧区域（上半部分，居中对齐）
    const leftOffsetX = (maxWidth - leftSlice.w) / 2;
    ctx.drawImage(
      img,
      leftSlice.x, leftSlice.y, leftSlice.w, leftSlice.h,
      leftOffsetX, 0, leftSlice.w, leftSlice.h
    );

    // 绘制右侧区域（下半部分，居中对齐）
    const rightOffsetX = (maxWidth - rightSlice.w) / 2;
    ctx.drawImage(
      img,
      rightSlice.x, rightSlice.y, rightSlice.w, rightSlice.h,
      rightOffsetX, leftSlice.h + gap, rightSlice.w, rightSlice.h
    );

    return new Promise((resolve) => {
      canvas.toBlob((b) => resolve(b!), 'image/jpeg', 0.95);
    });
  }
}
