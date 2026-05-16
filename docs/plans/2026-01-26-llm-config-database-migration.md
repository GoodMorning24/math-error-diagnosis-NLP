# LLM Configuration and Prompt Database Migration Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Migrate hardcoded LLM provider configurations and prompt templates from static files to a database-managed system, enabling dynamic configuration through a frontend UI.

**Architecture:**
1. Create MongoDB schemas for LLM provider configs and prompt templates
2. Build migration script to import existing hardcoded configs
3. Extend LLMService with LLMConfigService for database-backed configuration
4. Implement REST API controllers for CRUD operations
5. Build Vue 3 frontend pages for configuration management
6. Maintain backward compatibility during transition period

**Tech Stack:**
- Backend: NestJS, Mongoose, TypeScript
- Frontend: Vue 3 (Composition API), Element Plus, Tailwind CSS v4
- Database: MongoDB

---

## Prerequisites

Before starting, ensure:
- MongoDB is running via `docker-compose up -d`
- Backend and frontend dependencies are installed (`pnpm install`)

---

## Phase 1: Database Schema and Types

### Task 1: Create Prompt Template Schema

**Files:**
- Create: `backend/src/modules/llm/schemas/llm-prompt-template.schema.ts`

**Step 1: Create the schema file**

```typescript
// backend/src/modules/llm/schemas/llm-prompt-template.schema.ts
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type PromptTemplateDocument = PromptTemplate & Document;

export enum PromptCategory {
  EXTRACTION = 'extraction', // OCR, text extraction, student answer recognition
  ANALYSIS = 'analysis',     // Grading, student profiling, problem solving
}

@Schema({ timestamps: true })
export class PromptTemplate {
  @Prop({ required: true, unique: true, index: true })
  templateId: string; // Unique ID like "recognize_slices_user" (maps to old PROMPTS key)

  @Prop({ required: true })
  name: string; // Display name like "切片OCR识别"

  @Prop({ required: true, enum: PromptCategory })
  category: PromptCategory;

  @Prop({ required: true })
  template: string; // The prompt content with {{variable}} placeholders

  @Prop({ type: [String], default: [] })
  variables: string[]; // List of variable names used in template

  @Prop()
  defaultProvider?: string; // Default provider name (optional)

  @Prop({ default: true })
  isActive: boolean; // Whether this template is active

  @Prop()
  description?: string; // Template description for UI
}

export const PromptTemplateSchema = SchemaFactory.createForClass(PromptTemplate);
```

**Step 2: Verify file is created**

Run: `ls -la backend/src/modules/llm/schemas/`
Expected: File `llm-prompt-template.schema.ts` exists

**Step 3: Commit**

```bash
git add backend/src/modules/llm/schemas/llm-prompt-template.schema.ts
git commit -m "feat(llm): add prompt template schema"
```

---

### Task 2: Update LLMProviderConfig Schema

**Files:**
- Modify: `backend/src/modules/llm/schemas/llm-provider-config.schema.ts`

**Step 1: Add isVisionCapable field**

```typescript
// Add after line 46 in existing file
  @Prop({ default: false })
  isVisionCapable: boolean; // Whether the provider supports image input
```

**Step 2: Verify the change**

Run: `cat backend/src/modules/llm/schemas/llm-provider-config.schema.ts`
Expected: File contains `isVisionCapable` field

**Step 3: Commit**

```bash
git add backend/src/modules/llm/schemas/llm-provider-config.schema.ts
git commit -m "feat(llm): add isVisionCapable field to provider config"
```

---

### Task 3: Update Shared Types

**Files:**
- Modify: `backend/src/shared/types/index.ts`

**Step 1: Add new type exports**

Add after the existing `PromptTemplate` interface (around line 168):

```typescript
// Replace the existing PromptTemplate interface with these new types
export interface PromptTemplate {
  id: string;
  templateId: string;
  name: string;
  category: 'extraction' | 'analysis';
  template: string;
  variables: string[];
  defaultProvider?: string;
  isActive: boolean;
  description?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface LLMProviderConfig {
  id: string;
  name: string;
  provider: string;
  model: string;
  apiKey?: string;
  baseUrl?: string;
  parameters?: {
    temperature?: number;
    maxTokens?: number;
    topP?: number;
  };
  isActive: boolean;
  costPer1kInput: number;
  costPer1kOutput: number;
  isVisionCapable: boolean;
  createdAt: Date;
  updatedAt: Date;
}
```

**Step 2: Verify the changes**

Run: `grep -A 10 "export interface PromptTemplate" backend/src/shared/types/index.ts`
Expected: Shows the updated PromptTemplate interface

**Step 3: Commit**

```bash
git add backend/src/shared/types/index.ts
git commit -m "feat(types): update PromptTemplate and add LLMProviderConfig types"
```

---

## Phase 2: Data Migration Script

### Task 4: Create Migration Script

**Files:**
- Create: `backend/scripts/migrate-llm-config.ts`
- Create: `backend/package.json` script entry

**Step 1: Create the migration script**

