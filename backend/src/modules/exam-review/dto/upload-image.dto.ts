import { IsArray, IsString, IsNumber } from 'class-validator';

export class UploadImageDto {
  @IsArray()
  @IsString({ each: true })
  urls: string[];

  @IsArray()
  @IsNumber({}, { each: true })
  widths: number[];

  @IsArray()
  @IsNumber({}, { each: true })
  heights: number[];
}
