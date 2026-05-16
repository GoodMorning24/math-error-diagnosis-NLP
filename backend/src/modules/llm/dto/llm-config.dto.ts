import {
  IsString,
  IsEnum,
  IsOptional,
  IsBoolean,
  IsObject,
  IsNumber,
} from 'class-validator';
import { LLMProviderType } from '../schemas/llm-provider-config.schema';
import { PromptCategory } from '../schemas/llm-prompt-template.schema';

export class CreateProviderDto {
  @IsString()
  name: string;

  @IsEnum(LLMProviderType)
  provider: LLMProviderType;

  @IsString()
  model: string;

  @IsOptional()
  @IsString()
  apiKey?: string;

  @IsOptional()
  @IsString()
  baseUrl?: string;

  @IsOptional()
  @IsObject()
  parameters?: {
    temperature?: number;
    maxTokens?: number;
    topP?: number;
  };

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsNumber()
  costPer1kInput?: number;

  @IsOptional()
  @IsNumber()
  costPer1kOutput?: number;

  @IsOptional()
  @IsBoolean()
  isVisionCapable?: boolean;
}

export class UpdateProviderDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsEnum(LLMProviderType)
  provider?: LLMProviderType;

  @IsOptional()
  @IsString()
  model?: string;

  @IsOptional()
  @IsString()
  apiKey?: string;

  @IsOptional()
  @IsString()
  baseUrl?: string;

  @IsOptional()
  @IsObject()
  parameters?: {
    temperature?: number;
    maxTokens?: number;
    topP?: number;
  };

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsNumber()
  costPer1kInput?: number;

  @IsOptional()
  @IsNumber()
  costPer1kOutput?: number;

  @IsOptional()
  @IsBoolean()
  isVisionCapable?: boolean;
}

export class CreateTemplateDto {
  @IsString()
  templateId: string;

  @IsString()
  name: string;

  @IsEnum(PromptCategory)
  category: PromptCategory;

  @IsString()
  template: string;

  @IsOptional()
  variables?: string[];

  @IsOptional()
  @IsString()
  defaultProvider?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  description?: string;
}

export class UpdateTemplateDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsEnum(PromptCategory)
  category?: PromptCategory;

  @IsOptional()
  @IsString()
  template?: string;

  @IsOptional()
  variables?: string[];

  @IsOptional()
  @IsString()
  defaultProvider?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  description?: string;
}

export class PreviewTemplateDto {
  @IsObject()
  variables: Record<string, any>;
}
