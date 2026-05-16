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
export class OpenAIProvider implements ILLMProvider {
  private client: OpenAI | null = null;
  public name = 'openai';
  private readonly logger = new Logger(OpenAIProvider.name);

  constructor(private configService: ConfigService) {
    this.logger.log(`OpenAI Provider initialized with model: gpt-4o`);
  }

  private getClient(): OpenAI {
    if (!this.client) {
      const apiKey = this.configService.get<string>('OPENAI_API_KEY');
      if (!apiKey) {
        throw new Error('OPENAI_API_KEY is not configured');
      }
      this.client = new OpenAI({
        apiKey,
        baseURL: this.configService.get<string>('OPENAI_BASE_URL'),
      });
    }
    return this.client;
  }

  async generate(request: LLMGenerateRequest): Promise<any> {
    const {
      prompt,
      systemPrompt,
      model = 'gpt-4o',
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

    if (images && images.length > 0) {
      const userContent: any[] = [{ type: 'text', text: prompt }];
      images.forEach((img) => {
        userContent.push({
          type: 'image_url',
          image_url: { url: img },
        });
      });
      messages.push({ role: 'user', content: userContent });
    } else {
      messages.push({ role: 'user', content: prompt });
    }

    try {
      const response = await this.getClient().chat.completions.create({
        model,
        messages,
        response_format: jsonMode ? { type: 'json_object' } : undefined,
      });

      const duration = Date.now() - startTime;
      this.logger.log(
        `[${this.name.toUpperCase()}] generate() completed in ${duration}ms`,
      );
      this.logger.debug(
        `[${this.name.toUpperCase()}] Response length: ${response.choices[0].message.content?.length || 0} chars`,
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

  async grade(request: LLMGradingRequest): Promise<LLMGradingResponse> {
    const {
      question,
      studentAnswer,
      promptTemplate,
      model = 'gpt-4o',
    } = request;

    this.logger.debug(`[${this.name.toUpperCase()}] Calling grade()`);
    this.logger.debug(`[${this.name.toUpperCase()}] Model: ${model}`);
    this.logger.debug(
      `[${this.name.toUpperCase()}] Max Score: ${question.maxScore}`,
    );
    this.logger.debug(
      `[${this.name.toUpperCase()}] Student answer length: ${studentAnswer?.length || 0} chars`,
    );

    // Replace placeholders in prompt template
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

    // If it's a geometry question with an image, and the model supports vision
    if (
      question.imageUrl &&
      (model.includes('vision') || model.includes('gpt-4o'))
    ) {
      messages[1].content = [
        { type: 'text', text: prompt },
        { type: 'image_url', image_url: { url: question.imageUrl } },
      ];
    }

    const startTime = Date.now();

    try {
      const response = await this.getClient().chat.completions.create({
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
