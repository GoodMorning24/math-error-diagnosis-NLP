import { IsString, IsOptional, IsEnum, IsNumber, Min } from 'class-validator';
import { SliceStatus } from '../schemas/exam-review-slice.schema';

export class UpdateSliceDto {
  @IsOptional()
  @IsString()
  markdown?: string;

  @IsOptional()
  @IsString()
  editedMarkdown?: string;

  @IsOptional()
  @IsEnum(['pending', 'recognizing', 'recognized', 'confirmed'] as const)
  status?: SliceStatus;

  @IsOptional()
  @IsNumber()
  @Min(0)
  order?: number;
}
