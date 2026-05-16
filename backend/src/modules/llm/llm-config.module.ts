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
