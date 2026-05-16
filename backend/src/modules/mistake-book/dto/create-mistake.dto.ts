import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsArray,
  ValidateNested,
  IsNumber,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateMistakeFromCameraDto {
  @IsNotEmpty()
  @IsString()
  studentId: string;

  @IsNotEmpty()
  @IsString()
  imageUrl: string;

  @IsOptional()
  @IsString()
  ocrText?: string;
}

export class CreateMistakeFromSystemDto {
  @IsNotEmpty()
  @IsString()
  studentId: string;

  @IsNotEmpty()
  @IsString()
  questionId: string;

  @IsNotEmpty()
  @IsString()
  examId: string;

  @IsOptional()
  @IsNumber()
  userScore?: number;

  @IsOptional()
  @IsNumber()
  fullScore?: number;

  @IsOptional()
  @IsString()
  studentAnswer?: string;
}
