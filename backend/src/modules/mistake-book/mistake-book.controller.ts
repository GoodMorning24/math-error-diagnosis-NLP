import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  Put,
  Res,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { MistakeBookService } from './mistake-book.service';
import { StrategyEngineService } from './strategy-engine.service';
import { InterventionService } from './intervention.service';
import { PrintService } from './print.service';
import {
  CreateMistakeFromCameraDto,
  CreateMistakeFromSystemDto,
} from './dto/create-mistake.dto';
import { RecommendFromMistakesDto } from './dto/recommendation.dto';
import {
  AssessStrategyDto,
  AssignInterventionDto,
  CheckInHabitDto,
} from './dto/strategy.dto';
import {
  InterventionType,
  IssueTag,
} from './schemas/student-habit-intervention.schema';

@ApiTags('Mistake Book')
@Controller('mistake-book')
export class MistakeBookController {
  constructor(
    private readonly mistakeBookService: MistakeBookService,
    private readonly strategyEngine: StrategyEngineService,
    private readonly interventionService: InterventionService,
    private readonly printService: PrintService,
  ) {}

  // --- Phase 1 New Endpoints ---

  @Post('ingest/camera')
  async ingestFromCamera(@Body() dto: CreateMistakeFromCameraDto) {
    return this.mistakeBookService.ingestFromCamera(dto);
  }

  @Post('ingest/system')
  async ingestFromSystem(@Body() dto: CreateMistakeFromSystemDto) {
    return this.mistakeBookService.ingestFromSystem(dto);
  }

  // --- Phase 3 Strategy Endpoints ---

  @Post('student/strategy/assess')
  async assessStrategy(@Body() dto: AssessStrategyDto) {
    return this.strategyEngine.assessTargetFeasibility(
      dto.studentId,
      dto.targetScore,
      new Date(dto.deadline),
      dto.dailyStudyHours,
    );
  }

  @Post('student/strategy/tradeoff')
  async generateTradeOff(@Body('studentId') studentId: string) {
    return this.strategyEngine.generateStrategicTradeOff(studentId);
  }

  @Get('student/plan/macro/:studentId')
  async getMacroPlan(@Param('studentId') studentId: string) {
    return this.strategyEngine.generateMacroPlan(studentId);
  }

  // --- Phase 4 Intervention Endpoints ---

  @Post('student/habit/assign')
  async assignIntervention(@Body() dto: AssignInterventionDto) {
    return this.interventionService.assignIntervention(
      dto.studentId,
      dto.type as InterventionType,
      dto.issueTag as IssueTag,
    );
  }

  @Post('student/habit/checkin')
  async checkInHabit(@Body() dto: CheckInHabitDto) {
    return this.interventionService.checkIn(dto.interventionId, dto.status);
  }

  @Get('student/habit/evaluate/:studentId')
  async evaluateHabits(@Param('studentId') studentId: string) {
    return this.interventionService.evaluateAndCoach(studentId);
  }

  // --- Phase 4.5 Reflection Endpoint ---

  @Post('reflection')
  async addReflection(
    @Body() body: { mistakeId: string; content: string; version: number },
  ) {
    return this.mistakeBookService.addReflection(
      body.mistakeId,
      body.content,
      body.version,
    );
  }

  // --- Phase 5 Print Endpoints ---

  @Post('print/workbook')
  async downloadWorkbook(
    @Body('studentId') studentId: string,
    @Body('mistakeIds') mistakeIds: string[],
    @Res() res: Response,
  ) {
    const buffer = await this.printService.generateWorkbookPDF(
      studentId,
      mistakeIds,
    );
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="workbook.pdf"',
      'Content-Length': buffer.length,
    });
    res.end(buffer);
  }

  @Post('print/solution')
  async downloadSolutionKey(
    @Body('studentId') studentId: string,
    @Body('mistakeIds') mistakeIds: string[],
    @Res() res: Response,
  ) {
    const buffer = await this.printService.generateSolutionKeyPDF(
      studentId,
      mistakeIds,
    );
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="solution_key.pdf"',
      'Content-Length': buffer.length,
    });
    res.end(buffer);
  }

  @Post('print/plan')
  async downloadPlan(
    @Body('studentId') studentId: string,
    @Res() res: Response,
  ) {
    const buffer = await this.printService.generatePlanPDF(studentId);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="study_plan.pdf"',
      'Content-Length': buffer.length,
    });
    res.end(buffer);
  }

  // --- Existing Endpoints (Compatible) ---

  @Post('mistakes')
  async createMistake(@Body() data: any) {
    return this.mistakeBookService.createMistake(data);
  }

  @Get('mistakes/:studentId')
  async getStudentMistakes(@Param('studentId') studentId: string) {
    return this.mistakeBookService.findByStudent(studentId);
  }

  @Post('plan/generate')
  async generatePlan(@Body('studentId') studentId: string) {
    return this.mistakeBookService.generateDailyPlan(studentId);
  }

  @Put('review/submit')
  async submitReview(
    @Body('mistakeId') mistakeId: string,
    @Body('mistakeId') mistakeId2: string, // Fix duplicate param name if simpler replace
    @Body('result') result: 'FORGOT' | 'HARD' | 'GOOD' | 'EASY',
  ) {
    return this.mistakeBookService.submitReview(
      mistakeId || mistakeId2,
      result,
    );
  }

  // --- Recommendation Endpoint ---

  @Post('recommend/similar-problems')
  @ApiOperation({
    summary: '基于错题推荐相似题目',
    description: '根据学生的错题记录，使用 AI 生成相似的练习题，帮助巩固知识点',
  })
  @ApiResponse({
    status: 200,
    description: '推荐成功',
    type: 'SimilarProblemRecommendation[]',
  })
  async recommendFromMistakes(@Body() dto: RecommendFromMistakesDto) {
    return this.mistakeBookService.recommendFromMistakes(dto);
  }
}
