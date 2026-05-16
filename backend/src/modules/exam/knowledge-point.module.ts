import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { KnowledgePointController } from './knowledge-point.controller';
import { KnowledgePointService } from './knowledge-point.service';
import {
  KnowledgePoint,
  KnowledgePointSchema,
} from './schemas/knowledge-point.schema';
import { Exam, ExamSchema } from './schemas/exam.schema';
import { LLMModule } from '../llm/llm.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: KnowledgePoint.name, schema: KnowledgePointSchema },
      { name: Exam.name, schema: ExamSchema },
    ]),
    LLMModule,
  ],
  controllers: [KnowledgePointController],
  providers: [KnowledgePointService],
  exports: [KnowledgePointService],
})
export class KnowledgePointModule {}