```typescript
// backend/scripts/migrate-llm-config.ts
import { NestFactory } from '@nestjs/core';
import { MongooseModule } from '@nestjs/mongoose';
import { MongoClient, Db } from 'mongodb';
import { LLMProviderConfig, LLMProviderConfigSchema } from '../src/modules/llm/schemas/llm-provider-config.schema';
import { PromptTemplate, PromptTemplateSchema } from '../src/modules/llm/schemas/llm-prompt-template.schema';
import { PROMPTS } from '../src/config/prompts.config';
import { LLM_CONFIG } from '../src/config/llm.config';
import { LLMProviderType } from '../src/modules/llm/schemas/llm-provider-config.schema';
import { PromptCategory } from '../src/modules/llm/schemas/llm-prompt-template.schema';

// Prompt migration mapping
const PROMPT_MIGRATION_MAP: Record<string, {
  templateId: string;
  category: PromptCategory;
  variables?: string[];
  description?: string;
}> = {
  // Question Recognition
  'RECOGNIZE_SLICES_SYSTEM': {
    templateId: 'recognize_slices_system',
    category: PromptCategory.EXTRACTION,
    description: 'OCR识别系统提示',
  },
  'RECOGNIZE_SLICES_USER': {
    templateId: 'recognize_slices_user',
    category: PromptCategory.EXTRACTION,
    description: '切片OCR识别用户提示',
  },
  'RE_RECOGNIZE_QUESTION': {
    templateId: 're_recognize_question',
    category: PromptCategory.EXTRACTION,
    description: '重新识别题目',
  },

  // Text Parsing
  'PARSE_TEXT_SYSTEM': {
    templateId: 'parse_text_system',
    category: PromptCategory.EXTRACTION,
    description: '文本解析系统提示',
  },
  'PARSE_TEXT_USER': {
    templateId: 'parse_text_user',
    category: PromptCategory.EXTRACTION,
    variables: ['TEXT'],
    description: '文本拆分为题',
  },

  // Question Solving
  'SOLVE_QUESTION': {
    templateId: 'solve_question',
    category: PromptCategory.ANALYSIS,
    variables: ['CONTENT'],
    description: '生成标准答案',
  },
  'BATCH_ANSWER_QUESTIONS': {
    templateId: 'batch_answer_questions',
    category: PromptCategory.ANALYSIS,
    variables: ['CONTENT', 'TYPE'],
    description: '批量答题',
  },

  // Student Answer Recognition
  'RECOGNIZE_STUDENT_ANSWERS': {
    templateId: 'recognize_student_answers',
    category: PromptCategory.EXTRACTION,
    variables: ['COUNT', 'QUESTIONS_JSON'],
    description: '识别整张答题卡',
  },
  'RECOGNIZE_CHOICE_GROUP': {
    templateId: 'recognize_choice_group',
    category: PromptCategory.EXTRACTION,
    variables: ['QUESTION_NUMBERS'],
    description: '识别选择题组',
  },
  'RECOGNIZE_FILL_GROUP': {
    templateId: 'recognize_fill_group',
    category: PromptCategory.EXTRACTION,
    variables: ['QUESTION_NUMBERS'],
    description: '识别填空题组',
  },
  'RECOGNIZE_FILL_IN_BLANK': {
    templateId: 'recognize_fill_in_blank',
    category: PromptCategory.EXTRACTION,
    variables: ['QUESTION_NUMBER'],
    description: '识别单填空题',
  },
  'RECOGNIZE_ESSAY': {
    templateId: 'recognize_essay',
    category: PromptCategory.EXTRACTION,
    variables: ['QUESTION_NUMBER'],
    description: '识别解答题',
  },
  'RECOGNIZE_ESSAY_GROUP': {
    templateId: 'recognize_essay_group',
    category: PromptCategory.EXTRACTION,
    variables: ['QUESTION_NUMBERS'],
    description: '识别解答题组',
  },

  // Grading
  'GRADING_INSTRUCTION': {
    templateId: 'grading_instruction',
    category: PromptCategory.ANALYSIS,
    variables: ['QUESTION_CONTENT', 'STANDARD_ANSWER', 'MAX_SCORE', 'STUDENT_ANSWER'],
    description: '评分指导',
  },

  // Student Profile
  'INITIAL_PROFILE_GENERATION': {
    templateId: 'initial_profile_generation',
    category: PromptCategory.ANALYSIS,
    variables: ['SCORE_DISTRIBUTION', 'MISTAKE_FREQUENCY', 'WEAK_KNOWLEDGE_POINTS'],
    description: '初始画像生成',
  },
  'MISTAKE_REASONING_CHAIN': {
    templateId: 'mistake_reasoning_chain',
    category: PromptCategory.ANALYSIS,
    variables: ['STUDENT_LEVEL', 'QUESTION_DIFFICULTY', 'QUESTION_CONTENT', 'STANDARD_ANSWER', 'STUDENT_ANSWER'],
    description: '错因分析',
  },
  'RECOGNIZE_SCORE': {
    templateId: 'recognize_score',
    category: PromptCategory.EXTRACTION,
    description: '识别分数',
  },

  // Knowledge Atlas
  'PARSE_WORD_ATLAS': {
    templateId: 'parse_word_atlas',
    category: PromptCategory.EXTRACTION,
    variables: ['TEXT'],
    description: 'Word文档解析',
  },
  'EXTRACT_ATLAS_SUMMARY': {
    templateId: 'extract_atlas_summary',
    category: PromptCategory.EXTRACTION,
    description: '提取知识梳理',
  },
  'EXTRACT_ATLAS_QUESTIONS': {
    templateId: 'extract_atlas_questions',
    category: PromptCategory.EXTRACTION,
    description: '提取题目部分',
  },
  'STREAM_ATLAS_PARSER': {
    templateId: 'stream_atlas_parser',
    category: PromptCategory.EXTRACTION,
    description: '流式解析文档',
  },
};

// Vision-capable providers
const VISION_CAPABLE_PROVIDERS = new Set(['doubao', 'openai', 'gemini', 'bigmodel']);

async function migrate() {
  console.log('Starting LLM Config Migration...');

  const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/zhaokao-exam';
  const client = new MongoClient(mongoUri);

  try {
    await client.connect();
    const db = client.db();

    // Get or create collections
    const providerCollection = db.collection('llmproviderconfigs');
    const templateCollection = db.collection('prompttemplates');

    // Clear existing data (optional - comment out if you want to preserve)
    console.log('Clearing existing data...');
    await providerCollection.deleteMany({});
    await templateCollection.deleteMany({});

    // Migrate Providers
    console.log('Migrating LLM Providers...');

    const providersToMigrate = [
      {
        name: 'Doubao Seed 1.8 (Recognition)',
        provider: LLMProviderType.DOUBAO,
        model: 'doubao-seed-1-8-251228',
        apiKey: process.env.DOUBAO_API_KEY || '',
        baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
        isActive: true,
        isVisionCapable: true,
      },
      {
        name: 'DeepSeek Chat (Grading)',
        provider: LLMProviderType.DEEPSEEK,
        model: 'deepseek-chat',
        apiKey: process.env.LLM_API_KEY || '',
        baseUrl: 'https://api.deepseek.com',
        isActive: true,
        isVisionCapable: false,
      },
      {
        name: 'Qwen Math Plus',
        provider: LLMProviderType.QWEN,
        model: 'qwen-math-plus',
        apiKey: process.env.QWEN_API_KEY || '',
        isActive: true,
        isVisionCapable: false,
      },
      {
        name: 'GPT-4o',
        provider: LLMProviderType.OPENAI,
        model: 'gpt-4o',
        apiKey: process.env.OPENAI_API_KEY || '',
        isActive: true,
        isVisionCapable: true,
      },
      {
        name: 'Gemini 3 Pro Preview',
        provider: LLMProviderType.GEMINI,
        model: 'gemini-3-pro-preview',
        apiKey: process.env.GEMINI_API_KEY || '',
        isActive: true,
        isVisionCapable: true,
      },
      {
        name: 'BigModel Agent',
        provider: LLMProviderType.BIGMODEL,
        model: 'agent-based',
        apiKey: process.env.BIGMODEL_API_KEY || '',
        isActive: true,
        isVisionCapable: true,
      },
    ];

    for (const provider of providersToMigrate) {
      await providerCollection.insertOne({
        ...provider,
        parameters: {},
        costPer1kInput: 0,
        costPer1kOutput: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      console.log(`  - Migrated provider: ${provider.name}`);
    }

    // Migrate Prompts
    console.log('Migrating Prompt Templates...');

    for (const [key, promptConfig] of Object.entries(PROMPTS)) {
      const mapping = PROMPT_MIGRATION_MAP[key];
      if (!mapping) {
        console.log(`  - Skipping unmapped prompt: ${key}`);
        continue;
      }

      // Extract variables from template using regex
      const variableRegex = /\{\{(\w+)\}\}/g;
      const extractedVariables: string[] = [];
      let match;
      while ((match = variableRegex.exec(promptConfig)) !== null) {
        if (!extractedVariables.includes(match[1])) {
          extractedVariables.push(match[1]);
        }
      }

      await templateCollection.insertOne({
        templateId: mapping.templateId,
        name: mapping.description || key,
        category: mapping.category,
        template: promptConfig,
        variables: mapping.variables || extractedVariables,
        isActive: true,
        description: mapping.description,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      console.log(`  - Migrated template: ${mapping.templateId}`);
    }

    console.log('\n✅ Migration completed successfully!');
    console.log(`   - ${providersToMigrate.length} providers migrated`);
    console.log(`   - ${Object.keys(PROMPT_MIGRATION_MAP).length} prompt templates migrated`);

  } catch (error) {
    console.error('Migration failed:', error);
    throw error;
  } finally {
    await client.close();
  }
}

migrate();
```

