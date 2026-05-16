import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AliyunOcrController } from './aliyun-ocr.controller';
import { AliyunOcrService } from './aliyun-ocr.service';
import { AliyunOcrProvider } from './aliyun-ocr.provider';

/**
 * 阿里云 OCR 模块
 */
@Module({
  imports: [ConfigModule],
  controllers: [AliyunOcrController],
  providers: [AliyunOcrService, AliyunOcrProvider],
  exports: [AliyunOcrService],
})
export class AliyunOcrModule {}
