import { IsString, IsOptional, IsIn, IsBoolean } from 'class-validator';
import { RecognizePaperCutRequest } from '../aliyun-ocr.provider';

/**
 * 试卷切题识别请求 DTO
 */
export class CutQuestionsDto {
  @IsString()
  imageUrl: string;

  @IsOptional()
  @IsString()
  subject?: string;

  @IsOptional()
  @IsString()
  grade?: string;

  @IsOptional()
  @IsIn(['scan', 'photo'])
  imageType?: 'scan' | 'photo';

  @IsOptional()
  @IsIn(['question', 'answer'])
  cutType?: 'question' | 'answer';

  @IsOptional()
  @IsBoolean()
  outputOricoord?: boolean;
}

/**
 * 试卷切题识别请求 DTO (文件上传方式)
 */
export class CutQuestionsFileDto {
  @IsOptional()
  @IsString()
  subject?: string;

  @IsOptional()
  @IsString()
  grade?: string;

  @IsOptional()
  @IsIn(['scan', 'photo'])
  imageType?: 'scan' | 'photo';

  @IsOptional()
  @IsIn(['question', 'answer'])
  cutType?: 'question' | 'answer';

  @IsOptional()
  @IsBoolean()
  outputOricoord?: boolean;
}