**Step 2: Add script to package.json**

Add to `backend/package.json` scripts section:
```json
"migrate:llm-config": "ts-node -r tsconfig-paths/register scripts/migrate-llm-config.ts"
```

**Step 3: Install ts-node if not present**

Run: `cd backend && pnpm add -D ts-node`

**Step 4: Run migration script**

Run: `cd backend && pnpm run migrate:llm-config`
Expected: Output shows successful migration of providers and templates

**Step 5: Verify data in MongoDB**

Run: `docker exec -it zhaokao-exam-mongodb-1 mongosh zhaokao-exam --eval "db.llmproviderconfigs.countDocuments()"`
Expected: Returns `6`

**Step 6: Commit**

```bash
git add backend/scripts/migrate-llm-config.ts backend/package.json
git commit -m "feat(llm): add migration script for LLM config and prompts"
```

---

## Phase 3: Backend Services

### Task 5: Create LLM Config DTOs

**Files:**
- Create: `backend/src/modules/llm/dto/llm-config.dto.ts`

**Step 1: Create the DTO file**

```typescript
// backend/src/modules/llm/dto/llm-config.dto.ts
import { IsString, IsEnum, IsOptional, IsBoolean, IsObject, IsNumber } from 'class-validator';
import { LLMProviderType } from '../schemas/llm-provider-config.schema';
import { PromptCategory } from '../schemas/llm-prompt-template.schema';

// Provider DTOs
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

  @IsOptional()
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

// Template DTOs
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

  @IsOptional()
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
  variables: Record<string, any>;
}
```

**Step 2: Verify file created**

Run: `ls -la backend/src/modules/llm/dto/llm-config.dto.ts`
Expected: File exists

**Step 3: Commit**

```bash
git add backend/src/modules/llm/dto/llm-config.dto.ts
git commit -m "feat(llm): add DTOs for LLM config management"
```

---

### Task 6: Create LLMConfigService

**Files:**
- Create: `backend/src/modules/llm/llm-config.service.ts`

**Step 1: Create the service**

```typescript
// backend/src/modules/llm/llm-config.service.ts
import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  LLMProviderConfig,
  LLMProviderConfigDocument,
} from './schemas/llm-provider-config.schema';
import {
  PromptTemplate,
  PromptTemplateDocument,
} from './schemas/llm-prompt-template.schema';
import {
  CreateProviderDto,
  UpdateProviderDto,
  CreateTemplateDto,
  UpdateTemplateDto,
} from './dto/llm-config.dto';
import { LLM_CONFIG } from '../../config/llm.config';
import { PROMPTS } from '../../config/prompts.config';

@Injectable()
export class LLMConfigService {
  private readonly logger = new Logger(LLMConfigService.name);
  private useDatabase = true; // Toggle for backward compatibility
  private templateCache = new Map<string, PromptTemplate>();
  private providerCache = new Map<string, LLMProviderConfig>();

  constructor(
    @InjectModel(LLMProviderConfig.name)
    private providerModel: Model<LLMProviderConfigDocument>,
    @InjectModel(PromptTemplate.name)
    private templateModel: Model<PromptTemplateDocument>,
  ) {
    this.initializeCache();
  }

  private async initializeCache() {
    try {
      const templates = await this.templateModel.find().exec();
      for (const template of templates) {
        this.templateCache.set(template.templateId, template);
      }

      const providers = await this.providerModel.find().exec();
      for (const provider of providers) {
        this.providerCache.set(provider._id.toString(), provider);
      }

      this.logger.log(
        `Cache initialized: ${this.templateCache.size} templates, ${this.providerCache.size} providers`,
      );
    } catch (error) {
      this.logger.warn('Failed to initialize cache, falling back to static config');
    }
  }

  // ========== Provider Management ==========

  async createProvider(dto: CreateProviderDto): Promise<LLMProviderConfig> {
    const created = new this.providerModel(dto);
    const saved = await created.save();
    this.providerCache.set(saved._id.toString(), saved);
    return saved;
  }

  async updateProvider(
    id: string,
    dto: UpdateProviderDto,
  ): Promise<LLMProviderConfig> {
    const updated = await this.providerModel
      .findByIdAndUpdate(id, dto, { new: true })
      .exec();
    if (!updated) {
      throw new NotFoundException(`Provider ${id} not found`);
    }
    this.providerCache.set(id, updated);
    return updated;
  }

  async getProvider(id: string): Promise<LLMProviderConfig> {
    const cached = this.providerCache.get(id);
    if (cached) return cached;

    const provider = await this.providerModel.findById(id).exec();
    if (!provider) {
      throw new NotFoundException(`Provider ${id} not found`);
    }
    this.providerCache.set(id, provider);
    return provider;
  }

  async getAllProviders(): Promise<LLMProviderConfig[]> {
    return this.providerModel.find().sort({ createdAt: -1 }).exec();
  }

  async getActiveProviders(): Promise<LLMProviderConfig[]> {
    return this.providerModel.find({ isActive: true }).exec();
  }

  async deleteProvider(id: string): Promise<void> {
    await this.providerModel.findByIdAndDelete(id).exec();
    this.providerCache.delete(id);
  }

  // ========== Template Management ==========

  async createTemplate(dto: CreateTemplateDto): Promise<PromptTemplate> {
    const created = new this.templateModel(dto);
    const saved = await created.save();
    this.templateCache.set(saved.templateId, saved);
    return saved;
  }

  async updateTemplate(
    id: string,
    dto: UpdateTemplateDto,
  ): Promise<PromptTemplate> {
    const updated = await this.templateModel
      .findByIdAndUpdate(id, dto, { new: true })
      .exec();
    if (!updated) {
      throw new NotFoundException(`Template ${id} not found`);
    }
    this.templateCache.set(updated.templateId, updated);
    return updated;
  }

  async getTemplate(id: string): Promise<PromptTemplate> {
    return this.templateModel.findById(id).exec();
  }

  async getTemplateById(templateId: string): Promise<PromptTemplate> {
    const cached = this.templateCache.get(templateId);
    if (cached) return cached;

    const template = await this.templateModel.findOne({ templateId }).exec();
    if (!template) {
      throw new NotFoundException(`Template ${templateId} not found`);
    }
    this.templateCache.set(templateId, template);
    return template;
  }

  async getAllTemplates(category?: string): Promise<PromptTemplate[]> {
    const filter = category ? { category } : {};
    return this.templateModel.find(filter).sort({ templateId: 1 }).exec();
  }

  async getActiveTemplates(category?: string): Promise<PromptTemplate[]> {
    const filter: any = { isActive: true };
    if (category) {
      filter.category = category;
    }
    return this.templateModel.find(filter).sort({ templateId: 1 }).exec();
  }

  async deleteTemplate(id: string): Promise<void> {
    const template = await this.templateModel.findById(id).exec();
    if (template) {
      this.templateCache.delete(template.templateId);
    }
    await this.templateModel.findByIdAndDelete(id).exec();
  }

  // ========== Runtime Methods (for backward compatibility) ==========

  async getTemplateContent(
    templateId: string,
  ): Promise<string | null> {
    try {
      const template = await this.getTemplateById(templateId);
      return template.template;
    } catch {
      // Fallback to static config
      const key = this.templateIdToKey(templateId);
      return PROMPTS[key] || null;
    }
  }

  renderTemplate(
    template: string,
    variables: Record<string, any>,
  ): string {
    let rendered = template;
    for (const [key, value] of Object.entries(variables)) {
      const placeholder = new RegExp(`{{${key}}}`, 'g');
      const strValue =
        typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value);
      rendered = rendered.replace(placeholder, strValue);
    }
    return rendered;
  }

  async renderTemplateById(
    templateId: string,
    variables: Record<string, any>,
  ): Promise<string> {
    const template = await this.getTemplateContent(templateId);
    if (!template) {
      throw new NotFoundException(`Template ${templateId} not found`);
    }
    return this.renderTemplate(template, variables);
  }

  // ========== Legacy Support ==========

  private templateIdToKey(templateId: string): string {
    // Convert snake_case templateId to CONSTANT_CASE key
    const mapping: Record<string, string> = {
      'recognize_slices_system': 'RECOGNIZE_SLICES_SYSTEM',
      'recognize_slices_user': 'RECOGNIZE_SLICES_USER',
      're_recognize_question': 'RE_RECOGNIZE_QUESTION',
      'parse_text_system': 'PARSE_TEXT_SYSTEM',
      'parse_text_user': 'PARSE_TEXT_USER',
      'solve_question': 'SOLVE_QUESTION',
      'batch_answer_questions': 'BATCH_ANSWER_QUESTIONS',
      'recognize_student_answers': 'RECOGNIZE_STUDENT_ANSWERS',
      'recognize_choice_group': 'RECOGNIZE_CHOICE_GROUP',
      'recognize_fill_group': 'RECOGNIZE_FILL_GROUP',
      'recognize_fill_in_blank': 'RECOGNIZE_FILL_IN_BLANK',
      'recognize_essay': 'RECOGNIZE_ESSAY',
      'recognize_essay_group': 'RECOGNIZE_ESSAY_GROUP',
      'grading_instruction': 'GRADING_INSTRUCTION',
      'initial_profile_generation': 'INITIAL_PROFILE_GENERATION',
      'mistake_reasoning_chain': 'MISTAKE_REASONING_CHAIN',
      'recognize_score': 'RECOGNIZE_SCORE',
      'parse_word_atlas': 'PARSE_WORD_ATLAS',
      'extract_atlas_summary': 'EXTRACT_ATLAS_SUMMARY',
      'extract_atlas_questions': 'EXTRACT_ATLAS_QUESTIONS',
      'stream_atlas_parser': 'STREAM_ATLAS_PARSER',
    };
    return mapping[templateId] || templateId.toUpperCase();
  }
}
```

