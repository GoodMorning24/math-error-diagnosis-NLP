import { Injectable } from '@nestjs/common';
import { CreateErrorAnalysisDto } from './dto/create-error-analysis.dto';
import { UpdateErrorAnalysisDto } from './dto/update-error-analysis.dto';

@Injectable()
export class ErrorAnalysisService {
  create(createErrorAnalysisDto: CreateErrorAnalysisDto) {
    return 'This action adds a new errorAnalysis';
  }

  findAll() {
    return `This action returns all errorAnalysis`;
  }

  findOne(id: number) {
    return `This action returns a #${id} errorAnalysis`;
  }

  update(id: number, updateErrorAnalysisDto: UpdateErrorAnalysisDto) {
    return `This action updates a #${id} errorAnalysis`;
  }

  remove(id: number) {
    return `This action removes a #${id} errorAnalysis`;
  }
}
