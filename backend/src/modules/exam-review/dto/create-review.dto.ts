import { IsString, IsEnum, IsOptional, IsDate } from 'class-validator';
import { Type } from 'class-transformer';
import { SubjectEnum, GradeEnum } from '../../../shared/types/exam-review';

export class CreateReviewDto {
  @IsString()
  name: string;

  @IsEnum(SubjectEnum)
  subject: SubjectEnum;

  @IsEnum(GradeEnum)
  grade: GradeEnum;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  examDate?: Date;
}
