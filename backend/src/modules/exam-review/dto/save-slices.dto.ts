import {
  IsArray,
  IsString,
  IsBoolean,
  IsOptional,
  IsNumber,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { SliceStatus } from '../schemas/exam-review-slice.schema';

class BBoxPointsDto {
  @IsNumber()
  x: number;

  @IsNumber()
  y: number;
}

class CrossPageInfoDto {
  @IsArray()
  @IsNumber({}, { each: true })
  pageIndices: number[];

  @IsArray()
  @Type(() => BBoxPointsDto)
  regions: BBoxPointsDto[];
}

class SliceItemDto {
  @IsString()
  id: string;

  @IsString()
  imageUrl: string;

  @IsArray()
  @IsString({ each: true })
  sourceImageIds: string[];

  @IsOptional()
  @Type(() => BBoxPointsDto)
  bbox?: BBoxPointsDto;

  @IsBoolean()
  isCrossPage: boolean;

  @IsOptional()
  @Type(() => CrossPageInfoDto)
  crossPageInfo?: CrossPageInfoDto;

  @IsOptional()
  @IsBoolean()
  isMerged?: boolean;

  // Optional fields that frontend may send but backend ignores
  @IsOptional()
  @IsString()
  status?: SliceStatus;

  @IsOptional()
  @IsNumber()
  @Min(0)
  order?: number;
}

export class SaveSlicesDto {
  @IsArray()
  @Type(() => SliceItemDto)
  slices: SliceItemDto[];
}
