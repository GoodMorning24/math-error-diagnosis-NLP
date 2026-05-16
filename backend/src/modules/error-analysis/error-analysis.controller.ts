import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
} from '@nestjs/common';
import { ErrorAnalysisService } from './error-analysis.service';
import { CreateErrorAnalysisDto } from './dto/create-error-analysis.dto';
import { UpdateErrorAnalysisDto } from './dto/update-error-analysis.dto';

@Controller('error-analysis')
export class ErrorAnalysisController {
  constructor(private readonly errorAnalysisService: ErrorAnalysisService) {}

  @Post()
  create(@Body() createErrorAnalysisDto: CreateErrorAnalysisDto) {
    return this.errorAnalysisService.create(createErrorAnalysisDto);
  }

  @Get()
  findAll() {
    return this.errorAnalysisService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.errorAnalysisService.findOne(+id);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() updateErrorAnalysisDto: UpdateErrorAnalysisDto,
  ) {
    return this.errorAnalysisService.update(+id, updateErrorAnalysisDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.errorAnalysisService.remove(+id);
  }
}
