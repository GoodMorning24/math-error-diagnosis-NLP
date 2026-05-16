import { Module } from '@nestjs/common';
import { ErrorAnalysisService } from './error-analysis.service';
import { ErrorAnalysisController } from './error-analysis.controller';

@Module({
  controllers: [ErrorAnalysisController],
  providers: [ErrorAnalysisService],
})
export class ErrorAnalysisModule {}
