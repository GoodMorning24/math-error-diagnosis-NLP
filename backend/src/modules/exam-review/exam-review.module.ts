import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ExamReviewController } from './exam-review.controller';
import { ExamReviewService } from './exam-review.service';
import { AnalysisMergeService } from './analysis-merge.service';
import { ExamReview, ExamReviewSchema } from './schemas/exam-review.schema';
import { LLMModule } from '../llm/llm.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ExamReview.name, schema: ExamReviewSchema },
    ]),
    LLMModule,
  ],
  controllers: [ExamReviewController],
  providers: [ExamReviewService, AnalysisMergeService],
  exports: [ExamReviewService, AnalysisMergeService],
})
export class ExamReviewModule {}