**Step 2: Verify file created**

Run: `ls -la backend/src/modules/llm/llm-config.service.ts`
Expected: File exists

**Step 3: Commit**

```bash
git add backend/src/modules/llm/llm-config.service.ts
git commit -m "feat(llm): add LLMConfigService for database-backed config"
```

---

### Task 7: Create LLMConfigController

**Files:**
- Create: `backend/src/modules/llm/llm-config.controller.ts`

**Step 1: Create the controller**

```typescript
// backend/src/modules/llm/llm-config.controller.ts
import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
} from '@nestjs/common';
import { LLMConfigService } from './llm-config.service';
import {
  CreateProviderDto,
  UpdateProviderDto,
  CreateTemplateDto,
  UpdateTemplateDto,
  PreviewTemplateDto,
} from './dto/llm-config.dto';

@Controller('llm-config')
export class LLMConfigController {
  constructor(private readonly llmConfigService: LLMConfigService) {}

  // ========== Provider Endpoints ==========

  @Get('providers')
  async getProviders(@Query('active') active?: string) {
    if (active === 'true') {
      return this.llmConfigService.getActiveProviders();
    }
    return this.llmConfigService.getAllProviders();
  }

  @Get('providers/:id')
  async getProvider(@Param('id') id: string) {
    return this.llmConfigService.getProvider(id);
  }

  @Post('providers')
  async createProvider(@Body() dto: CreateProviderDto) {
    return this.llmConfigService.createProvider(dto);
  }

  @Put('providers/:id')
  async updateProvider(@Param('id') id: string, @Body() dto: UpdateProviderDto) {
    return this.llmConfigService.updateProvider(id, dto);
  }

  @Delete('providers/:id')
  async deleteProvider(@Param('id') id: string) {
    await this.llmConfigService.deleteProvider(id);
    return { success: true };
  }

  // ========== Template Endpoints ==========

  @Get('templates')
  async getTemplates(@Query('category') category?: string) {
    return this.llmConfigService.getAllTemplates(category);
  }

  @Get('templates/:id')
  async getTemplate(@Param('id') id: string) {
    return this.llmConfigService.getTemplate(id);
  }

  @Post('templates')
  async createTemplate(@Body() dto: CreateTemplateDto) {
    return this.llmConfigService.createTemplate(dto);
  }

  @Put('templates/:id')
  async updateTemplate(@Param('id') id: string, @Body() dto: UpdateTemplateDto) {
    return this.llmConfigService.updateTemplate(id, dto);
  }

  @Delete('templates/:id')
  async deleteTemplate(@Param('id') id: string) {
    await this.llmConfigService.deleteTemplate(id);
    return { success: true };
  }

  @Post('templates/:id/preview')
  async previewTemplate(
    @Param('id') id: string,
    @Body() dto: PreviewTemplateDto,
  ) {
    const template = await this.llmConfigService.getTemplate(id);
    const rendered = this.llmConfigService.renderTemplate(
      template.template,
      dto.variables,
    );
    return { rendered };
  }

  @Get('templates/by-id/:templateId')
  async getTemplateById(@Param('templateId') templateId: string) {
    return this.llmConfigService.getTemplateById(templateId);
  }
}
```

**Step 2: Verify file created**

Run: `ls -la backend/src/modules/llm/llm-config.controller.ts`
Expected: File exists

**Step 3: Commit**

```bash
git add backend/src/modules/llm/llm-config.controller.ts
git commit -m "feat(llm): add LLMConfigController with REST endpoints"
```

---

### Task 8: Create LLMConfigModule

**Files:**
- Create: `backend/src/modules/llm/llm-config.module.ts`

**Step 1: Create the module**

```typescript
// backend/src/modules/llm/llm-config.module.ts
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { LLMConfigService } from './llm-config.service';
import { LLMConfigController } from './llm-config.controller';
import { LLMProviderConfigSchema } from './schemas/llm-provider-config.schema';
import { PromptTemplateSchema } from './schemas/llm-prompt-template.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: 'LLMProviderConfig', schema: LLMProviderConfigSchema },
      { name: 'PromptTemplate', schema: PromptTemplateSchema },
    ]),
  ],
  providers: [LLMConfigService],
  controllers: [LLMConfigController],
  exports: [LLMConfigService],
})
export class LLMConfigModule {}
```

**Step 2: Verify file created**

Run: `ls -la backend/src/modules/llm/llm-config.module.ts`
Expected: File exists

**Step 3: Commit**

