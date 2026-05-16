import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AnalysisController } from './analysis.controller';
import { AnalysisService } from './analysis.service';
import {
  AnalysisProgress,
  AnalysisProgressSchema,
} from './schemas/analysis-progress.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: AnalysisProgress.name, schema: AnalysisProgressSchema },
    ]),
  ],
  controllers: [AnalysisController],
  providers: [AnalysisService],
  exports: [AnalysisService],
})
export class AnalysisModule {}
