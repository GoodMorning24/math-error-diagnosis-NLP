import { IsArray, IsString } from 'class-validator';

export class ReorderSlicesDto {
  @IsArray()
  @IsString({ each: true })
  sliceIds: string[];
}
