import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { MistakeBookController } from './mistake-book.controller';
import { MistakeBookService } from './mistake-book.service';
import { AnalysisEngineService } from './analysis-engine.service';
import { StrategyEngineService } from './strategy-engine.service';
import { InterventionService } from './intervention.service';
import { PrintService } from './print.service';
import {
  StudentMistake,
  StudentMistakeSchema,
} from './schemas/student-mistake.schema';
import {
  StudentKnowledgeProfile,
  StudentKnowledgeProfileSchema,
} from './schemas/student-knowledge-profile.schema';
import {
  StudentStrategy,
  StudentStrategySchema,
} from './schemas/student-strategy.schema';
import {
  StudentHabitIntervention,
  StudentHabitInterventionSchema,
} from './schemas/student-habit-intervention.schema';
import {
  DailyStudyPlan,
  DailyStudyPlanSchema,
} from './schemas/daily-study-plan.schema';
import {
  DailyReviewTask,
  DailyReviewTaskSchema,
} from './schemas/review-plan.schema';
import {
  BankQuestion,
  BankQuestionSchema,
} from '../exam/schemas/bank-question.schema';
import {
  QuestionPattern,
  QuestionPatternSchema,
} from '../question-pattern/schemas/question-pattern.schema';
import { Student, StudentSchema } from '../grading/schemas/student.schema';
import { Exam, ExamSchema } from '../exam/schemas/exam.schema';
import { LLMModule } from '../llm/llm.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: StudentMistake.name, schema: StudentMistakeSchema },
      {
        name: StudentKnowledgeProfile.name,
        schema: StudentKnowledgeProfileSchema,
      },
      { name: StudentStrategy.name, schema: StudentStrategySchema },
      {
        name: StudentHabitIntervention.name,
        schema: StudentHabitInterventionSchema,
      },
      { name: DailyStudyPlan.name, schema: DailyStudyPlanSchema },
      { name: DailyReviewTask.name, schema: DailyReviewTaskSchema },
      { name: BankQuestion.name, schema: BankQuestionSchema },
      { name: QuestionPattern.name, schema: QuestionPatternSchema },
      { name: Student.name, schema: StudentSchema },
      { name: Exam.name, schema: ExamSchema },
    ]),
    LLMModule,
  ],
  controllers: [MistakeBookController],
  providers: [
    MistakeBookService,
    AnalysisEngineService,
    StrategyEngineService,
    InterventionService,
    PrintService,
  ],
  exports: [
    MistakeBookService,
    AnalysisEngineService,
    StrategyEngineService,
    InterventionService,
    PrintService,
  ],
})
export class MistakeBookModule {}
