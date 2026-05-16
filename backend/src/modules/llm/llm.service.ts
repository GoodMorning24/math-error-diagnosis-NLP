import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { DeepSeekProvider } from './providers/deepseek.provider';
import { QwenProvider } from './providers/qwen.provider';
import { OpenAIProvider } from './providers/openai.provider';
import { DoubaoProvider } from './providers/doubao.provider';
import { GeminiProvider } from './providers/gemini.provider';
import { BigModelProvider } from './providers/bigmodel.provider';
import {
  ILLMProvider,
  LLMGradingRequest,
  LLMGradingResponse,
  LLMGenerateRequest,
} from './interfaces/llm-provider.interface';
import { LLMConfigService } from './llm-config.service';

export interface LLMRequest {
  templateId: string;
  variables: Record<string, any>;
  model?: string;
  provider?: string;
  jsonMode?: boolean;
}

@Injectable()
export class LLMService {
  private providers: Map<string, ILLMProvider> = new Map();
  private readonly logger = new Logger(LLMService.name);

  constructor(
    private deepseekProvider: DeepSeekProvider,
    private qwenProvider: QwenProvider,
    private openaiProvider: OpenAIProvider,
    private doubaoProvider: DoubaoProvider,
    private geminiProvider: GeminiProvider,
    private bigmodelProvider: BigModelProvider,
    private llmConfigService: LLMConfigService,
  ) {
    this.providers.set(deepseekProvider.name, deepseekProvider);
    this.providers.set(qwenProvider.name, qwenProvider);
    this.providers.set(openaiProvider.name, openaiProvider);
    this.providers.set(doubaoProvider.name, doubaoProvider);
    this.providers.set(geminiProvider.name, geminiProvider);
    this.providers.set(bigmodelProvider.name, bigmodelProvider);
  }

  async execute(request: LLMRequest): Promise<any> {
    const {
      templateId,
      variables,
      model,
      provider: providerName,
      jsonMode,
    } = request;

    // 1. Get Template from database (with fallback to static config)
    let template: string;
    try {
      template = await this.llmConfigService.getRenderedTemplate(
        templateId,
        variables,
      );
    } catch (error) {
      this.logger.warn(
        `Failed to get template '${templateId}' from database: ${error.message}`,
      );
      throw new Error(`Prompt template '${templateId}' not found`);
    }

    // 2. Select Provider/Model
    // Default to 'grading' config if not specified, or use a default provider
    const targetProvider = providerName || 'deepseek'; // Default fallback
    const targetModel = model || 'deepseek-chat'; // Default fallback

    // 3. Call Generator
    return this.generate(targetProvider, {
      prompt: template,
      model: targetModel,
      jsonMode: jsonMode ?? true, // Default to JSON mode for structured tasks
    });
  }

  async generateStream(
    providerName: string,
    request: LLMGenerateRequest,
  ): Promise<any> {
    const provider = this.providers.get(providerName);
    if (!provider) {
      throw new NotFoundException(`LLM Provider ${providerName} not found`);
    }
    if (!provider.generateStream) {
      throw new Error(`Provider ${providerName} does not support streaming`);
    }
    return provider.generateStream(request);
  }

  async getBigModelStream(prompt: string, imageUrl?: string): Promise<any> {
    return this.bigmodelProvider.getStream(prompt, imageUrl);
  }

  async grade(
    providerName: string,
    request: LLMGradingRequest,
  ): Promise<LLMGradingResponse> {
    const provider = this.providers.get(providerName);
    if (!provider) {
      throw new NotFoundException(`LLM Provider ${providerName} not found`);
    }
    return provider.grade(request);
  }

  async generate(
    providerName: string,
    request: LLMGenerateRequest,
  ): Promise<any> {
    const provider = this.providers.get(providerName);
    if (!provider) {
      throw new NotFoundException(`LLM Provider ${providerName} not found`);
    }
    return provider.generate(request);
  }

  async generateAll(
    requests: { provider: string; request: LLMGenerateRequest }[],
  ): Promise<any[]> {
    return Promise.all(
      requests.map(async ({ provider, request }) => {
        try {
          const result = await this.generate(provider, request);
          return { provider, success: true, ...result };
        } catch (error) {
          return { provider, success: false, error: error.message };
        }
      }),
    );
  }

  getAvailableProviders(): string[] {
    return Array.from(this.providers.keys());
  }
}
