import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { GradingService } from './grading.service';
import { GradingProcessor } from './grading.processor';
import { StudentAnalysisService } from './student-analysis.service';
import { PythonAnalysisClientService } from './python-analysis-client.service';
import {
  StudentAnswer,
  StudentAnswerSchema,
} from './schemas/student-answer.schema';
import { Student, StudentSchema } from './schemas/student.schema';
import {
  GradingBatch,
  GradingBatchSchema,
} from './schemas/grading-batch.schema';
import {
  StudentReport,
  StudentReportSchema,
} from './schemas/student-report.schema';
import { Exam, ExamSchema } from '../exam/schemas/exam.schema';
import {
  KnowledgePoint,
  KnowledgePointSchema,
} from '../exam/schemas/knowledge-point.schema';
import {
  AnalysisProgress,
  AnalysisProgressSchema,
} from '../analysis/schemas/analysis-progress.schema';
import {
  StudentMistake,
  StudentMistakeSchema,
} from '../mistake-book/schemas/student-mistake.schema';
import { LLMModule } from '../llm/llm.module';
import { QueueModule } from '../queue/queue.module';

import { StudentAnswersController } from './student-answers.controller';
import { StudentsController } from './students.controller';
import { GradingController } from './grading.controller';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: StudentAnswer.name, schema: StudentAnswerSchema },
      { name: Student.name, schema: StudentSchema },
      { name: GradingBatch.name, schema: GradingBatchSchema },
      { name: StudentReport.name, schema: StudentReportSchema },
      { name: Exam.name, schema: ExamSchema },
      { name: KnowledgePoint.name, schema: KnowledgePointSchema },
      { name: AnalysisProgress.name, schema: AnalysisProgressSchema },
      { name: StudentMistake.name, schema: StudentMistakeSchema },
    ]),
    LLMModule,
    QueueModule,
  ],
  providers: [GradingService, GradingProcessor, StudentAnalysisService, PythonAnalysisClientService],
  controllers: [
    GradingController,
    StudentAnswersController,
    StudentsController,
  ],
  exports: [GradingService, StudentAnalysisService],
})
export class GradingModule {}
