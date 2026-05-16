import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { readFileSync } from 'fs';
import * as crypto from 'crypto';
import * as sharp from 'sharp';
import axios, { AxiosInstance } from 'axios';

// 阿里云 OCR API 图片尺寸限制
const MAX_IMAGE_SIZE = 8192;
const MIN_IMAGE_SIZE = 5;

/**
 * 阿里云 OCR RecognizeEduPaperCut API 请求参数
 */
export interface RecognizePaperCutRequest {
  /** 图片 URL (与 body 二选一) */
  url?: string;
  /** 图片二进制数据 (与 url 二选一) */
  body?: Buffer;
  /** 切题类型: question-题目, answer-答案 */
  cutType: 'question' | 'answer';
  /** 图片类型: scan-扫描图, photo-实拍图 */
  imageType: 'scan' | 'photo';
  /** 年级学科 (可选) */
  subject?: string;
  /** 是否输出原图坐标信息 */
  outputOricoord?: boolean;
}

/**
 * 阿里云 OCR API 响应 - Data 字段
 */
export interface AliyunOcrData {
  page_list: Array<{
    page_id: number;
    doc_index: number;
    angle: number;
    height: number;
    width: number;
    orgHeight: number;
    orgWidth: number;
    subject_list: Array<{
      ids: string[];
      is_multipage: boolean;
      text: string;
      prism_wordsInfo: Array<{
        angle: number;
        height: number;
        width: number;
        pos: Array<{ x: number; y: number }>;
        word: string;
      }>;
      content_list_info: Array<{
        doc_index: number;
        pos: Array<{ x: number; y: number }>;
      }>;
    }>;
  }>;
}

/**
 * 阿里云 OCR API 响应
 */
export interface RecognizePaperCutResponse {
  RequestId: string;
  Data: string; // JSON 字符串，需要解析为 AliyunOcrData
  Code?: string;
  Message?: string;
}

/**
 * 阿里云 OCR Provider
 * 实现 RPC 签名逻辑并调用 RecognizeEduPaperCut API
 */
@Injectable()
export class AliyunOcrProvider {
  private readonly logger = new Logger(AliyunOcrProvider.name);
  private readonly axiosInstance: AxiosInstance;
  private readonly accessKeyId: string;
  private readonly accessKeySecret: string;
  private readonly regionId: string;
  private readonly endpoint: string;

  constructor(private configService: ConfigService) {
    // 优先使用 OCR 专用凭证，降级使用通用阿里云凭证
    this.accessKeyId =
      this.configService.get<string>('ALIYUN_OCR_ACCESS_KEY_ID') ||
      this.configService.get<string>('ALI_ACCESS_KEY_ID') ||
      '';
    this.accessKeySecret =
      this.configService.get<string>('ALIYUN_OCR_ACCESS_KEY_SECRET') ||
      this.configService.get<string>('ALI_ACCESS_KEY_SECRET') ||
      '';
    this.regionId =
      this.configService.get<string>('ALIYUN_OCR_REGION_ID') || 'cn-hangzhou';
    this.endpoint =
      this.configService.get<string>('ALIYUN_OCR_ENDPOINT') ||
      'ocr-api.cn-hangzhou.aliyuncs.com';

    this.axiosInstance = axios.create({
      timeout: 60000,
      httpsAgent: undefined, // 让 Node.js 自动处理 HTTPS
    });

    if (!this.accessKeyId || !this.accessKeySecret) {
      this.logger.warn(
        '阿里云 OCR 凭证未配置，请设置 ALI_ACCESS_KEY_ID 和 ALI_ACCESS_KEY_SECRET',
      );
    } else {
      this.logger.log(
        `阿里云 OCR 凭证已加载 (AccessKeyID: ${this.accessKeyId.substring(0, 8)}...), 端点: ${this.endpoint}`,
      );
    }
  }

