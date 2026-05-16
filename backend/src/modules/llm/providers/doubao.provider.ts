import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import {
  ILLMProvider,
  LLMGradingRequest,
  LLMGradingResponse,
  LLMGenerateRequest,
} from '../interfaces/llm-provider.interface';
import { safeJsonParse } from '../../../utils/safe-json-parser';

@Injectable()
export class DoubaoProvider implements ILLMProvider {
  private client: OpenAI | null = null;
  public name = 'doubao';
  private readonly logger = new Logger(DoubaoProvider.name);

  constructor(private configService: ConfigService) {
    this.logger.log(
      `Doubao Provider initialized with model: doubao-seed-1-6-251015`,
    );
  }

  private getClient(): OpenAI {
    if (!this.client) {
      const apiKey = this.configService.get<string>('DOUBAO_API_KEY');
      if (!apiKey) {
        throw new Error('DOUBAO_API_KEY is not configured');
      }
      this.client = new OpenAI({
        apiKey,
        baseURL: 'https://ark.cn-beijing.volces.com/api/v3',
        timeout: 30 * 60 * 1000, // 30 minutes
      });
    }
    return this.client;
  }

  async generate(request: LLMGenerateRequest): Promise<any> {
    const {
      prompt,
      systemPrompt,
      model = 'doubao-seed-2-0-pro-260215',
      jsonMode = true,
      images,
      maxTokens,
    } = request;

    this.logger.debug(`[${this.name.toUpperCase()}] Calling generate()`);
    this.logger.debug(`[${this.name.toUpperCase()}] Model: ${model}`);
    this.logger.debug(`[${this.name.toUpperCase()}] JSON Mode: ${jsonMode}`);
    this.logger.debug(
      `[${this.name.toUpperCase()}] Images: ${images?.length || 0}`,
    );
    this.logger.debug(
      `[${this.name.toUpperCase()}] Max Tokens: ${maxTokens || 'default'}`,
    );

    const messages: any[] = [];
    if (systemPrompt) {
      messages.push({ role: 'system', content: systemPrompt });
    }

    if (images && images.length > 0) {
      const userContent: any[] = [];
      images.forEach((img) => {
        userContent.push({
          type: 'image_url',
          image_url: { url: img },
        });
      });
      userContent.push({ type: 'text', text: prompt });
      messages.push({ role: 'user', content: userContent });
    } else {
      messages.push({ role: 'user', content: prompt });
    }

    try {
      const response = await this.getClient().chat.completions.create({
        model,
        messages,
        response_format: jsonMode ? { type: 'json_object' } : undefined,
        max_tokens: maxTokens || 4096,
        reasoning_effort: 'medium',
      } as any);

      const message = response.choices[0].message as any;

      return {
        content: message.content,
        reasoning_content: message.reasoning_content,
        rawResponse: response,
      };
    } catch (error) {
      this.logger.error(
        `[${this.name.toUpperCase()}] generate() failed: ${error.message}`,
      );
      throw error;
    }
  }

  async generateStream(request: LLMGenerateRequest): Promise<any> {
    const {
      prompt,
      systemPrompt,
      model = 'doubao-seed-2-0-pro-260215',
      jsonMode = true,
      images,
      maxTokens,
    } = request;

    this.logger.debug(`[${this.name.toUpperCase()}] Calling generateStream()`);

    const messages: any[] = [];
    if (systemPrompt) {
      messages.push({ role: 'system', content: systemPrompt });
    }

    if (images && images.length > 0) {
      const userContent: any[] = [];
      images.forEach((img) => {
        userContent.push({
          type: 'image_url',
          image_url: { url: img },
        });
      });
      userContent.push({ type: 'text', text: prompt });
      messages.push({ role: 'user', content: userContent });
    } else {
      messages.push({ role: 'user', content: prompt });
    }

    try {
      const stream = await this.getClient().chat.completions.create({
        model,
        messages,
        response_format: jsonMode ? { type: 'json_object' } : undefined,
        max_tokens: maxTokens || 4096,
        stream: true,
      } as any);

      return stream;
    } catch (error) {
      this.logger.error(
        `[${this.name.toUpperCase()}] generateStream() failed: ${error.message}`,
      );
      throw error;
    }
  }

  async grade(request: LLMGradingRequest): Promise<LLMGradingResponse> {
    const {
      question,
      studentAnswer,
      promptTemplate,
      model = 'doubao-seed-2-0-pro-260215',
    } = request;

    this.logger.debug(`[${this.name.toUpperCase()}] Calling grade()`);
    this.logger.debug(`[${this.name.toUpperCase()}] Model: ${model}`);
    this.logger.debug(
      `[${this.name.toUpperCase()}] Max Score: ${question.maxScore}`,
    );
    this.logger.debug(
      `[${this.name.toUpperCase()}] Student answer length: ${studentAnswer?.length || 0} chars`,
    );

    const prompt = promptTemplate
      .replace('{{questionContent}}', question.content)
      .replace('{{standardAnswer}}', question.standardAnswer || '')
      .replace('{{standardLatex}}', question.standardLatex || '')
      .replace('{{scoringCriteria}}', question.scoringCriteria || '')
      .replace('{{maxScore}}', question.maxScore.toString())
      .replace('{{studentAnswer}}', studentAnswer);

    const messages: any[] = [
      {
        role: 'system',
        content:
          'You are an expert high school math teacher in China. Grade the student answer based on the provided question and scoring criteria.',
      },
      { role: 'user', content: prompt },
    ];

    const startTime = Date.now();

    try {
      const response = await this.getClient().chat.completions.create({
        model,
        messages,
        response_format: { type: 'json_object' },
        reasoning_effort: 'medium',
      } as any);

      const duration = Date.now() - startTime;
      const message = response.choices[0].message as any;
      const content = safeJsonParse<any>(message.content || '{}');

      if (!content) {
        this.logger.error(
          `[${this.name.toUpperCase()}] Failed to parse JSON response`,
        );
        return {
          score: 0,
          feedback: 'Failed to parse response',
          reasoning: message.content || message.reasoning_content,
          rawResponse: response,
        };
      }

      this.logger.log(
        `[${this.name.toUpperCase()}] grade() completed in ${duration}ms, Score: ${content.score}/${question.maxScore}`,
      );
      this.logger.debug(
        `[${this.name.toUpperCase()}] Feedback: ${content.feedback?.substring(0, 100)}...`,
      );

      return {
        score: content.score,
        feedback: content.feedback,
        reasoning: message.reasoning_content || content.reasoning,
        rawResponse: response,
      };
    } catch (error) {
      this.logger.error(
        `[${this.name.toUpperCase()}] grade() failed: ${error.message}`,
      );
      throw error;
    }
  }
}