```bash
git add backend/src/modules/llm/llm-config.module.ts
git commit -m "feat(llm): add LLMConfigModule"
```

---

### Task 9: Register LLMConfigModule in AppModule

**Files:**
- Modify: `backend/src/app.module.ts`

**Step 1: Import LLMConfigModule**

Add import at top of file:
```typescript
import { LLMConfigModule } from './modules/llm/llm-config.module';
```

Add to imports array (after LLMModule):
```typescript
LLMConfigModule,
```

**Step 2: Verify the changes**

Run: `grep -n "LLMConfigModule" backend/src/app.module.ts`
Expected: Shows both import and module registration

**Step 3: Commit**

```bash
git add backend/src/app.module.ts
git commit -m "feat(app): register LLMConfigModule"
```

---

### Task 10: Update LLMModule to Export LLMConfigService

**Files:**
- Modify: `backend/src/modules/llm/llm.module.ts`

**Step 1: Import LLMConfigModule**

Add import at top:
```typescript
import { LLMConfigModule } from './llm-config.module';
```

Add to imports array:
```typescript
imports: [ConfigModule, LLMConfigModule],
```

**Step 2: Verify the changes**

Run: `cat backend/src/modules/llm/llm.module.ts`
Expected: File shows LLMConfigModule import

**Step 3: Commit**

```bash
git add backend/src/modules/llm/llm.module.ts
git commit -m "feat(llm): import LLMConfigModule for access to LLMConfigService"
```

---

### Task 11: Add Deprecated Comments to Static Configs

**Files:**
- Modify: `backend/src/config/prompts.config.ts`
- Modify: `backend/src/config/llm.config.ts`

**Step 1: Add deprecation notice to prompts.config.ts**

Add at top of file after the first line:
```typescript
/**
 * @deprecated This file is deprecated. Use database-backed prompt templates via LLMConfigService instead.
 * Kept for backward compatibility and reference.
 */
```

**Step 2: Add deprecation notice to llm.config.ts**

Add at top of file after the first line:
```typescript
/**
 * @deprecated This file is deprecated. Use database-backed provider configs via LLMConfigService instead.
 * Kept for backward compatibility and reference.
 */
```

**Step 3: Verify the changes**

Run: `head -5 backend/src/config/prompts.config.ts backend/src/config/llm.config.ts`
Expected: Both files show @deprecated comments

**Step 4: Commit**

```bash
git add backend/src/config/prompts.config.ts backend/src/config/llm.config.ts
git commit -m "chore(config): add deprecation notices to static config files"
```

---

## Phase 4: Frontend API Client

### Task 12: Create Frontend API Client

**Files:**
- Create: `frontend/src/api/llm-config.ts`

**Step 1: Create the API client**

```typescript
// frontend/src/api/llm-config.ts
import axios from 'axios';

const API_BASE = '/api/llm-config';

export interface LLMProviderConfig {
  _id: string;
  name: string;
  provider: string;
  model: string;
  apiKey?: string;
  baseUrl?: string;
  parameters?: {
    temperature?: number;
    maxTokens?: number;
    topP?: number;
  };
  isActive: boolean;
  costPer1kInput: number;
  costPer1kOutput: number;
  isVisionCapable: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PromptTemplate {
  _id: string;
  templateId: string;
  name: string;
  category: 'extraction' | 'analysis';
  template: string;
  variables: string[];
  defaultProvider?: string;
  isActive: boolean;
  description?: string;
  createdAt: string;
  updatedAt: string;
}

export const llmConfigApi = {
  // Provider APIs
  async getProviders(activeOnly = false): Promise<LLMProviderConfig[]> {
    const { data } = await axios.get(`${API_BASE}/providers`, {
      params: { active: activeOnly },
    });
    return data;
  },

  async getProvider(id: string): Promise<LLMProviderConfig> {
    const { data } = await axios.get(`${API_BASE}/providers/${id}`);
    return data;
  },

  async createProvider(
    provider: Omit<LLMProviderConfig, '_id' | 'createdAt' | 'updatedAt'>,
  ): Promise<LLMProviderConfig> {
    const { data } = await axios.post(`${API_BASE}/providers`, provider);
    return data;
  },

  async updateProvider(
    id: string,
    updates: Partial<LLMProviderConfig>,
  ): Promise<LLMProviderConfig> {
    const { data } = await axios.put(`${API_BASE}/providers/${id}`, updates);
    return data;
  },

  async deleteProvider(id: string): Promise<void> {
    await axios.delete(`${API_BASE}/providers/${id}`);
  },

  // Template APIs
  async getTemplates(category?: string): Promise<PromptTemplate[]> {
    const { data } = await axios.get(`${API_BASE}/templates`, {
      params: { category },
    });
    return data;
  },

  async getTemplate(id: string): Promise<PromptTemplate> {
    const { data } = await axios.get(`${API_BASE}/templates/${id}`);
    return data;
  },

  async getTemplateById(templateId: string): Promise<PromptTemplate> {
    const { data } = await axios.get(`${API_BASE}/templates/by-id/${templateId}`);
    return data;
  },

  async createTemplate(
    template: Omit<PromptTemplate, '_id' | 'createdAt' | 'updatedAt'>,
  ): Promise<PromptTemplate> {
    const { data } = await axios.post(`${API_BASE}/templates`, template);
    return data;
  },

  async updateTemplate(
    id: string,
    updates: Partial<PromptTemplate>,
  ): Promise<PromptTemplate> {
    const { data } = await axios.put(`${API_BASE}/templates/${id}`, updates);
    return data;
  },

  async deleteTemplate(id: string): Promise<void> {
    await axios.delete(`${API_BASE}/templates/${id}`);
  },

  async previewTemplate(
    id: string,
    variables: Record<string, any>,
  ): Promise<{ rendered: string }> {
    const { data } = await axios.post(`${API_BASE}/templates/${id}/preview`, {
      variables,
    });
    return data;
  },
};
```

**Step 2: Verify file created**

Run: `ls -la frontend/src/api/llm-config.ts`
Expected: File exists

**Step 3: Commit**

```bash
git add frontend/src/api/llm-config.ts
git commit -m "feat(frontend): add LLM config API client"
```

---

## Phase 5: Frontend Configuration Pages

### Task 13: Create LLM Provider Config Page

**Files:**
- Create: `frontend/src/views/LLMProviderConfig.vue`

**Step 1: Create the Vue component**

