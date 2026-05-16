import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { StatisticsController } from './statistics.controller';
import { StatisticsService } from './statistics.service';
import {
  StudentAnswer,
  StudentAnswerSchema,
} from '../grading/schemas/student-answer.schema';
import { Exam, ExamSchema } from '../exam/schemas/exam.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: StudentAnswer.name, schema: StudentAnswerSchema },
      { name: Exam.name, schema: ExamSchema },
    ]),
  ],
  controllers: [StatisticsController],
  providers: [StatisticsService],
})
export class StatisticsModule {}
