import {
  Controller,
  Post,
  Get,
  Param,
  Body,
  UseInterceptors,
  UploadedFile,
  UploadedFiles,
  Delete,
  Put,
  Res,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Response } from 'express';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { ExamService } from './exam.service';

@Controller('exams')
export class ExamController {
  constructor(private readonly examService: ExamService) {}

  @Post('upload')
  @UseInterceptors(FileInterceptor('file'))
  async uploadFile(
    @UploadedFile() file: Express.Multer.File,
    @Body('examId') examId?: string,
  ) {
    return this.examService.processFile(file, examId);
  }

  @Post('recognize-slices')
  @UseInterceptors(FilesInterceptor('files'))
  async recognizeSlices(
    @UploadedFiles() files: Array<Express.Multer.File>,
    @Body('examId') examId?: string,
    @Body('tool') tool?: string,
    @Body('isCrossPage') isCrossPage?: string,
    @Body('pageIndices') pageIndices?: string,
  ) {
    return this.examService.recognizeSlices(
      files,
      examId,
      tool,
      isCrossPage === 'true',
      pageIndices,
    );
  }

  @Post('create-from-image')
  async createFromImage(
    @Body() body: { image: string; name: string; subject: string; grade: string },
  ) {
    const fs = require('fs');
    fs.appendFileSync('C:/Users/12923/debug-create-image.log', `[${new Date().toISOString()}] Controller reached, name=${body.name}, imageLen=${body.image?.length || 0}\n`);
    try {
      const result = await this.examService.createFromImage(body);
      fs.appendFileSync('C:/Users/12923/debug-create-image.log', `[${new Date().toISOString()}] SUCCESS\n`);
      return result;
    } catch (err: any) {
      fs.appendFileSync('C:/Users/12923/debug-create-image.log', `[${new Date().toISOString()}] ERROR: ${err?.message || err}\n${err?.stack || ''}\n`);
      throw err;
    }
  }

  @Post('re-recognize')
  async reRecognizeQuestion(@Body('imageUrl') imageUrl: string) {
    return this.examService.reRecognizeQuestion(imageUrl);
  }

  @Post('agent-stream')
  async agentStream(
    @Body() body: { prompt: string; imageUrl?: string },
    @Res() res: Response,
  ) {
    return this.examService.agentStream(body.prompt, body.imageUrl, res);
  }

  @Post()
  async create(@Body() examData: any) {
    return this.examService.create(examData);
  }

  @Put(':id')
  async update(@Param('id') id: string, @Body() examData: any) {
    return this.examService.update(id, examData);
  }

  @Get()
  async findAll() {
    return this.examService.findAll();
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.examService.findOne(id);
  }

  @Get(':id/stats')
  async getExamStats(@Param('id') id: string) {
    return this.examService.getExamStats(id);
  }

  @Get(':id/knowledge-map')
  async getKnowledgeMap(@Param('id') id: string) {
    return this.examService.getExamKnowledgeMap(id);
  }

  @Post('solve-question')
  async solveQuestion(
    @Body()
    body: {
      examId: string;
      questionNumber: number;
      questionContent: string;
      questionType?: string;
      providers?: string[];
      includeImage?: boolean;
      refresh?: boolean;
    },
  ) {
    return this.examService.solveQuestion(
      body.examId,
      body.questionNumber,
      body.questionContent,
      body.questionType,
      body.providers,
      body.includeImage,
      body.refresh,
    );
  }

  @Post('solve-question-stream')
  async solveQuestionStream(
    @Body()
    body: {
      examId: string;
      questionNumber: number;
      questionContent: string;
      provider: string;
      includeImage?: boolean;
    },
    @Res() res: Response,
  ) {
    return this.examService.solveQuestionStream(
      body.examId,
      body.questionNumber,
      body.questionContent,
      body.provider,
      body.includeImage,
      res,
    );
  }

  @Post('batch-answer')
  async batchAnswerQuestions(
    @Body()
    body: {
      questions: Array<{ id: string | number; content: string; type: string }>;
    },
  ) {
    return this.examService.batchAnswerQuestions(body.questions);
  }

  @Get(':id/questions/:number/history')
  async getSolutionHistory(
    @Param('id') id: string,
    @Param('number') number: number,
  ) {
    return this.examService.getSolutionHistory(id, Number(number));
  }

  @Delete(':id/questions/:number/solutions')
  async deleteQuestionSolutions(
    @Param('id') id: string,
    @Param('number') number: number,
  ) {
    return this.examService.deleteQuestionSolutions(id, Number(number));
  }

  @Post('solutions')
  async createSolutionRecord(
    @Body()
    body: {
      examId: string;
      questionNumber: number;
      provider: string;
      answer: string;
      reasoning?: string;
      latex?: string;
      success?: boolean;
    },
  ) {
    return this.examService.createSolutionRecord(body);
  }

  @Put('solutions/:solutionId')
  async updateSolutionRecord(
    @Param('solutionId') solutionId: string,
    @Body()
    updates: {
      answer?: string;
      reasoning?: string;
      latex?: string;
      success?: boolean;
    },
  ) {
    return this.examService.updateSolutionRecord(solutionId, updates);
  }

  @Delete('solutions/:solutionId')
  async deleteSolutionRecord(@Param('solutionId') solutionId: string) {
    return this.examService.deleteSolutionRecord(solutionId);
  }

  @Delete(':id/solutions')
  async deleteExamSolutions(@Param('id') id: string) {
    return this.examService.deleteExamSolutions(id);
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    return this.examService.remove(id);
  }

  @Get(':id/analysis')
  async getExamAnalysis(@Param('id') id: string) {
    return this.examService.getExamAnalysisOnly(id);
  }

  @Post(':id/analysis/generate')
  async generateExamAnalysis(@Param('id') id: string) {
    return this.examService.getExamAnalysis(id);
  }

  @Post(':id/analysis/regenerate')
  async regenerateExamAnalysis(@Param('id') id: string) {
    return this.examService.regenerateExamAnalysis(id);
  }

  // 难度分析端点
  @Post(':id/questions/:number/difficulty')
  async analyzeDifficulty(
    @Param('id') id: string,
    @Param('number') number: number,
    @Body() body: { provider?: string },
  ) {
    return this.examService.analyzeDifficulty(
      id,
      Number(number),
      body.provider,
    );
  }

  // 拓展信息端点
  @Get(':id/questions/:number/extension')
  async getExtensionInfo(
    @Param('id') id: string,
    @Param('number') number: number,
  ) {
    return this.examService.getExtensionInfo(id, Number(number));
  }

  @Put(':id/questions/:number/extension')
  async updateExtensionInfo(
    @Param('id') id: string,
    @Param('number') number: number,
    @Body() extensionData: any,
  ) {
    return this.examService.updateExtensionInfo(
      id,
      Number(number),
      extensionData,
    );
  }

  @Post(':id/questions/:number/extension/ai-analyze')
  async aiAnalyzeExtension(
    @Param('id') id: string,
    @Param('number') number: number,
    @Body() body: { provider?: string },
  ) {
    return this.examService.aiAnalyzeExtension(
      id,
      Number(number),
      body.provider,
    );
  }

  @Post(':id/template-sample')
  @UseInterceptors(FileInterceptor('file'))
  async uploadTemplateSample(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
    @Body('pageIndex') pageIndex: string,
  ) {
    return this.examService.uploadTemplateSample(
      id,
      file,
      parseInt(pageIndex, 10),
    );
  }
}