  /**
   * 调用 RecognizeEduPaperCut API (URL 方式)
   */
  async recognizeByUrl(
    request: RecognizePaperCutRequest,
  ): Promise<RecognizePaperCutResponse> {
    if (!request.url) {
      throw new Error('url 参数必须提供');
    }

    const params = {
      Action: 'RecognizeEduPaperCut',
      Version: '2021-07-07',
      Format: 'JSON',
      AccessKeyId: this.accessKeyId,
      SignatureMethod: 'HMAC-SHA1',
      SignatureVersion: '1.0',
      SignatureNonce: this.generateNonce(),
      Timestamp: this.getTimestamp(),
      Url: request.url,
      CutType: request.cutType,
      ImageType: request.imageType,
      ...(request.subject && { Subject: request.subject }),
      ...(request.outputOricoord !== undefined && {
        OutputOricoord: request.outputOricoord,
      }),
    };

    const queryString = this.signRPC('GET', params);
    const url = `https://${this.endpoint}/?${queryString}`;

    this.logger.log(
      `Calling Aliyun OCR RecognizePaperCut (URL): ${request.url}`,
    );
    this.logger.debug(
      `Request URL: https://${this.endpoint}/?${queryString.substring(0, 200)}...`,
    );

    try {
      const response = await this.axiosInstance.get<RecognizePaperCutResponse>(
        url,
        {
          headers: {
            Accept: 'application/json',
          },
        },
      );

      this.logger.log(
        `Aliyun OCR response: Code=${response.data.Code || '200'}`,
      );
      return response.data;
    } catch (error: any) {
      this.handleRequestError(error);
      throw error;
    }
  }

  /**
   * 调用 RecognizeEduPaperCut API (文件方式)
   */
  async recognizeByFile(
    request: RecognizePaperCutRequest,
  ): Promise<RecognizePaperCutResponse> {
    if (!request.body) {
      throw new Error('body 参数必须提供');
    }

    const params = {
      Action: 'RecognizeEduPaperCut',
      Version: '2021-07-07',
      Format: 'JSON',
      AccessKeyId: this.accessKeyId,
      SignatureMethod: 'HMAC-SHA1',
      SignatureVersion: '1.0',
      SignatureNonce: this.generateNonce(),
      Timestamp: this.getTimestamp(),
      CutType: request.cutType,
      ImageType: request.imageType,
      ...(request.subject && { Subject: request.subject }),
      ...(request.outputOricoord !== undefined && {
        OutputOricoord: request.outputOricoord,
      }),
    };

    const queryString = this.signRPC('POST', params);
    const url = `https://${this.endpoint}/?${queryString}`;

    this.logger.log(
      `Calling Aliyun OCR RecognizePaperCut (File): ${(request.body.length / 1024).toFixed(2)} KB`,
    );

    try {
      const response = await this.axiosInstance.post<RecognizePaperCutResponse>(
        url,
        request.body,
        {
          headers: {
            'Content-Type': 'application/octet-stream',
            Accept: 'application/json',
          },
        },
      );

      this.logger.log(
        `Aliyun OCR response: Code=${response.data.Code || '200'}`,
      );
      return response.data;
    } catch (error: any) {
      this.handleRequestError(error);
      throw error;
    }
  }

  /**
   * 生成 RPC 签名
   * 参考：阿里云 RPC 签名规范
   */
  private signRPC(method: 'GET' | 'POST', params: Record<string, any>): string {
    // 参数按字典序排序
    const sortedKeys = Object.keys(params).sort();
    const queryParts: string[] = [];

    sortedKeys.forEach((key) => {
      const value = params[key];
      if (value !== undefined && value !== null) {
        queryParts.push(
          `${this.percentEncode(key)}=${this.percentEncode(String(value))}`,
        );
      }
    });

    const query = queryParts.join('&');

    // 构造待签名字符串
    const stringToSign = `${method}&${this.percentEncode('/')}&${this.percentEncode(query)}`;

    // 计算 HMAC-SHA1 签名
    const signature = crypto
      .createHmac('sha1', this.accessKeySecret + '&')
      .update(stringToSign)
      .digest('base64');

    return `${query}&Signature=${this.percentEncode(signature)}`;
  }

  /**
   * URL 编码 (RFC 3986)
   */
  private percentEncode(str: string): string {
    return encodeURIComponent(str)
      .replace(/!/g, '%21')
      .replace(/'/g, '%27')
      .replace(/\*/g, '%2A')
      .replace(/\(/g, '%28')
      .replace(/\)/g, '%29');
  }

  /**
   * 生成随机数（用于签名防重放）
   */
  private generateNonce(): string {
    return Math.random().toString(36).substring(2, 15) + Date.now();
  }

  /**
   * 获取 ISO 8601 时间戳
   */
  private getTimestamp(): string {
    return new Date().toISOString();
  }

  /**
   * 处理请求错误
   */
  private handleRequestError(error: any): void {
    if (error.response) {
      this.logger.error(
        `Aliyun OCR request failed: ${error.response.status} - ${JSON.stringify(error.response.data)}`,
      );
    } else if (error.request) {
      this.logger.error(`Aliyun OCR network error: ${error.message}`);
    } else {
      this.logger.error(`Aliyun OCR config error: ${error.message}`);
    }
  }
}
