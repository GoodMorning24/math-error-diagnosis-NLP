import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { LLMService } from './llm.service';
import { DeepSeekProvider } from './providers/deepseek.provider';
import { QwenProvider } from './providers/qwen.provider';
import { OpenAIProvider } from './providers/openai.provider';
import { DoubaoProvider } from './providers/doubao.provider';
import { GeminiProvider } from './providers/gemini.provider';
import { BigModelProvider } from './providers/bigmodel.provider';
import { LLMConfigModule } from './llm-config.module';
import {
  PromptTemplate,
  PromptTemplateSchema,
} from './schemas/llm-prompt-template.schema';
import { WorkflowExecutorService } from './workflow-executor.service';

@Module({
  imports: [
    ConfigModule,
    LLMConfigModule,
    MongooseModule.forFeature([
      { name: PromptTemplate.name, schema: PromptTemplateSchema },
    ]),
  ],
  providers: [
    LLMService,
    DeepSeekProvider,
    QwenProvider,
    OpenAIProvider,
    DoubaoProvider,
    GeminiProvider,
    BigModelProvider,
    WorkflowExecutorService,
  ],
  exports: [LLMService, LLMConfigModule, WorkflowExecutorService],
})
export class LLMModule {}
