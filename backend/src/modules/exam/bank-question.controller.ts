import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Put,
  Delete,
  Query,
  UseInterceptors,
  UploadedFile,
  Sse,
  Res,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { BankQuestionService } from './bank-question.service';
import { Observable, from, map } from 'rxjs';
import * as mammoth from 'mammoth';

@Controller('bank-questions')
export class BankQuestionController {
  constructor(private readonly bankQuestionService: BankQuestionService) {}

  @Post()
  async create(@Body() data: any) {
    return this.bankQuestionService.create(data);
  }

  @Post('parse-word-stream')
  @UseInterceptors(FileInterceptor('file'))
  async parseWordStream(
    @UploadedFile() file: Express.Multer.File,
    @Res() res: any,
  ) {
    // Set SSE headers
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    // Directly pass the file buffer and metadata to the service
    const stream = await this.bankQuestionService.getStreamedParser(
      file.buffer,
      file.originalname,
      file.mimetype,
    );

    try {
      for await (const chunk of stream) {
        const content = chunk.choices[0]?.delta?.content || '';
        if (content) {
          res.write(`data: ${JSON.stringify({ content })}\n\n`);
        }
      }
      res.write(`data: [DONE]\n\n`);
      res.end();
    } catch (e) {
      console.error('Streaming error:', e);
      res.write(`data: ${JSON.stringify({ error: e.message })}\n\n`);
      res.end();
    }
  }

  @Post('parse-word')
  @UseInterceptors(FileInterceptor('file'))
  async parseWord(@UploadedFile() file: Express.Multer.File) {
    const taskId = await this.bankQuestionService.createTask(file.buffer);
    return { taskId };
  }

  @Get('task/:id')
  async getTaskStatus(@Param('id') id: string) {
    return this.bankQuestionService.getTaskStatus(id);
  }

  @Get('tasks/active')
  async getActiveTasks() {
    return this.bankQuestionService.getActiveTasks();
  }

  @Post('tasks/clear')
  async clearTasks() {
    return this.bankQuestionService.clearTasks();
  }

  @Delete('cleanup/unlinked')
  async removeUnlinked(): Promise<any> {
    return this.bankQuestionService.removeUnlinked();
  }

  @Post('batch-import')
  async batchImport(@Body() data: { questions: any[]; kpId: string }) {
    return this.bankQuestionService.batchCreate(data.questions, data.kpId);
  }

  @Get()
  async findAll(
    @Query('kpId') kpId?: string,
    @Query('difficulty') difficulty?: string,
    @Query('categoryTag') categoryTag?: string,
    @Query('keyword') keyword?: string,
  ) {
    return this.bankQuestionService.findAll({
      kpId,
      difficulty,
      categoryTag,
      keyword,
    });
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.bankQuestionService.findOne(id);
  }

  @Put(':id')
  async update(@Param('id') id: string, @Body() data: any) {
    return this.bankQuestionService.update(id, data);
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    return this.bankQuestionService.remove(id);
  }
}
