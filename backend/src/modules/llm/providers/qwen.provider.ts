import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import {
  ILLMProvider,
  LLMGradingRequest,
  LLMGradingResponse,
  LLMGenerateRequest,
} from '../interfaces/llm-provider.interface';
import { safeJsonParse } from '../../../utils/safe-json-parser';

@Injectable()
export class QwenProvider implements ILLMProvider {
  public name = 'qwen';
  private readonly logger = new Logger(QwenProvider.name);

  constructor(private configService: ConfigService) {
    this.logger.log(`Qwen Provider initialized with model: qwen-max`);
  }

  async generate(request: LLMGenerateRequest): Promise<any> {
    const {
      prompt,
      systemPrompt,
      model = 'qwen-max',
      jsonMode = true,
    } = request;

    this.logger.debug(`[${this.name.toUpperCase()}] Calling generate()`);
    this.logger.debug(`[${this.name.toUpperCase()}] Model: ${model}`);
    this.logger.debug(`[${this.name.toUpperCase()}] JSON Mode: ${jsonMode}`);
    this.logger.debug(
      `[${this.name.toUpperCase()}] Prompt length: ${prompt?.length || 0} chars`,
    );
    this.logger.debug(
      `[${this.name.toUpperCase()}] System prompt length: ${systemPrompt?.length || 0} chars`,
    );

    const apiKey = this.configService.get<string>('ALIYUN_QWEN_API_KEY');
    const baseURL =
      this.configService.get<string>('ALIYUN_QWEN_BASE_URL') ||
      'https://dashscope.aliyuncs.com/compatible-mode/v1';

    const messages: any[] = [];
    if (systemPrompt) {
      messages.push({ role: 'system', content: systemPrompt });
    }
    messages.push({ role: 'user', content: prompt });

    const startTime = Date.now();

    try {
      const response = await axios.post(
        `${baseURL}/chat/completions`,
        {
          model,
          messages,
          response_format: jsonMode ? { type: 'json_object' } : undefined,
        },
        {
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
        },
      );

      const duration = Date.now() - startTime;
      this.logger.log(
        `[${this.name.toUpperCase()}] generate() completed in ${duration}ms`,
      );
      this.logger.debug(
        `[${this.name.toUpperCase()}] Response length: ${response.data.choices[0].message.content?.length || 0} chars`,
      );

      return {
        content: response.data.choices[0].message.content,
        rawResponse: response.data,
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
      model = 'qwen-max',
      jsonMode = true,
    } = request;

    this.logger.debug(`[${this.name.toUpperCase()}] Calling generateStream()`);

    const apiKey = this.configService.get<string>('ALIYUN_QWEN_API_KEY');
    const baseURL =
      this.configService.get<string>('ALIYUN_QWEN_BASE_URL') ||
      'https://dashscope.aliyuncs.com/compatible-mode/v1';

    const messages: any[] = [];
    if (systemPrompt) {
      messages.push({ role: 'system', content: systemPrompt });
    }
    messages.push({ role: 'user', content: prompt });

    try {
      // Use axios for streaming request
      // Qwen compatible-mode uses OpenAI format
      const response = await axios.post(
        `${baseURL}/chat/completions`,
        {
          model,
          messages,
          response_format: jsonMode ? { type: 'json_object' } : undefined,
          stream: true,
        },
        {
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          responseType: 'stream',
        },
      );

      // Return the axios stream
      // We need to transform it to an async iterator for the service to consume uniformly
      return this.transformAxiosStream(response.data);
    } catch (error) {
      this.logger.error(
        `[${this.name.toUpperCase()}] generateStream() failed: ${error.message}`,
      );
      throw error;
    }
  }

  private async *transformAxiosStream(stream: any) {
    for await (const chunk of stream) {
      const lines = chunk.toString().split('\n');
      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const data = line.slice(6);
          if (data === '[DONE]') return;
          try {
            const json = JSON.parse(data);
            yield json;
          } catch (e) {
            // ignore partial json
          }
        }
      }
    }
  }

  async grade(request: LLMGradingRequest): Promise<LLMGradingResponse> {
    const {
      question,
      studentAnswer,
      promptTemplate,
      model = 'qwen-max',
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

    const apiKey = this.configService.get<string>('ALIYUN_QWEN_API_KEY');
    const baseURL =
      this.configService.get<string>('ALIYUN_QWEN_BASE_URL') ||
      'https://dashscope.aliyuncs.com/compatible-mode/v1';

    const startTime = Date.now();

    try {
      const response = await axios.post(
        `${baseURL}/chat/completions`,
        {
          model,
          messages: [
            {
              role: 'system',
              content:
                'You are an expert high school math teacher in China. Grade the student answer based on the provided question and scoring criteria.',
            },
            { role: 'user', content: prompt },
          ],
          response_format: { type: 'json_object' },
        },
        {
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
        },
      );

      const duration = Date.now() - startTime;
      const content = safeJsonParse<any>(
        response.data.choices[0].message.content,
      );

      if (!content) {
        this.logger.error(
          `[${this.name.toUpperCase()}] Failed to parse JSON response`,
        );
        return {
          score: 0,
          feedback: 'Failed to parse response',
          reasoning: response.data.choices[0].message.content,
          rawResponse: response.data,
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
        rawResponse: response.data,
      };
    } catch (error) {
      this.logger.error(
        `[${this.name.toUpperCase()}] grade() failed: ${error.message}`,
      );
      throw error;
    }
  }
}
