import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsNumber,
  IsArray,
  IsEnum,
} from 'class-validator';

export class RecommendFromMistakesDto {
  @IsNotEmpty()
  @IsString()
  studentId: string;

  @IsOptional()
  @IsString()
  examId?: string;

  @IsOptional()
  @IsArray()
  mistakeIds?: string[];

  @IsOptional()
  @IsNumber()
  count?: number; // 每道错题推荐多少相似题目，默认3

  @IsOptional()
  @IsEnum(['easier', 'same', 'harder'])
  difficultyAdjustment?: 'easier' | 'same' | 'harder'; // 难度调整
}

export interface SimilarProblemRecommendation {
  originalMistakeId: string;
  originalQuestionContent: string;
  similarProblems: {
    content: string;
    difficulty: number;
    knowledgePoints: string[];
    solution: string;
    hints: string[];
  }[];
}
