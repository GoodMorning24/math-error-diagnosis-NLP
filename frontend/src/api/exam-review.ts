import axios from 'axios';
import type { ExamReview, ExamReviewSlice } from '@/types/exam-review';

const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001';
const API_PREFIX = '/api';

export const examReviewApi = {
  // --- CRUD ---
  async create(data: {
    name: string;
    subject: string;
    grade: string;
    examDate?: string;
  }): Promise<ExamReview> {
    const res = await axios.post(`${BASE_URL}${API_PREFIX}/exam-review`, data);
    return res.data;
  },

  async findAll(page: number = 1, limit: number = 20): Promise<{
    data: ExamReview[];
    total: number;
    page: number;
    limit: number;
  }> {
    const res = await axios.get(`${BASE_URL}${API_PREFIX}/exam-review`, {
      params: { page, limit },
    });
    return res.data;
  },

  async findOne(id: string, lean: boolean = false): Promise<ExamReview> {
    const url = lean
      ? `${BASE_URL}${API_PREFIX}/exam-review/${id}?lean=true`
      : `${BASE_URL}${API_PREFIX}/exam-review/${id}`;
    const res = await axios.get(url);
    return res.data;
  },

  /**
   * 获取单个切片的完整内容（包括 imageUrl 和 markdown）
   */
  async findSlice(id: string, sliceId: string): Promise<{ slice: ExamReviewSlice; review: { id: string; name: string; subject: string } }> {
    const res = await axios.get(`${BASE_URL}${API_PREFIX}/exam-review/${id}/slices/${sliceId}`);
    return res.data;
  },

  async update(id: string, data: Partial<ExamReview>): Promise<ExamReview> {
    const res = await axios.put(`${BASE_URL}${API_PREFIX}/exam-review/${id}`, data);
    return res.data;
  },

  async remove(id: string): Promise<void> {
    await axios.delete(`${BASE_URL}${API_PREFIX}/exam-review/${id}`);
  },

  // --- File Upload ---
  async uploadFile(
    file: File,
    reviewId?: string,
  ): Promise<{ url: string; width: number; height: number; reviewId?: string; imageId?: string }> {
    const formData = new FormData();
    formData.append('file', file);
    if (reviewId) {
      formData.append('reviewId', reviewId);
    }
    const res = await axios.post(`${BASE_URL}${API_PREFIX}/exam-review/upload`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },

  // --- Images ---
  async addImages(id: string, data: {
    urls: string[];
    widths: number[];
    heights: number[];
  }): Promise<ExamReview> {
    const res = await axios.post(`${BASE_URL}${API_PREFIX}/exam-review/${id}/images`, data);
    return res.data;
  },

  async removeImage(id: string, imageId: string): Promise<ExamReview> {
    const res = await axios.delete(`${BASE_URL}${API_PREFIX}/exam-review/${id}/images/${imageId}`);
    return res.data;
  },

  async reorderImages(id: string, imageIds: string[]): Promise<ExamReview> {
    const res = await axios.put(`${BASE_URL}${API_PREFIX}/exam-review/${id}/images/reorder`, { imageIds });
    return res.data;
  },

  // --- Slices ---
  async saveSlices(id: string, data: {
    slices: Array<{
      id: string;
      imageUrl: string;
      sourceImageIds: string[];
      bbox?: { x: number; y: number };
      isCrossPage: boolean;
      crossPageInfo?: {
        pageIndices: number[];
        regions: { x: number; y: number }[];
      };
    }>;
  }): Promise<ExamReview> {
    const res = await axios.post(`${BASE_URL}${API_PREFIX}/exam-review/${id}/slices`, data);
    return res.data;
  },

  // --- Recognition ---
  async recognize(id: string, data: {
    slices: Array<{ id: string; imageData: string }>;
  }): Promise<ExamReview> {
    const res = await axios.post(`${BASE_URL}${API_PREFIX}/exam-review/${id}/recognize`, data);
    return res.data;
  },

  /**
   * 流式识别切片内容
   * @param id 试卷ID
   * @param data 切片数据
   * @param onChunk 收到流式数据块的回调
   * @returns Promise<ExamReview>
   */
  async recognizeStream(
    id: string,
    data: { slices: Array<{ id: string; imageData: string }> },
    onChunk: (chunk: string) => void,
  ): Promise<ExamReview> {
    const response = await fetch(`${BASE_URL}${API_PREFIX}/exam-review/${id}/recognize/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error('No response body');
    }

    const decoder = new TextDecoder();
    let result: ExamReview | null = null;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const text = decoder.decode(value, { stream: true });
      const lines = text.split('\n');

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const json = JSON.parse(line.slice(6));
            if (json.chunk) {
              onChunk(json.chunk);
            }
            if (json.done && json.reviewId) {
              // Fetch the final result
              result = await this.findOne(json.reviewId);
            }
          } catch {
            // Ignore parse errors
          }
        }
      }
    }

    if (!result) {
      throw new Error('No result received from stream');
    }

    return result;
  },

  async updateMarkdown(id: string, data: {
    fullMarkdown?: string;
    questionMarkdowns?: Array<{
      sliceId: string;
      markdown: string;
      editedMarkdown?: string;
    }>;
  }): Promise<ExamReview> {
    const res = await axios.put(`${BASE_URL}${API_PREFIX}/exam-review/${id}/markdown`, data);
    return res.data;
  },

  // --- Single Slice Operations ---
  /**
   * 流式识别单个切片
   * @param id 试卷ID
   * @param sliceId 切片ID
   * @param onChunk 收到流式数据块的回调
   * @param signal 可选的 AbortSignal 用于中断请求
   * @returns Promise<ExamReviewSlice>
   */
  async recognizeSliceStream(
    id: string,
    sliceId: string,
    onChunk: (chunk: string) => void,
    signal?: AbortSignal,
  ): Promise<ExamReviewSlice> {
    console.log('[API] recognizeSliceStream called', { id, sliceId });

    const response = await fetch(
      `${BASE_URL}${API_PREFIX}/exam-review/${id}/slices/${sliceId}/recognize/stream`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
      },
    );

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error('No response body');
    }

    const decoder = new TextDecoder();
    let result: ExamReviewSlice | null = null;
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      console.log('[API] Stream read', { done, hasValue: !!value });
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      // 保留最后一个不完整的行
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const json = JSON.parse(line.slice(6));
            if (json.chunk) {
              onChunk(json.chunk);
            }
            if (json.error) {
              throw new Error(json.error);
            }
            if (json.done) {
              if (json.slice) {
                result = json.slice as ExamReviewSlice;
              } else {
                // 如果没有返回 slice，创建一个基本的对象
                result = { id: sliceId, status: 'recognized' } as ExamReviewSlice;
              }
            }
          } catch {
            // 忽略解析错误
          }
        }
      }
    }

    if (!result) {
      throw new Error('No result received from stream');
    }

    return result;
  },

  /**
   * 更新单个切片
   * @param id 试卷ID
   * @param sliceId 切片ID
   * @param data 更新数据
   * @returns Promise<ExamReviewSlice>
   */
  async updateSlice(
    id: string,
    sliceId: string,
    data: Partial<ExamReviewSlice>,
  ): Promise<ExamReviewSlice> {
    const res = await axios.put(
      `${BASE_URL}${API_PREFIX}/exam-review/${id}/slices/${sliceId}`,
      data,
    );
    return res.data;
  },

  /**
   * 删除单个切片
   * @param id 试卷ID
   * @param sliceId 切片ID
   * @returns Promise<{ slices: ExamReviewSlice[] }>
   */
  async deleteSlice(id: string, sliceId: string): Promise<{ slices: ExamReviewSlice[] }> {
    const res = await axios.delete<{ slices: ExamReviewSlice[] }>(
      `${BASE_URL}${API_PREFIX}/exam-review/${id}/slices/${sliceId}`
    );
    return res.data;
  },

  /**
   * 重排序切片
   * @param id 试卷ID
   * @param sliceIds 排序后的切片ID数组
   * @returns Promise<{ slices: ExamReviewSlice[] }>
   */
  async reorderSlices(id: string, sliceIds: string[]): Promise<{ slices: ExamReviewSlice[] }> {
    const res = await axios.put<{ slices: ExamReviewSlice[] }>(
      `${BASE_URL}${API_PREFIX}/exam-review/${id}/slices/reorder`,
      { sliceIds }
    );
    return res.data;
  },

  /**
   * 确认保存切片
   * @param id 试卷ID
   * @param sliceId 切片ID
   * @returns Promise<ExamReviewSlice>
   */
  async confirmSlice(id: string, sliceId: string): Promise<ExamReviewSlice> {
    const res = await axios.post(
      `${BASE_URL}${API_PREFIX}/exam-review/${id}/slices/${sliceId}/confirm`,
    );
    return res.data;
  },

  /**
   * 取消识别
   * @param id 试卷ID
   * @param sliceId 切片ID
   * @returns Promise<void>
   */
  async cancelRecognition(id: string, sliceId: string): Promise<void> {
    await axios.post(
      `${BASE_URL}${API_PREFIX}/exam-review/${id}/slices/${sliceId}/cancel`,
    );
  },

  // --- Analysis ---
  async analyze(id: string): Promise<ExamReview> {
    const res = await axios.post(`${BASE_URL}${API_PREFIX}/exam-review/${id}/analyze`);
    return res.data;
  },

  async getAnalysis(id: string): Promise<{
    providerAnalyses: any[];
    mergedAnalysis: any[];
    confidenceScore: number;
  }> {
    const res = await axios.get(`${BASE_URL}${API_PREFIX}/exam-review/${id}/analysis`);
    return res.data;
  },

  async regenerateAnalysis(id: string): Promise<ExamReview> {
    const res = await axios.post(`${BASE_URL}${API_PREFIX}/exam-review/${id}/analyze/regenerate`);
    return res.data;
  },

  // --- Image Proxy (for CORS bypass) ---
  async getImageBlob(id: string, imageId: string): Promise<Blob> {
    const res = await axios.get(
      `${BASE_URL}${API_PREFIX}/exam-review/${id}/images/${imageId}/blob`,
      { responseType: 'blob' },
    );
    return res.data;
  },

  // --- Slice Image Upload ---
  /**
   * 上传切片图片到 OSS
   * @param id 试卷ID
   * @param blob 切片图片 Blob
   * @param sliceId 切片ID（可选）
   * @returns OSS URL
   */
  async uploadSliceImage(id: string, blob: Blob, sliceId?: string): Promise<{ url: string; sliceId?: string }> {
    const formData = new FormData();
    formData.append('file', blob, `slice_${sliceId || Date.now()}.jpg`);
    if (sliceId) {
      formData.append('sliceId', sliceId);
    }
    const res = await axios.post(
      `${BASE_URL}${API_PREFIX}/exam-review/${id}/slice-images/upload`,
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } },
    );
    return res.data;
  },
};
