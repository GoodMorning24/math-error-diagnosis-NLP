import { IsBoolean, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateReflectionDto {
  @IsNotEmpty()
  @IsString()
  content: string;

  @IsNotEmpty()
  @IsString()
  version: number;
}

export class CreateReattemptDto {
  @IsNotEmpty()
  @IsString()
  answerContent: string; // Image URL or Text

  @IsOptional()
  @IsString()
  duration?: number; // Seconds
}
