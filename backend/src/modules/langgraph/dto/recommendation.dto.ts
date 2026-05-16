import {
  IsString,
  IsOptional,
  IsBoolean,
  IsNumber,
  IsObject,
  IsArray,
  IsEnum,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class GenerateRecommendationsDto {
  @ApiProperty({ description: 'Unique identifier for the problem' })
  @IsString()
  problemId: string;

  @ApiPropertyOptional({ description: 'Problem content/text' })
  @IsOptional()
  @IsString()
  problemContent?: string;

  @ApiPropertyOptional({ description: 'Grade level (e.g., 高三, 高二)' })
  @IsOptional()
  @IsString()
  gradeLevel?: string;

  @ApiPropertyOptional({ description: 'Subject (e.g., 数学)' })
  @IsOptional()
  @IsString()
  subject?: string;

  @ApiProperty({ description: 'Original problem data (legacy support)' })
  @IsOptional()
  @IsObject()
  originalProblem?: any;

  @ApiPropertyOptional({ description: 'Workflow configuration options' })
  @IsOptional()
  @IsObject()
  config?: {
    maxRetries?: number;
    timeoutMs?: number;
    enableParallelExecution?: boolean;
    humanReviewThreshold?: number;
    debugMode?: boolean;
  };

  @ApiPropertyOptional({
    description: 'Processing priority',
    enum: ['high', 'medium', 'low'],
  })
  @IsOptional()
  @IsEnum(['high', 'medium', 'low'])
  priority?: 'high' | 'medium' | 'low';

  @ApiPropertyOptional({
    description: 'Enable parallel execution of generation steps',
  })
  @IsOptional()
  @IsBoolean()
  enableParallelExecution?: boolean;

  @ApiPropertyOptional({
    description: 'Quality threshold for human review (0-1)',
  })
  @IsOptional()
  @IsNumber()
  humanReviewThreshold?: number;
}

export class SubmitHumanReviewDto {
  @ApiProperty({ description: 'Whether the review is approved' })
  @IsBoolean()
  approved: boolean;

  @ApiPropertyOptional({ description: 'Review feedback' })
  @IsOptional()
  @IsString()
  feedback?: string;

  @ApiPropertyOptional({ description: 'Correction data if rejected' })
  @IsOptional()
  @IsObject()
  corrections?: Record<string, any>;

  @ApiPropertyOptional({ description: 'Modifications to apply' })
  @IsOptional()
  @IsObject()
  modifications?: any;

  @ApiPropertyOptional({
    description: 'Selected option if multiple choices were provided',
  })
  @IsOptional()
  @IsString()
  selectedOption?: string;

  @ApiPropertyOptional({ description: 'Additional instructions for workflow' })
  @IsOptional()
  @IsString()
  additionalInstructions?: string;

  @ApiProperty({ description: 'Name of the reviewer' })
  @IsString()
  reviewer: string;
}

export class BatchGenerateRecommendationsDto {
  @ApiProperty({
    description: 'Array of problems to process',
    type: 'array',
    items: {
      type: 'object',
      properties: {
        problemId: { type: 'string' },
        problem: { type: 'object' },
      },
    },
  })
  @IsArray()
  @Type(() => Object)
  problems: Array<{ problemId: string; problem: any }>;

  @ApiPropertyOptional({ description: 'Maximum concurrent executions' })
  @IsOptional()
  @IsNumber()
  maxConcurrent?: number;

  @ApiPropertyOptional({
    description: 'Processing priority',
    enum: ['high', 'medium', 'low'],
  })
  @IsOptional()
  @IsEnum(['high', 'medium', 'low'])
  priority?: 'high' | 'medium' | 'low';

  @ApiPropertyOptional({ description: 'Workflow configuration' })
  @IsOptional()
  @IsObject()
  config?: {
    maxRetries?: number;
    timeoutMs?: number;
    enableParallelExecution?: boolean;
    humanReviewThreshold?: number;
  };
}

export class RecommendationResponseDto {
  @ApiProperty({ description: 'Workflow run ID' })
  runId: string;

  @ApiPropertyOptional({ description: 'Generated recommendation report' })
  report?: any;

  @ApiProperty({
    description: 'Processing status',
    enum: ['completed', 'pending_review', 'failed'],
  })
  status: 'completed' | 'pending_review' | 'failed';

  @ApiPropertyOptional({ description: 'Whether human review is required' })
  humanReviewRequired?: boolean;
}

export class WorkflowStatusResponseDto {
  @ApiProperty({ description: 'Workflow run ID' })
  runId: string;

  @ApiProperty({ description: 'Current workflow status' })
  status: string;

  @ApiProperty({ description: 'Completion progress (0-100)' })
  progress: number;

  @ApiPropertyOptional({ description: 'Current executing step' })
  currentStep?: string;

  @ApiProperty({ description: 'Workflow start time' })
  startedAt: string;

  @ApiProperty({ description: 'Last update time' })
  lastUpdated: string;

  @ApiPropertyOptional({ description: 'Estimated completion time' })
  estimatedCompletion?: string;

  @ApiProperty({ description: 'Whether workflow can be resumed' })
  canResume: boolean;

  @ApiPropertyOptional({ description: 'Visualization data' })
  visualization?: any;
}

export class HumanReviewResponseDto {
  @ApiProperty({ description: 'Whether the operation was successful' })
  success: boolean;

  @ApiPropertyOptional({
    description: 'Final recommendation report if completed',
  })
  report?: any;

  @ApiProperty({ description: 'Response message' })
  message: string;
}

export class BatchRecommendationResponseDto {
  @ApiProperty({
    description: 'Successfully completed recommendations',
    type: 'array',
    items: {
      type: 'object',
      properties: {
        problemId: { type: 'string' },
        runId: { type: 'string' },
        report: { type: 'object' },
      },
    },
  })
  completed: Array<{ problemId: string; runId: string; report: any }>;

  @ApiProperty({
    description: 'Recommendations pending human review',
    type: 'array',
    items: {
      type: 'object',
      properties: {
        problemId: { type: 'string' },
        runId: { type: 'string' },
      },
    },
  })
  pendingReview: Array<{ problemId: string; runId: string }>;

  @ApiProperty({
    description: 'Failed recommendations with error messages',
    type: 'array',
    items: {
      type: 'object',
      properties: {
        problemId: { type: 'string' },
        error: { type: 'string' },
      },
    },
  })
  failed: Array<{ problemId: string; error: string }>;
}

export class SystemHealthResponseDto {
  @ApiProperty({
    description: 'Overall system status',
    enum: ['healthy', 'degraded', 'unhealthy'],
  })
  status: 'healthy' | 'degraded' | 'unhealthy';

  @ApiProperty({
    description: 'Component health status',
    type: 'object',
    additionalProperties: {
      type: 'string',
      enum: ['ok', 'warning', 'error'],
    },
  })
  components: Record<string, 'ok' | 'warning' | 'error'>;

  @ApiPropertyOptional({ description: 'Additional status message' })
  message?: string;
}
