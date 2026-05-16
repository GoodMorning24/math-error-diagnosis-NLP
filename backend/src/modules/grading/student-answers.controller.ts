import {
  Controller,
  Get,
  Post,
  Body,
  Query,
  UseInterceptors,
  UploadedFiles,
  Put,
  Param,
  Delete,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { GradingService } from './grading.service';

@Controller('student-answers')
export class StudentAnswersController {
  constructor(private readonly gradingService: GradingService) {}

  @Get()
  async getStudentAnswers(
    @Query('examId') examId: string,
    @Query('studentId') studentId?: string,
    @Query('summaryOnly') summaryOnly?: string,
  ) {
    if (summaryOnly === 'true') {
      return this.gradingService.findStudentAnswerSummaries(examId);
    }
    if (studentId) {
      return this.gradingService.findStudentAnswersByExamAndStudent(
        examId,
        studentId,
      );
    }
    return this.gradingService.findStudentAnswers(examId);
  }

  @Get('student/:studentId')
  async getStudentAnswersByStudent(
    @Param('studentId') studentId: string,
    @Query('uploadedOnly') uploadedOnly?: string,
  ) {
    return this.gradingService.findStudentAnswersByStudent(
      studentId,
      uploadedOnly === 'true',
    );
  }

  @Post()
  async createStudentAnswer(@Body() data: any) {
    return this.gradingService.createStudentAnswer(data);
  }

  @Post('recognize-slices')
  @UseInterceptors(FilesInterceptor('files'))
  async recognizeSlices(
    @UploadedFiles() files: Array<Express.Multer.File>,
    @Body('examId') examId: string,
    @Body('studentId') studentId: string,
    @Body('metadata') metadata?: string, // Optional JSON string
  ) {
    if (metadata) {
      try {
        const parsedMetadata = JSON.parse(metadata);
        return this.gradingService.recognizeStructuredSlices(
          examId,
          studentId,
          files,
          parsedMetadata,
        );
      } catch (e) {
        console.error('Invalid metadata format', e);
        throw new Error('Invalid metadata format');
      }
    }
    return this.gradingService.recognizeStudentSlices(examId, studentId, files);
  }

  @Post('prepare-slices')
  @UseInterceptors(FilesInterceptor('files'))
  async prepareSlices(
    @UploadedFiles() files: Array<Express.Multer.File>,
    @Body('examId') examId: string,
    @Body('studentId') studentId: string,
    @Body('metadata') metadata: string,
  ) {
    const parsedMetadata = JSON.parse(metadata);
    return this.gradingService.prepareStudentSlices(
      examId,
      studentId,
      files,
      parsedMetadata,
    );
  }

  @Post('recognize-question')
  @UseInterceptors(FilesInterceptor('file')) // Using FilesInterceptor for consistency, though it's one file
  async recognizeQuestion(
    @UploadedFiles() files: Array<Express.Multer.File>,
    @Body('examId') examId: string,
    @Body('studentId') studentId: string,
    @Body('questionId') questionId: string,
  ) {
    if (!files || files.length === 0) throw new Error('File is required');
    return this.gradingService.recognizeSingleQuestion(
      examId,
      studentId,
      questionId,
      files[0],
    );
  }

  @Post('re-recognize')
  async reRecognize(
    @Body('examId') examId: string,
    @Body('studentId') studentId: string,
    @Body('questionId') questionId: string,
    @Body('type') type: string,
    @Body('imageUrl') imageUrl?: string,
    @Body('questionNumbers') questionNumbers?: string,
  ) {
    return this.gradingService.reRecognizeAnswer(
      examId,
      studentId,
      questionId,
      type,
      imageUrl,
      questionNumbers,
    );
  }

  @Delete(':examId/:studentId/:questionId')
  async deleteAnswer(
    @Param('examId') examId: string,
    @Param('studentId') studentId: string,
    @Param('questionId') questionId: string,
  ) {
    return this.gradingService.deleteSingleAnswer(
      examId,
      studentId,
      questionId,
    );
  }

  @Delete(':examId/:studentId')
  async deleteAllStudentAnswers(
    @Param('examId') examId: string,
    @Param('studentId') studentId: string,
  ) {
    return this.gradingService.deleteStudentAnswers(examId, studentId);
  }

  @Put(':id')
  async update(@Param('id') id: string, @Body() data: any) {
    // Basic implementation for manual correction
    return this.gradingService.updateStudentAnswer(id, data);
  }

  // --- New Features Endpoints ---

  @Put(':id/questions/:qid/score')
  async updateManualScore(
    @Param('id') answerId: string,
    @Param('qid') questionId: string,
    @Body('score') score: number,
  ) {
    return this.gradingService.updateManualScore(answerId, questionId, score);
  }

  @Put(':id/questions/:qid/mistake-status')
  async updateMistakeStatus(
    @Param('id') answerId: string,
    @Param('qid') questionId: string,
    @Body('status') status: 'PENDING' | 'ADDED' | 'IGNORED',
  ) {
    return this.gradingService.markAsMistake(answerId, questionId, status);
  }

  @Post(':id/questions/:qid/recognize-paper-score')
  async recognizePaperScore(
    @Param('id') answerId: string,
    @Param('qid') questionId: string,
    @Body('examId') examId: string,
    @Body('studentId') studentId: string,
  ) {
    return this.gradingService.recognizeScoreOnPaper(
      examId,
      studentId,
      questionId,
    );
  }
}
