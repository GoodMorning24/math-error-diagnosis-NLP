import { Controller, Get, Param, NotFoundException } from '@nestjs/common';
import { AnalysisService } from './analysis.service';

@Controller('analysis')
export class AnalysisController {
  constructor(private readonly analysisService: AnalysisService) {}

  @Get('progress/:studentAnswerId')
  async getProgress(@Param('studentAnswerId') studentAnswerId: string) {
    const progress = await this.analysisService.getProgress(studentAnswerId);
    if (!progress) {
      throw new NotFoundException('进度记录未找到');
    }
    return progress;
  }

  @Get('results/:studentAnswerId')
  async getResults(@Param('studentAnswerId') studentAnswerId: string) {
    const results = await this.analysisService.getResults(studentAnswerId);
    if (!results) {
      throw new NotFoundException('答卷未找到');
    }
    return results;
  }
}
