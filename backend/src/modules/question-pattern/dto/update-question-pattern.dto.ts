import { PartialType } from '@nestjs/swagger';
import { CreateQuestionPatternDto } from './create-question-pattern.dto';

export class UpdateQuestionPatternDto extends PartialType(
  CreateQuestionPatternDto,
) {}