```vue
<!-- frontend/src/views/LLMProviderConfig.vue -->
<template>
  <div class="p-6 max-w-7xl mx-auto">
    <div class="flex justify-between items-center mb-6">
      <h1 class="text-2xl font-bold text-gray-900">LLM 提供商配置</h1>
      <el-button type="primary" @click="showCreateDialog = true">
        添加提供商
      </el-button>
    </div>

    <el-table :data="providers" stripe>
      <el-table-column prop="name" label="名称" width="200" />
      <el-table-column prop="provider" label="类型" width="120">
        <template #default="{ row }">
          <el-tag :type="getProviderTagType(row.provider)">
            {{ row.provider }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="model" label="模型" width="180" />
      <el-table-column label="视觉能力" width="100" align="center">
        <template #default="{ row }">
          <el-icon v-if="row.isVisionCapable" color="#67c23a">
            <Check />
          </el-icon>
          <el-icon v-else color="#909399">
            <Close />
          </el-icon>
        </template>
      </el-table-column>
      <el-table-column prop="isActive" label="状态" width="100">
        <template #default="{ row }">
          <el-tag :type="row.isActive ? 'success' : 'info'">
            {{ row.isActive ? '启用' : '禁用' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="180" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" @click="editProvider(row)">
            编辑
          </el-button>
          <el-button link type="danger" @click="confirmDelete(row)">
            删除
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <!-- Create/Edit Dialog -->
    <el-dialog
      v-model="showCreateDialog"
      :title="editingProvider ? '编辑提供商' : '添加提供商'"
      width="600px"
    >
      <el-form :model="formData" label-width="120px">
        <el-form-item label="名称">
          <el-input v-model="formData.name" placeholder="如: DeepSeek V3 (Main)" />
        </el-form-item>
        <el-form-item label="提供商类型">
          <el-select v-model="formData.provider">
            <el-option label="DeepSeek" value="deepseek" />
            <el-option label="OpenAI" value="openai" />
            <el-option label="Doubao" value="doubao" />
            <el-option label="Qwen" value="qwen" />
            <el-option label="Gemini" value="gemini" />
            <el-option label="BigModel" value="bigmodel" />
          </el-select>
        </el-form-item>
        <el-form-item label="模型代码">
          <el-input v-model="formData.model" placeholder="如: deepseek-chat" />
        </el-form-item>
        <el-form-item label="API密钥">
          <el-input
            v-model="formData.apiKey"
            type="password"
            show-password
            placeholder="API密钥"
          />
        </el-form-item>
        <el-form-item label="Base URL">
          <el-input v-model="formData.baseUrl" placeholder="API端点（可选）" />
        </el-form-item>
        <el-form-item label="视觉能力">
          <el-switch v-model="formData.isVisionCapable" />
        </el-form-item>
        <el-form-item label="启用状态">
          <el-switch v-model="formData.isActive" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="showCreateDialog = false">取消</el-button>
        <el-button type="primary" @click="saveProvider">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Check, Close } from '@element-plus/icons-vue';
import { llmConfigApi, type LLMProviderConfig } from '@/api/llm-config';

const providers = ref<LLMProviderConfig[]>([]);
const showCreateDialog = ref(false);
const editingProvider = ref<LLMProviderConfig | null>(null);
const formData = ref({
  name: '',
  provider: 'deepseek',
  model: '',
  apiKey: '',
  baseUrl: '',
  isVisionCapable: false,
  isActive: true,
  parameters: {},
  costPer1kInput: 0,
  costPer1kOutput: 0,
});

const loadProviders = async () => {
  try {
    providers.value = await llmConfigApi.getProviders();
  } catch (error) {
    ElMessage.error('加载提供商列表失败');
  }
};

const editProvider = (provider: LLMProviderConfig) => {
  editingProvider.value = provider;
  formData.value = {
    name: provider.name,
    provider: provider.provider,
    model: provider.model,
    apiKey: provider.apiKey || '',
    baseUrl: provider.baseUrl || '',
    isVisionCapable: provider.isVisionCapable,
    isActive: provider.isActive,
    parameters: provider.parameters || {},
    costPer1kInput: provider.costPer1kInput,
    costPer1kOutput: provider.costPer1kOutput,
  };
  showCreateDialog.value = true;
};

const saveProvider = async () => {
  try {
    if (editingProvider.value) {
      await llmConfigApi.updateProvider(editingProvider.value._id, formData.value);
      ElMessage.success('更新成功');
    } else {
      await llmConfigApi.createProvider(formData.value as any);
      ElMessage.success('创建成功');
    }
    showCreateDialog.value = false;
    editingProvider.value = null;
    resetForm();
    await loadProviders();
  } catch (error) {
    ElMessage.error('保存失败');
  }
};

const confirmDelete = (provider: LLMProviderConfig) => {
  ElMessageBox.confirm(`确定要删除 ${provider.name} 吗？`, '确认删除', {
    type: 'warning',
  }).then(async () => {
    try {
      await llmConfigApi.deleteProvider(provider._id);
      ElMessage.success('删除成功');
      await loadProviders();
    } catch (error) {
      ElMessage.error('删除失败');
    }
  });
};

const resetForm = () => {
  formData.value = {
    name: '',
    provider: 'deepseek',
    model: '',
    apiKey: '',
    baseUrl: '',
    isVisionCapable: false,
    isActive: true,
    parameters: {},
    costPer1kInput: 0,
    costPer1kOutput: 0,
  };
};

const getProviderTagType = (provider: string) => {
  const types: Record<string, any> = {
    deepseek: 'primary',
    openai: 'success',
    doubao: 'warning',
    qwen: 'info',
    gemini: 'danger',
    bigmodel: '',
  };
  return types[provider] || '';
};

onMounted(() => {
  loadProviders();
});
</script>
```

**Step 2: Verify file created**

Run: `ls -la frontend/src/views/LLMProviderConfig.vue`
Expected: File exists

**Step 3: Commit**

```bash
git add frontend/src/views/LLMProviderConfig.vue
git commit -m "feat(frontend): add LLM provider config page"
```

---

### Task 14: Create Prompt Template Config Page

**Files:**
- Create: `frontend/src/views/PromptTemplateConfig.vue`

**Step 1: Create the Vue component**

