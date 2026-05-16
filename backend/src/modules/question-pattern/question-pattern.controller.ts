import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
} from '@nestjs/common';
import { QuestionPatternService } from './question-pattern.service';
import { CreateQuestionPatternDto } from './dto/create-question-pattern.dto';
import { UpdateQuestionPatternDto } from './dto/update-question-pattern.dto';

@Controller('question-pattern')
export class QuestionPatternController {
  constructor(
    private readonly questionPatternService: QuestionPatternService,
  ) {}

  @Post()
  create(@Body() createQuestionPatternDto: CreateQuestionPatternDto) {
    return this.questionPatternService.create(createQuestionPatternDto);
  }

  @Get()
  findAll() {
    return this.questionPatternService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.questionPatternService.findOne(id);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() updateQuestionPatternDto: UpdateQuestionPatternDto,
  ) {
    return this.questionPatternService.update(id, updateQuestionPatternDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.questionPatternService.remove(id);
  }

  @Post('batch-delete')
  removeMany(@Body('ids') ids: string[]): Promise<any> {
    return this.questionPatternService.removeMany(ids);
  }
}
