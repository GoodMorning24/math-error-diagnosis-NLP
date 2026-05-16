import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ExamController } from './exam.controller';
import { ExamService } from './exam.service';
import { ExamAnalysisService } from './exam-analysis.service';
import { BankQuestionController } from './bank-question.controller';
import { BankQuestionService } from './bank-question.service';
import { Exam, ExamSchema } from './schemas/exam.schema';
import {
  KnowledgePoint,
  KnowledgePointSchema,
} from './schemas/knowledge-point.schema';
import {
  QuestionSolution,
  QuestionSolutionSchema,
} from './schemas/question-solution.schema';
import {
  BankQuestion,
  BankQuestionSchema,
} from './schemas/bank-question.schema';
import {
  ExamAnalysis,
  ExamAnalysisSchema,
} from './schemas/exam-analysis.schema';
import { BatchTask, BatchTaskSchema } from './schemas/batch-task.schema';
import { BatchTaskProcessor } from './batch-task.processor';
import { LLMModule } from '../llm/llm.module';
import { LLMConfigModule } from '../llm/llm-config.module';
import { BullModule } from '@nestjs/bullmq';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Exam.name, schema: ExamSchema },
      { name: KnowledgePoint.name, schema: KnowledgePointSchema },
      { name: QuestionSolution.name, schema: QuestionSolutionSchema },
      { name: BankQuestion.name, schema: BankQuestionSchema },
      { name: BatchTask.name, schema: BatchTaskSchema },
      { name: ExamAnalysis.name, schema: ExamAnalysisSchema },
    ]),
    BullModule.registerQueue({
      name: 'batch-task',
      defaultJobOptions: {
        removeOnComplete: true,
        attempts: 1, // Don't auto-retry long AI tasks to avoid costs
      },
    }),
    LLMModule,
    LLMConfigModule,
  ],
  controllers: [ExamController, BankQuestionController],
  providers: [
    ExamService,
    BankQuestionService,
    BatchTaskProcessor,
    ExamAnalysisService,
  ],
})
export class ExamModule {}
