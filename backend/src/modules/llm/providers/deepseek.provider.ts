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
export class DeepSeekProvider implements ILLMProvider {
  private client: OpenAI;
  public name = 'deepseek';
  private readonly logger = new Logger(DeepSeekProvider.name);

  constructor(private configService: ConfigService) {
    this.client = new OpenAI({
      apiKey: this.configService.get<string>('LLM_API_KEY'),
      baseURL: 'https://api.deepseek.com',
      // baseURL:  'https://api.deepseek.com/v3.2_speciale_expires_on_20251215',
    });
    this.logger.log(`DeepSeek Provider initialized with model: deepseek-chat`);
  }

  async generate(request: LLMGenerateRequest): Promise<any> {
    const {
      prompt,
      systemPrompt,
      model = 'deepseek-chat',
      jsonMode = true,
      images,
    } = request;

    this.logger.debug(`[${this.name.toUpperCase()}] Calling generate()`);
    this.logger.debug(`[${this.name.toUpperCase()}] Model: ${model}`);
    this.logger.debug(`[${this.name.toUpperCase()}] JSON Mode: ${jsonMode}`);
    this.logger.debug(
      `[${this.name.toUpperCase()}] Images: ${images?.length || 0}`,
    );
    this.logger.debug(
      `[${this.name.toUpperCase()}] Prompt length: ${prompt?.length || 0} chars`,
    );
    this.logger.debug(
      `[${this.name.toUpperCase()}] System prompt length: ${systemPrompt?.length || 0} chars`,
    );

    const startTime = Date.now();

    const messages: any[] = [];
    if (systemPrompt) {
      messages.push({ role: 'system', content: systemPrompt });
    }

    // DeepSeek Chat currently does not support image input
    messages.push({ role: 'user', content: prompt });

    try {
      const response = await this.client.chat.completions.create({
        model,
        messages,
        response_format: jsonMode ? { type: 'json_object' } : undefined,
        max_tokens: 4000,
      });

      const duration = Date.now() - startTime;
      this.logger.log(
        `[${this.name.toUpperCase()}] generate() completed in ${duration}ms`,
      );
      this.logger.debug(
        `[${this.name.toUpperCase()}] Response length: ${response.choices[0].message.content?.length || 0} chars`,
      );
      this.logger.debug(
        `[${this.name.toUpperCase()}] Usage: ${JSON.stringify(response.usage)}`,
      );

      return {
        content: response.choices[0].message.content,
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
      model = 'deepseek-chat',
      jsonMode = true,
      images,
    } = request;

    this.logger.debug(`[${this.name.toUpperCase()}] Calling generateStream()`);

    const messages: any[] = [];
    if (systemPrompt) {
      messages.push({ role: 'system', content: systemPrompt });
    }

    // DeepSeek Chat currently does not support image input
    messages.push({ role: 'user', content: prompt });

    try {
      const stream = await this.client.chat.completions.create({
        model,
        messages,
        response_format: jsonMode ? { type: 'json_object' } : undefined,
        max_tokens: 4000,
        stream: true,
      });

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
      model = 'deepseek-chat',
    } = request;

    this.logger.debug(`[${this.name.toUpperCase()}] Calling grade()`);
    this.logger.debug(`[${this.name.toUpperCase()}] Model: ${model}`);
    this.logger.debug(
      `[${this.name.toUpperCase()}] Max Score: ${question.maxScore}`,
    );
    this.logger.debug(
      `[${this.name.toUpperCase()}] Student answer length: ${studentAnswer?.length || 0} chars`,
    );

    const startTime = Date.now();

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
          'You are an expert high school math teacher in China. Grade the student answer based on the provided question and scoring criteria. Return the result in JSON format with keys: score, feedback, reasoning.',
      },
      { role: 'user', content: prompt },
    ];

    try {
      const response = await this.client.chat.completions.create({
        model,
        messages,
        response_format: { type: 'json_object' },
      });

      const duration = Date.now() - startTime;
      const content = safeJsonParse<any>(response.choices[0].message.content);

      if (!content) {
        this.logger.error(
          `[${this.name.toUpperCase()}] Failed to parse JSON response`,
        );
        return {
          score: 0,
          feedback: 'Failed to parse response',
          reasoning: response.choices[0].message.content,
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
        reasoning: content.reasoning,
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
