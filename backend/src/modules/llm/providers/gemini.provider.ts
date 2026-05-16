import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenerativeAI } from '@google/generative-ai';
import {
  ILLMProvider,
  LLMGradingRequest,
  LLMGradingResponse,
  LLMGenerateRequest,
} from '../interfaces/llm-provider.interface';
import { safeJsonParse } from '../../../utils/safe-json-parser';

@Injectable()
export class GeminiProvider implements ILLMProvider {
  private client: GoogleGenerativeAI | null = null;
  public name = 'gemini';
  private readonly logger = new Logger(GeminiProvider.name);

  constructor(private configService: ConfigService) {
    this.logger.log(`Gemini Provider initialized with model: gemini-1.5-flash`);
  }

  private getClient(): GoogleGenerativeAI {
    if (!this.client) {
      const apiKey = this.configService.get<string>('GEMINI_API_KEY');
      if (!apiKey) {
        throw new Error('GEMINI_API_KEY is not configured');
      }
      this.client = new GoogleGenerativeAI(apiKey);
    }
    return this.client;
  }

  async generate(request: LLMGenerateRequest): Promise<any> {
    const {
      prompt,
      systemPrompt,
      model = 'gemini-1.5-flash',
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

    const startTime = Date.now();

    const genAI = this.getClient();
    const aiModel = genAI.getGenerativeModel({ model });

    let fullPrompt = prompt;
    if (systemPrompt) {
      fullPrompt = `${systemPrompt}\n\n${prompt}`;
    }

    try {
      const response = await aiModel.generateContent(fullPrompt);

      const duration = Date.now() - startTime;
      this.logger.log(
        `[${this.name.toUpperCase()}] generate() completed in ${duration}ms`,
      );
      this.logger.debug(
        `[${this.name.toUpperCase()}] Response length: ${response.response.text()?.length || 0} chars`,
      );

      return {
        content: response.response.text(),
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
      model = 'gemini-1.5-flash',
      jsonMode = true,
    } = request;

    this.logger.debug(`[${this.name.toUpperCase()}] Calling generateStream()`);

    const apiKey = this.configService.get<string>('GEMINI_API_KEY');
    if (!apiKey) throw new Error('GEMINI_API_KEY is not configured');

    const baseUrl =
      this.configService.get<string>('GEMINI_BASE_URL') ||
      'https://generativelanguage.googleapis.com';

    // Build prompt for Gemini REST API
    const contents = [];
    if (systemPrompt) {
      // Gemini doesn't strictly have system prompt in standard structure for all models,
      // but we can prepend it or use system_instruction if supported.
      // Prepending is safer for generic compatibility.
      contents.push({ role: 'user', parts: [{ text: systemPrompt }] });
      contents.push({ role: 'model', parts: [{ text: 'Ok.' }] });
    }
    contents.push({ role: 'user', parts: [{ text: prompt }] });

    try {
      // Use axios for direct REST API call
      const axios = require('axios'); // Dynamic import or ensure imported at top
      const response = await axios.post(
        `${baseUrl}/v1beta/models/${model}:streamGenerateContent?key=${apiKey}&alt=sse`,
        { contents },
        {
          headers: { 'Content-Type': 'application/json' },
          responseType: 'stream',
        },
      );

      return this.transformGeminiAxiosStream(response.data);
    } catch (error) {
      this.logger.error(
        `[${this.name.toUpperCase()}] generateStream() failed: ${error.message}`,
      );
      throw error;
    }
  }

  private async *transformGeminiAxiosStream(stream: any) {
    for await (const chunk of stream) {
      const lines = chunk.toString().split('\n');
      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const data = line.slice(6).trim();
          if (data === '[DONE]') return; // Gemini usually sends valid JSONs, not [DONE], but standard SSE might.
          // Gemini SSE: data: {...}
          try {
            const json = JSON.parse(data);
            // Extract text
            const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
            if (text) {
              yield {
                choices: [
                  {
                    delta: { content: text },
                  },
                ],
              };
            }
          } catch (e) {
            // ignore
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
      model = 'gemini-1.5-flash',
    } = request;

    this.logger.debug(`[${this.name.toUpperCase()}] Calling grade()`);
    this.logger.debug(`[${this.name.toUpperCase()}] Model: ${model}`);
    this.logger.debug(
      `[${this.name.toUpperCase()}] Max Score: ${question.maxScore}`,
    );
    this.logger.debug(
      `[${this.name.toUpperCase()}] Student answer length: ${studentAnswer?.length || 0} chars`,
    );

    const genAI = this.getClient();
    const aiModel = genAI.getGenerativeModel({ model });

    // Replace placeholders in prompt template
    let prompt = promptTemplate
      .replace('{{questionContent}}', question.content)
      .replace('{{standardAnswer}}', question.standardAnswer || '')
      .replace('{{standardLatex}}', question.standardLatex || '')
      .replace('{{scoringCriteria}}', question.scoringCriteria || '')
      .replace('{{maxScore}}', question.maxScore.toString())
      .replace('{{studentAnswer}}', studentAnswer);

    // Add system instruction
    prompt = `You are an expert high school math teacher in China. Grade the student answer based on the provided question and scoring criteria.

IMPORTANT: Your response must be a valid JSON object with the following structure:
{
  "score": <number between 0 and maxScore>,
  "feedback": "<brief feedback to student>",
  "reasoning": "<your reasoning for the score>"
}

${prompt}`;

    const startTime = Date.now();

    try {
      // Handle image input for vision models
      if (question.imageUrl && model.includes('vision')) {
        const imagePart = {
          inlineData: {
            data: question.imageUrl.split(',')[1] || question.imageUrl,
            mimeType: 'image/jpeg',
          },
        };
        const response = await aiModel.generateContent([prompt, imagePart]);
        const duration = Date.now() - startTime;
        const text = response.response.text();

        const content = safeJsonParse<any>(text);

        if (!content) {
          this.logger.error(
            `[${this.name.toUpperCase()}] Failed to parse JSON response`,
          );
          return {
            score: 0,
            feedback: 'Failed to parse response',
            reasoning: text,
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
          score: content.score || 0,
          feedback: content.feedback || '',
          reasoning: content.reasoning || text,
          rawResponse: response,
        };
      }

      const response = await aiModel.generateContent(prompt);
      const duration = Date.now() - startTime;
      const text = response.response.text();

      const content = safeJsonParse<any>(text);

      if (!content) {
        this.logger.error(
          `[${this.name.toUpperCase()}] Failed to parse JSON response`,
        );
        return {
          score: 0,
          feedback: 'Failed to parse response',
          reasoning: text,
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
        score: content.score || 0,
        feedback: content.feedback || '',
        reasoning: content.reasoning || text,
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
