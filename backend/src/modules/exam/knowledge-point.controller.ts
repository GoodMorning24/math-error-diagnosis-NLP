import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Put,
  Delete,
} from '@nestjs/common';
import { KnowledgePointService } from './knowledge-point.service';

@Controller('knowledge-points')
export class KnowledgePointController {
  constructor(private readonly kpService: KnowledgePointService) {}

  @Post()
  async create(@Body() data: any) {
    return this.kpService.create(data);
  }

  @Get()
  async findAll() {
    return this.kpService.findAll();
  }

  @Get('tree')
  async findTree() {
    return this.kpService.findTree();
  }

  @Put(':id')
  async update(@Param('id') id: string, @Body() data: any) {
    return this.kpService.update(id, data);
  }

  @Delete(':id')
  async remove(@Param('id') id: string): Promise<any> {
    return this.kpService.remove(id);
  }

  @Post('tag-ai')
  async tagAI(@Body() body: { examId: string; questionNumber: number }) {
    return this.kpService.tagQuestionWithAI(body.examId, body.questionNumber);
  }
}