```vue
<!-- frontend/src/views/PromptTemplateConfig.vue -->
<template>
  <div class="p-6 max-w-7xl mx-auto">
    <div class="flex justify-between items-center mb-6">
      <h1 class="text-2xl font-bold text-gray-900">提示词模板配置</h1>
      <el-button type="primary" @click="showCreateDialog = true">
        添加模板
      </el-button>
    </div>

    <el-tabs v-model="activeCategory" @tab-change="loadTemplates">
      <el-tab-pane label="全部" name="all" />
      <el-tab-pane label="提取类" name="extraction" />
      <el-tab-pane label="分析类" name="analysis" />
    </el-tabs>

    <el-table :data="templates" stripe>
      <el-table-column prop="templateId" label="模板ID" width="220" />
      <el-table-column prop="name" label="名称" width="200" />
      <el-table-column prop="category" label="分类" width="100">
        <template #default="{ row }">
          <el-tag :type="row.category === 'extraction' ? 'warning' : 'success'">
            {{ row.category === 'extraction' ? '提取' : '分析' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="variables" label="变量" width="200">
        <template #default="{ row }">
          <el-tag
            v-for="v in row.variables"
            :key="v"
            size="small"
            class="mr-1"
          >
            {{ v }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="isActive" label="状态" width="100">
        <template #default="{ row }">
          <el-tag :type="row.isActive ? 'success' : 'info'">
            {{ row.isActive ? '启用' : '禁用' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="180" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" @click="editTemplate(row)">
            编辑
          </el-button>
          <el-button link type="primary" @click="previewTemplate(row)">
            预览
          </el-button>
          <el-button link type="danger" @click="confirmDelete(row)">
            删除
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <!-- Create/Edit Dialog -->
    <el-dialog
      v-model="showCreateDialog"
      :title="editingTemplate ? '编辑模板' : '添加模板'"
      width="800px"
    >
      <el-form :model="formData" label-width="120px">
        <el-form-item label="模板ID">
          <el-input
            v-model="formData.templateId"
            placeholder="如: recognize_slices_user"
          />
        </el-form-item>
        <el-form-item label="名称">
          <el-input v-model="formData.name" placeholder="模板显示名称" />
        </el-form-item>
        <el-form-item label="分类">
          <el-select v-model="formData.category">
            <el-option label="提取类" value="extraction" />
            <el-option label="分析类" value="analysis" />
          </el-select>
        </el-form-item>
        <el-form-item label="变量">
          <el-input
            v-model="variablesInput"
            placeholder="逗号分隔，如: TEXT, COUNT"
          />
        </el-form-item>
        <el-form-item label="模板内容">
          <el-input
            v-model="formData.template"
            type="textarea"
            :rows="10"
            placeholder="使用 {{variable}} 作为变量占位符"
          />
        </el-form-item>
        <el-form-item label="描述">
          <el-input
            v-model="formData.description"
            type="textarea"
            :rows="2"
          />
        </el-form-item>
        <el-form-item label="启用状态">
          <el-switch v-model="formData.isActive" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="showCreateDialog = false">取消</el-button>
        <el-button type="primary" @click="saveTemplate">保存</el-button>
      </template>
    </el-dialog>

    <!-- Preview Dialog -->
    <el-dialog v-model="showPreviewDialog" title="预览模板" width="700px">
      <div v-if="previewTemplate">
        <div class="mb-4">
          <h3 class="font-bold mb-2">变量输入</h3>
          <div
            v-for="v in previewTemplate.variables"
            :key="v"
            class="mb-2"
          >
            <label class="block text-sm font-medium text-gray-700 mb-1">
              {{ v }}
            </label>
            <el-input
              v-model="previewVariables[v]"
              :placeholder="`{{${v}}}`"
            />
          </div>
        </div>
        <el-button type="primary" @click="renderPreview">渲染预览</el-button>
        <div v-if="renderedPreview" class="mt-4">
          <h3 class="font-bold mb-2">渲染结果</h3>
          <pre class="bg-gray-100 p-4 rounded whitespace-pre-wrap">{{ renderedPreview }}</pre>
        </div>
      </div>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { llmConfigApi, type PromptTemplate } from '@/api/llm-config';

const templates = ref<PromptTemplate[]>([]);
const activeCategory = ref('all');
const showCreateDialog = ref(false);
const showPreviewDialog = ref(false);
const editingTemplate = ref<PromptTemplate | null>(null);
const previewTemplate = ref<PromptTemplate | null>(null);
const previewVariables = ref<Record<string, string>>({});
const renderedPreview = ref('');

const formData = ref({
  templateId: '',
  name: '',
  category: 'extraction' as 'extraction' | 'analysis',
  template: '',
  variables: [] as string[],
  defaultProvider: '',
  isActive: true,
  description: '',
});

const variablesInput = computed({
  get: () => formData.value.variables.join(', '),
  set: (val: string) => {
    formData.value.variables = val
      .split(',')
      .map((v) => v.trim())
      .filter((v) => v);
  },
});

const loadTemplates = async () => {
  try {
    const category = activeCategory.value === 'all' ? undefined : activeCategory.value;
    templates.value = await llmConfigApi.getTemplates(category);
  } catch (error) {
    ElMessage.error('加载模板列表失败');
  }
};

const editTemplate = (template: PromptTemplate) => {
  editingTemplate.value = template;
  formData.value = {
    templateId: template.templateId,
    name: template.name,
    category: template.category,
    template: template.template,
    variables: template.variables,
    defaultProvider: template.defaultProvider || '',
    isActive: template.isActive,
    description: template.description || '',
  };
  showCreateDialog.value = true;
};

const saveTemplate = async () => {
  try {
    if (editingTemplate.value) {
      await llmConfigApi.updateTemplate(editingTemplate.value._id, formData.value);
      ElMessage.success('更新成功');
    } else {
      await llmConfigApi.createTemplate(formData.value as any);
      ElMessage.success('创建成功');
    }
    showCreateDialog.value = false;
    editingTemplate.value = null;
    resetForm();
    await loadTemplates();
  } catch (error) {
    ElMessage.error('保存失败');
  }
};

const previewTemplate = (template: PromptTemplate) => {
  previewTemplate.value = template;
  previewVariables.value = {};
  renderedPreview.value = '';
  showPreviewDialog.value = true;
};

const renderPreview = async () => {
  if (!previewTemplate.value) return;
  try {
    const result = await llmConfigApi.previewTemplate(
      previewTemplate.value._id,
      previewVariables.value,
    );
    renderedPreview.value = result.rendered;
  } catch (error) {
    ElMessage.error('渲染失败');
  }
};

const confirmDelete = (template: PromptTemplate) => {
  ElMessageBox.confirm(`确定要删除 ${template.name} 吗？`, '确认删除', {
    type: 'warning',
  }).then(async () => {
    try {
      await llmConfigApi.deleteTemplate(template._id);
      ElMessage.success('删除成功');
      await loadTemplates();
    } catch (error) {
      ElMessage.error('删除失败');
    }
  });
};

const resetForm = () => {
  formData.value = {
    templateId: '',
    name: '',
    category: 'extraction',
    template: '',
    variables: [],
    defaultProvider: '',
    isActive: true,
    description: '',
  };
};

onMounted(() => {
  loadTemplates();
});
</script>
```

**Step 2: Verify file created**

Run: `ls -la frontend/src/views/PromptTemplateConfig.vue`
Expected: File exists

**Step 3: Commit**

```bash
git add frontend/src/views/PromptTemplateConfig.vue
git commit -m "feat(frontend): add prompt template config page"
```

---

### Task 15: Add Routes to Router

**Files:**
- Modify: `frontend/src/router/index.ts`

**Step 1: Add the new routes**

Add after the `/patterns` route:
```typescript
  {
    path: '/llm-config/providers',
    name: 'LLMProviderConfig',
    component: () => import('../views/LLMProviderConfig.vue'),
    meta: { title: 'LLM提供商配置' }
  },
  {
    path: '/llm-config/prompts',
    name: 'PromptTemplateConfig',
    component: () => import('../views/PromptTemplateConfig.vue'),
    meta: { title: '提示词模板配置' }
  },
```

**Step 2: Verify the changes**

Run: `grep -n "llm-config" frontend/src/router/index.ts`
Expected: Shows the two new routes

**Step 3: Commit**

```bash
git add frontend/src/router/index.ts
git commit -m "feat(frontend): add routes for LLM config pages"
```

---

## Phase 6: Testing and Verification

### Task 16: Test Backend API Endpoints

**Files:**
- No files modified - testing only

**Step 1: Start the backend server**

Run: `cd backend && pnpm run start:dev`
Expected: Server starts without errors

**Step 2: Test GET /llm-config/providers**

Run: `curl http://localhost:3000/api/llm-config/providers`
Expected: Returns JSON array of providers

**Step 3: Test GET /llm-config/templates**

Run: `curl http://localhost:3000/api/llm-config/templates`
Expected: Returns JSON array of prompt templates

**Step 4: Verify no errors in server logs**

Expected: No errors in console output

**Step 5: Commit (if any fixes needed)**

```bash
# Only commit if fixes were made
git commit -m "fix(llm): resolve issues found during testing"
```

---

### Task 17: Test Frontend Pages

