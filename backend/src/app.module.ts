import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ExamModule } from './modules/exam/exam.module';
import { KnowledgePointModule } from './modules/exam/knowledge-point.module';
import { GradingModule } from './modules/grading/grading.module';
import { LLMModule } from './modules/llm/llm.module';
import { LLMConfigModule } from './modules/llm/llm-config.module';
import { QueueModule } from './modules/queue/queue.module';
import { StatisticsModule } from './modules/statistics/statistics.module';
import { SharedModule } from './shared/shared.module';
import { EduTutorModule } from './modules/edututor/edututor.module';
import { AliyunOcrModule } from './modules/aliyun-ocr/aliyun-ocr.module';
import { QuestionPatternModule } from './modules/question-pattern/question-pattern.module';
import { ErrorAnalysisModule } from './modules/error-analysis/error-analysis.module';
import { MistakeBookModule } from './modules/mistake-book/mistake-book.module';
import { LangGraphModule } from './modules/langgraph/langgraph.module';
import { ExamReviewModule } from './modules/exam-review/exam-review.module';
import { AnalysisModule } from './modules/analysis/analysis.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => ({
        uri: configService.get<string>('MONGODB_URI'),
        // 优化远程数据库连接配置
        connectionFactory: (connection) => {
          // 监控连接事件
          connection.on('connected', () => {
            console.log('✓ MongoDB connected');
          });
          connection.on('disconnected', () => {
            console.log('✗ MongoDB disconnected');
          });
          connection.on('error', (err) => {
            console.error('MongoDB error:', err);
          });
          return connection;
        },
      }),
      inject: [ConfigService],
    }),
    SharedModule,
    ExamModule,
    KnowledgePointModule,
    GradingModule,
    LLMModule,
    LLMConfigModule,
    QueueModule,
    StatisticsModule,
    EduTutorModule,
    AliyunOcrModule,
    QuestionPatternModule,
    ErrorAnalysisModule,
    MistakeBookModule,
    LangGraphModule,
    ExamReviewModule,
    AnalysisModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
