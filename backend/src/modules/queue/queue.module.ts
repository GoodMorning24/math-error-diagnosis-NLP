import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule, ConfigService } from '@nestjs/config';

@Module({
  imports: [
    BullModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => ({
        connection: {
          host: configService.get('REDIS_HOST', 'localhost'),
          port: configService.get('REDIS_PORT', 6379),
          db: configService.get<number>('REDIS_DB', 0),
          password: configService.get<string>('REDIS_PASSWORD'),
          // 连接稳定性优化
          maxRetriesPerRequest: 5, // 增加重试次数（默认3）
          retryStrategy: (times: number) => {
            const delay = Math.min(times * 100, 3000); // 指数退避，最大3秒
            return delay;
          },
          enableReadyCheck: true, // 等待Redis就绪
          enableOfflineQueue: true, // 离线时缓存命令
          lazyConnect: false, // 立即连接
          keepAlive: 30000, // 30秒保持连接
          connectTimeout: 30000, // 30秒连接超时
        },
      }),
      inject: [ConfigService],
    }),
    BullModule.registerQueueAsync({
      name: 'grading',
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => ({
        prefix: configService.get<string>('REDIS_NAME', 'bull'),
      }),
      inject: [ConfigService],
    }),
  ],
  exports: [BullModule],
})
export class QueueModule {}
