import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Put,
  Delete,
  Query,
} from '@nestjs/common';
import { GradingService } from './grading.service';
import { StudentAnalysisService } from './student-analysis.service';
import { QueryStudentsDto } from './dto/query-students.dto';
import { CreateStudentDto } from './dto/create-student.dto';
import { UpdateStudentDto } from './dto/update-student.dto';

@Controller('students')
export class StudentsController {
  constructor(
    private readonly gradingService: GradingService,
    private readonly analysisService: StudentAnalysisService,
  ) {}

  @Get()
  async findAll(@Query() query: QueryStudentsDto) {
    return this.gradingService.findAllStudents(query);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.gradingService.findStudentById(id);
  }

  @Post()
  async create(@Body() data: CreateStudentDto) {
    return this.gradingService.createStudent(data);
  }

  @Put(':id')
  async update(@Param('id') id: string, @Body() data: UpdateStudentDto) {
    return this.gradingService.updateStudent(id, data);
  }

  @Delete(':id')
  async removeStudent(@Param('id') id: string) {
    return this.gradingService.removeStudent(id);
  }

  @Post(':id/reports')
  async generateReport(
    @Param('id') id: string,
    @Body('examId') examId?: string,
  ) {
    return this.gradingService.generateReport(id, examId);
  }

  @Get(':id/reports')
  async getReports(@Param('id') id: string) {
    return this.gradingService.getStudentReports(id);
  }

  @Post(':id/analyze-profile')
  async analyzeProfile(@Param('id') id: string) {
    return this.analysisService.checkAndGenerateInitialProfile(id);
  }
}
