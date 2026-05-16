import { PartialType } from '@nestjs/swagger';
import { CreateErrorAnalysisDto } from './create-error-analysis.dto';

export class UpdateErrorAnalysisDto extends PartialType(
  CreateErrorAnalysisDto,
) {}
