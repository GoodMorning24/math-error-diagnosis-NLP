import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as OSS from 'ali-oss';
import * as path from 'path';

@Injectable()
export class OssService {
  private client: OSS;
  private readonly logger = new Logger(OssService.name);
  private readonly bucket: string;
  private readonly cdnUrl: string;

  constructor(private configService: ConfigService) {
    this.bucket = this.configService.get<string>('ALI_BUCKET');
    this.cdnUrl = this.configService.get<string>('ALI_CDN_URL');

    this.client = new OSS({
      region: this.configService
        .get<string>('ALI_ENDPOINT')
        .replace('.aliyuncs.com', ''), // Extract region from endpoint if needed, or use region config
      // The provided endpoint 'oss-cn-beijing.aliyuncs.com' suggests region is 'oss-cn-beijing'
      // ali-oss constructor accepts region or endpoint.
      endpoint: this.configService.get<string>('ALI_ENDPOINT'),
      accessKeyId: this.configService.get<string>('ALI_ACCESS_KEY_ID'),
      accessKeySecret: this.configService.get<string>('ALI_ACCESS_KEY_SECRET'),
      bucket: this.bucket,
      timeout: 60000, // 60s
    });
  }

  /**
   * Upload a file buffer to OSS
   * @param buffer File buffer
   * @param objectPath Full path in the bucket (e.g., 'zhaokao-exam/exampic/123/paper/test.jpg')
   */
  async upload(buffer: Buffer, objectPath: string): Promise<string> {
    try {
      const result = await this.client.put(objectPath, buffer);
      // Construct URL. If CDN URL is configured, use it.
      // The path in bucket is objectPath.
      // URL = cdnUrl + '/' + objectPath?
      // Check if cdnUrl already ends with /
      let url = this.cdnUrl;
      if (!url.endsWith('/')) url += '/';

      // Ensure objectPath doesn't start with /
      const cleanPath = objectPath.startsWith('/')
        ? objectPath.substring(1)
        : objectPath;

      return `${url}${cleanPath}`;
    } catch (error) {
      this.logger.error(`OSS Upload Error: ${error.message}`, error.stack);
      throw error;
    }
  }

  /**
   * Delete a file
   */
  async delete(objectPath: string): Promise<void> {
    try {
      await this.client.delete(objectPath);
    } catch (error) {
      this.logger.error(`OSS Delete Error: ${error.message}`);
      throw error;
    }
  }

  /**
   * Delete multiple files by prefix (simulated folder deletion)
   */
  async deleteFolder(prefix: string): Promise<void> {
    try {
      const result = await this.client.list(
        {
          prefix: prefix,
          'max-keys': 1000,
        },
        {},
      );

      if (result.objects && result.objects.length > 0) {
        const names = result.objects.map((o) => o.name);
        await this.client.deleteMulti(names);
      }
    } catch (error) {
      this.logger.error(`OSS Delete Folder Error: ${error.message}`);
    }
  }

  /**
   * Get file buffer from OSS
   */
  async getBuffer(objectPath: string): Promise<Buffer> {
    try {
      const result = await this.client.get(objectPath);
      return result.content;
    } catch (error) {
      this.logger.error(`OSS Get Error: ${error.message}`);
      throw error;
    }
  }
}