**Files:**
- No files modified - testing only

**Step 1: Start the frontend dev server**

Run: `cd frontend && pnpm run dev`
Expected: Dev server starts successfully

**Step 2: Navigate to LLM Provider Config page**

Run: Open browser to `http://localhost:5173/llm-config/providers`
Expected: Page loads and shows provider table

**Step 3: Navigate to Prompt Template Config page**

Run: Open browser to `http://localhost:5173/llm-config/prompts`
Expected: Page loads and shows template table with tabs

**Step 4: Test creating a new provider**

Action: Click "添加提供商", fill form, save
Expected: New provider appears in table

**Step 5: Test editing a template**

Action: Click "编辑" on a template, modify, save
Expected: Changes persist after reload

**Step 6: Test template preview**

Action: Click "预览" on a template, enter variables, render
Expected: Rendered prompt shows with variables substituted

**Step 7: Commit (if any fixes needed)**

```bash
# Only commit if fixes were made
git commit -m "fix(frontend): resolve issues found during testing"
```

---

### Task 18: Verify Data Migration

**Files:**
- No files modified - verification only

**Step 1: Check migrated providers count**

Run: `curl -s http://localhost:3000/api/llm-config/providers | jq '. | length'`
Expected: Returns at least 6 (doubao, deepseek, qwen, openai, gemini, bigmodel)

**Step 2: Check migrated templates count**

Run: `curl -s http://localhost:3000/api/llm-config/templates | jq '. | length'`
Expected: Returns 20+ templates

**Step 3: Verify specific template content**

Run: `curl -s http://localhost:3000/api/llm-config/templates/by-id/recognize_slices_user | jq '.template'`
Expected: Shows the recognize slices user prompt template

**Step 4: Verify provider config**

Run: `curl -s http://localhost:3000/api/llm-config/providers | jq '.[0].model'`
Expected: Shows model name like 'doubao-seed-1-8-251228'

**Step 5: No commit - verification only**

---

### Task 19: End-to-End Integration Test

**Files:**
- No files modified - testing only

**Step 1: Create a test provider via UI**

Action: Navigate to Provider Config page, create new test provider
Expected: Provider appears in list

**Step 2: Create a test template via UI**

Action: Navigate to Template Config page, create new test template with {{TEST}} variable
Expected: Template appears in list

**Step 3: Test template rendering via API**

Run: `curl -X POST http://localhost:3000/api/llm-config/templates/{newTemplateId}/preview -H "Content-Type: application/json" -d '{"variables":{"TEST":"Hello World"}}'`
Expected: Returns rendered template with "Hello World" substituted

**Step 4: Verify data persistence**

Action: Restart backend server, check if new data persists
Expected: New provider and template still exist

**Step 5: No commit - testing only**

---

## Phase 7: Documentation

### Task 20: Update Project Documentation

**Files:**
- Create: `docs/LLM_CONFIG_GUIDE.md`

**Step 1: Create the documentation**

```markdown
# LLM Configuration Management Guide

## Overview

The LLM configuration system is now database-backed, allowing dynamic management of LLM providers and prompt templates through the web interface.

## Accessing Configuration Pages

- **LLM Provider Config**: `/llm-config/providers`
- **Prompt Template Config**: `/llm-config/prompts`

## LLM Providers

### Provider Types

- **DeepSeek**: Strong reasoning, good for grading and analysis
- **OpenAI (GPT-4o)**: General-purpose with vision support
- **Doubao**: Image recognition and OCR tasks
- **Qwen**: Math-specific problem solving
- **Gemini**: Multi-modal capabilities
- **BigModel**: Education-focused agent-based model

### Configuration Fields

- **name**: Display name (e.g., "DeepSeek V3 (Main)")
- **provider**: Provider type enum
- **model**: Model identifier (e.g., "deepseek-chat")
- **apiKey**: API key for the provider
- **baseUrl**: Custom API endpoint (optional)
- **isVisionCapable**: Whether the provider supports image input
- **isActive**: Enable/disable the provider

## Prompt Templates

### Template Categories

- **Extraction**: OCR, text parsing, student answer recognition
- **Analysis**: Grading, student profiling, problem solving

### Template Variables

Templates use `{{variable}}` syntax for placeholders. The system will:
1. Extract variables automatically from template content
2. Allow variable input during preview
3. Substitute values at runtime

### Template IDs

Template IDs map to the old `PROMPTS` config keys:
- `recognize_slices_user` → `RECOGNIZE_SLICES_USER`
- `solve_question` → `SOLVE_QUESTION`
- etc.

## API Reference

### Provider Endpoints

- `GET /api/llm-config/providers` - List all providers
- `GET /api/llm-config/providers?active=true` - List active providers
- `GET /api/llm-config/providers/:id` - Get provider details
- `POST /api/llm-config/providers` - Create provider
- `PUT /api/llm-config/providers/:id` - Update provider
- `DELETE /api/llm-config/providers/:id` - Delete provider

### Template Endpoints

- `GET /api/llm-config/templates` - List all templates
- `GET /api/llm-config/templates?category=extraction` - Filter by category
- `GET /api/llm-config/templates/:id` - Get template details
- `GET /api/llm-config/templates/by-id/:templateId` - Get by template ID
- `POST /api/llm-config/templates` - Create template
- `PUT /api/llm-config/templates/:id` - Update template
- `DELETE /api/llm-config/templates/:id` - Delete template
- `POST /api/llm-config/templates/:id/preview` - Preview with variables

## Migration from Static Config

The old static config files are deprecated but kept for reference:
- `backend/src/config/llm.config.ts`
- `backend/src/config/prompts.config.ts`

To migrate existing code using `PROMPTS[key]`:
```typescript
// Old code
const prompt = PROMPTS.SOLVE_QUESTION.replace('{{CONTENT}}', content);

// New code
const prompt = await llmConfigService.renderTemplateById('solve_question', { CONTENT: content });
```

## Best Practices

1. **Always test new templates** using the preview feature before activating
2. **Keep API keys secure** - they are stored in plaintext but should be secured in production
3. **Use descriptive template IDs** - follow the snake_case convention
4. **Document variables** - add description field explaining what each variable does
5. **Version control important templates** - export and backup before major changes
```

**Step 2: Verify documentation created**

Run: `ls -la docs/LLM_CONFIG_GUIDE.md`
Expected: File exists

**Step 3: Commit**

```bash
git add docs/LLM_CONFIG_GUIDE.md
git commit -m "docs: add LLM configuration management guide"
```

---

## Verification Checklist

After completing all tasks, verify:

- [ ] All 20 prompt templates migrated to database
- [ ] All 6 LLM providers migrated to database
- [ ] Backend API endpoints return correct data
- [ ] Frontend pages load without errors
- [ ] Can create/update/delete providers via UI
- [ ] Can create/update/delete templates via UI
- [ ] Template preview works correctly
- [ ] Data persists after server restart
- [ ] Old static config files marked as deprecated
- [ ] Documentation created

---

## Rollback Plan

If issues occur:

1. **Disable database mode**: Set `useDatabase = false` in LLMConfigService
2. **Restore static config**: Revert commits that modified static configs
3. **Drop database collections**: `db.llmproviderconfigs.drop()` and `db.prompttemplates.drop()`

The old static config files remain in place as backup.
