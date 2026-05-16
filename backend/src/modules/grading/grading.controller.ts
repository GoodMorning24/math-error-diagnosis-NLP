import { Controller, Get, Post, Body, Query, Param } from '@nestjs/common';
import { GradingService } from './grading.service';

@Controller('grading')
export class GradingController {
  constructor(private readonly gradingService: GradingService) {}

  @Post('start')
  async startGradingTask(
    @Body()
    body: {
      answerId: string;
      questionIds: string[];
      providers: { name: string; model: string }[];
      iterations?: number;
    },
  ) {
    return this.gradingService.startGradingTask(body);
  }

  @Post('batch-start')
  async startBatchGrading(
    @Body()
    body: {
      examId: string;
      studentAnswerIds: string[];
      providers: { name: string; model: string }[];
      iterations?: number;
    },
  ) {
    return this.gradingService.startBatchGrading(body);
  }

  @Get('batch-status/:id')
  async getBatchStatus(@Param('id') id: string) {
    return this.gradingService.getBatchStatus(id);
  }

  @Get('active-batches')
  async getActiveBatches() {
    return this.gradingService.getActiveBatches();
  }

  @Post('clear-queue')
  async clearGradingQueue(
    @Body() body: { examId?: string; studentAnswerId?: string; model?: string },
  ) {
    return this.gradingService.clearQueueBy(body);
  }

  @Post('clear-results')
  async clearGradingResults(@Body() body: { answerId: string }) {
    return this.gradingService.clearGradingResults(body.answerId);
  }

  @Post('re-grade')
  async reGradeQuestion(
    @Body()
    body: {
      answerId: string;
      questionId: string;
      provider: string;
      model: string;
    },
  ) {
    return this.gradingService.reGradeQuestion(body);
  }
}
