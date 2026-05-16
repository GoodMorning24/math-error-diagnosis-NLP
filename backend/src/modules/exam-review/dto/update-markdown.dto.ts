import { IsString, IsOptional, IsArray } from 'class-validator';
import { Type } from 'class-transformer';

class QuestionMarkdownDto {
  @IsString()
  sliceId: string;

  @IsString()
  markdown: string;

  @IsOptional()
  @IsString()
  editedMarkdown?: string;
}

export class UpdateMarkdownDto {
  @IsOptional()
  @IsString()
  fullMarkdown?: string;

  @IsOptional()
  @Type(() => QuestionMarkdownDto)
  questionMarkdowns?: QuestionMarkdownDto[];
}
