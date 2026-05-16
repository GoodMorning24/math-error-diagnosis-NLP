import {
  IsDateString,
  IsNotEmpty,
  IsNumber,
  IsString,
  IsEnum,
  IsOptional,
} from 'class-validator';

export class AssessStrategyDto {
  @IsNotEmpty()
  @IsString()
  studentId: string;

  @IsNotEmpty()
  @IsNumber()
  targetScore: number;

  @IsNotEmpty()
  @IsDateString()
  deadline: string;

  @IsNotEmpty()
  @IsNumber()
  dailyStudyHours: number;
}

export class CheckInHabitDto {
  @IsNotEmpty()
  @IsString()
  interventionId: string;

  @IsNotEmpty()
  @IsEnum(['COMPLETED', 'SKIPPED'])
  status: 'COMPLETED' | 'SKIPPED';

  @IsOptional()
  @IsString()
  date?: string; // YYYY-MM-DD
}

export class AssignInterventionDto {
  @IsNotEmpty()
  @IsString()
  studentId: string;

  @IsNotEmpty()
  @IsEnum(['STRATEGY', 'PSYCHOLOGY'])
  type: 'STRATEGY' | 'PSYCHOLOGY';

  @IsNotEmpty()
  @IsEnum(['BUBBLING_ERROR', 'ANXIETY', 'TIME_MANAGEMENT'])
  issueTag: 'BUBBLING_ERROR' | 'ANXIETY' | 'TIME_MANAGEMENT';
}
