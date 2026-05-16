import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import {
  ILLMProvider,
  LLMGradingRequest,
  LLMGradingResponse,
  LLMGenerateRequest,
} from '../interfaces/llm-provider.interface';

@Injectable()
export class BigModelProvider implements ILLMProvider {
  public name = 'bigmodel';
  private readonly logger = new Logger(BigModelProvider.name);
  private apiKey: string;
  private agentId = 'intelligent_education_solve_agent';
  private readonly correctionAgentId = 'intelligent_education_correction_agent';
  private readonly pollingAgentId = 'intelligent_education_correction_polling';

  constructor(private configService: ConfigService) {
    this.apiKey = this.configService.get<string>('BIGMODEL_API_KEY');
  }

  async generate(request: LLMGenerateRequest): Promise<any> {
    const { prompt, images } = request;

    this.logger.debug(`[${this.name.toUpperCase()}] Calling generate()`);
    if (!this.apiKey) {
      throw new Error('BIGMODEL_API_KEY is not configured');
    }

    // BigModel Agent Restriction: content list size 1. Image OR Text.
    // We prioritize Image if available, as this is likely a visual task.
    // If image is provided, we can't send the prompt text in the same message content object.

    let contentObj: any;
    if (images && images.length > 0) {
      // Use the first image. Ensure it's a URL.
      // If it's a Base64 data URI, BigModel might accept it if it's < 10MB,
      // but usually 'image_url' implies HTTP URL.
      // We will assume ExamService passes a valid URL or Base64 that works.
      contentObj = { type: 'image_url', image_url: images[0] };
      this.logger.debug(`[${this.name.toUpperCase()}] Using Image input`);
    } else {
      contentObj = { type: 'text', text: prompt };
      this.logger.debug(`[${this.name.toUpperCase()}] Using Text input`);
    }

    const payload = {
      agent_id: this.agentId,
      messages: [{ role: 'user', content: [contentObj] }],
    };

    try {
      this.logger.debug(
        `[${this.name.toUpperCase()}] Sending request to agent...`,
      );
      const response = await axios.post(
        'https://open.bigmodel.cn/api/v1/agents',
        payload,
        {
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
          responseType: 'stream',
        },
      );

      // Handle SSE Stream
      const result = await this.processStream(response.data);

      this.logger.log(
        `[${this.name.toUpperCase()}] generate() completed. Length: ${result.length}`,
      );

      return {
        content: result,
        rawResponse: result,
      };
    } catch (error) {
      this.logger.error(
        `[${this.name.toUpperCase()}] generate() failed: ${error.message}`,
      );
      if (error.response) {
        this.logger.error(`Status: ${error.response.status}`);
        // Consume stream to avoid hanging?
        // In axios node stream, we might need to listen to data/end.
      }
      throw error;
    }
  }

  private processStream(stream: any): Promise<string> {
    return new Promise((resolve, reject) => {
      let fullText = '';
      stream.on('data', (chunk: Buffer) => {
        const lines = chunk.toString().split('\n');
        for (const line of lines) {
          if (line.startsWith('data:')) {
            const dataStr = line.substring(5).trim();
            if (dataStr === '[DONE]') continue;
            try {
              // The data payload might be just the text delta or a JSON object?
              // Standard SSE from LLMs often sends JSON with delta content.
              // But some agents send plain text?
              // Doc says "Response Format: Stream Event".
              // Usually it's JSON.
              const json = JSON.parse(dataStr);
              // Check structure. Zhipu/GLM usually: choices[0].delta.content
              if (
                json.choices &&
                json.choices[0] &&
                json.choices[0].delta &&
                json.choices[0].delta.content
              ) {
                fullText += json.choices[0].delta.content;
              } else if (json.content) {
                fullText += json.content; // Some formats
              }
            } catch (e) {
              // If not JSON, maybe plain text? Or ignore.
              // this.logger.warn('Failed to parse SSE data chunk JSON', dataStr);
            }
          }
        }
      });

      stream.on('end', () => {
        resolve(fullText);
      });

      stream.on('error', (err) => {
        reject(err);
      });
    });
  }

  async generateStream(request: LLMGenerateRequest): Promise<any> {
    const { prompt, images } = request;
    // BigModel provider expects 1 image max
    const imageUrl = images && images.length > 0 ? images[0] : undefined;

    const stream = await this.getStream(prompt, imageUrl);

    // Transform to standard async iterator format for generic consumption
    return this.transformBigModelStream(stream);
  }

  private async *transformBigModelStream(stream: any) {
    for await (const chunk of stream) {
      const lines = chunk.toString().split('\n');
      for (const line of lines) {
        if (line.startsWith('data:')) {
          const dataStr = line.substring(5).trim();
          if (dataStr === '[DONE]') return;
          try {
            const json = JSON.parse(dataStr);
            let content = '';

            // Check structure
            if (
              json.choices &&
              json.choices[0] &&
              json.choices[0].delta &&
              json.choices[0].delta.content
            ) {
              content = json.choices[0].delta.content;
            } else if (
              json.choices &&
              json.choices[0] &&
              json.choices[0].messages &&
              json.choices[0].messages[0]?.content?.text
            ) {
              content = json.choices[0].messages[0].content.text;
            } else if (json.content) {
              content = json.content;
            }

            if (content) {
              yield {
                choices: [
                  {
                    delta: { content },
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

  async getStream(prompt: string, imageUrl?: string): Promise<any> {
    if (!this.apiKey) {
      throw new Error('BIGMODEL_API_KEY is not configured');
    }

    let contentObj: any;
    if (imageUrl) {
      contentObj = { type: 'image_url', image_url: imageUrl };
    } else {
      contentObj = { type: 'text', text: prompt };
    }

    const payload = {
      agent_id: this.agentId,
      messages: [{ role: 'user', content: [contentObj] }],
    };

    try {
      const response = await axios.post(
        'https://open.bigmodel.cn/api/v1/agents',
        payload,
        {
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
          responseType: 'stream',
        },
      );
      return response.data;
    } catch (error) {
      this.logger.error(`getStream failed: ${error.message}`);
      throw error;
    }
  }

  async grade(request: LLMGradingRequest): Promise<LLMGradingResponse> {
    const { question, studentAnswer, promptTemplate, imageUrl } = request;

    // Use specialized Homework Correction Agent if image is provided
    if (imageUrl) {
      try {
        this.logger.debug(
          `[${this.name.toUpperCase()}] Using Homework Correction Agent for image: ${imageUrl}`,
        );
        return await this.homeworkCorrectionGrade(request);
      } catch (error) {
        this.logger.warn(
          `Homework Correction Agent failed, falling back to Solve Agent: ${error.message}`,
        );
        // Fallback to text-based grading if image grading fails
      }
    }

    // Construct prompt by replacing placeholders (Legacy/Text Fallback)
    const prompt = promptTemplate
      .replace('{{questionContent}}', question.content)
      .replace('{{standardAnswer}}', question.standardAnswer || '无')
      .replace(
        '{{scoringCriteria}}',
        question.scoringCriteria || '参考标准答案给分',
      )
      .replace('{{studentAnswer}}', studentAnswer)
      .replace('{{maxScore}}', question.maxScore.toString());

    this.logger.debug(
      `[${this.name.toUpperCase()}] Calling grade() with solve agent`,
    );

    const result = await this.generate({ prompt });

    try {
      // Find JSON block in content if LLM didn't return pure JSON
      let content = result.content;
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        content = jsonMatch[0];
      }

      const parsed = JSON.parse(content);
      return {
        score: parsed.score,
        feedback: parsed.feedback,
        reasoning: parsed.reasoning,
        rawResponse: result.rawResponse,
      };
    } catch (error) {
      this.logger.error(`Failed to parse agent response: ${result.content}`);
      return {
        score: 0,
        feedback: 'AI 评分解析失败: ' + result.content,
        reasoning: '解析错误',
        rawResponse: result.rawResponse,
      };
    }
  }

  /**
   * Implementation of the BigModel Homework Correction Flow:
   * 1. intelligent_education_correction_agent (Base correction)
   * 2. intelligent_education_correction_polling (Model correction for unfinished items)
   */
  private async homeworkCorrectionGrade(
    request: LLMGradingRequest,
  ): Promise<LLMGradingResponse> {
    const { imageUrl, question } = request;

    // Step 1: Base Correction
    const basePayload = {
      agent_id: this.correctionAgentId,
      messages: [
        {
          role: 'user',
          content: [{ type: 'image_url', image_url: imageUrl }],
        },
      ],
    };

    const baseRes = await axios.post(
      'https://open.bigmodel.cn/api/v1/agents',
      basePayload,
      {
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
      },
    );

    // The agent response for correction is usually a single JSON object in the content
    // Note: Zhipu might return it as a stream or a direct object depending on usage.
    // Documentation says it's synchronous for this specific agent.
    const baseContent = baseRes.data.choices[0].message.content;
    const baseData =
      typeof baseContent === 'string' ? JSON.parse(baseContent) : baseContent;

    const traceId = baseData.trace_id;
    const imageId = baseData.image_id;
    const results = baseData.results || [];

    if (!results.length) {
      throw new Error('No correction results returned from agent');
    }

    // Since our system grades one slice per call, we pick the most relevant result.
    // Usually there's only one if it's a pre-sliced image.
    let item = results[0];

    // Step 2: If is_finish is 0, call the Polling Agent for model-based correction
    if (item.is_finish === 0) {
      this.logger.debug(
        `[${this.name.toUpperCase()}] Result unfinished (is_finish=0), calling polling agent...`,
      );
      const pollingPayload = {
        agent_id: this.pollingAgentId,
        custom_variables: {
          trace_id: traceId,
          images: [{ image_id: imageId, uuids: [item.uuid] }],
        },
      };

      const pollingRes = await axios.post(
        'https://open.bigmodel.cn/api/v1/agents/async-result',
        pollingPayload,
        {
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
        },
      );

      const pollData = pollingRes.data;
      // Extract result from polling data
      if (pollData && pollData.results && pollData.results.length > 0) {
        item = pollData.results[0];
      }
    }

    // Map BigModel result format to our LLMGradingResponse
    // BigModel Correction result usually contains: score_status (1-correct, 2-incorrect, 3-partial), score, etc.
    let finalScore = 0;
    if (item.score !== undefined) {
      finalScore = Number(item.score);
    } else if (item.score_status === 1) {
      finalScore = question.maxScore;
    } else if (item.score_status === 3) {
      finalScore = Math.floor(question.maxScore / 2); // Default half for partial
    }

    return {
      score: finalScore,
      feedback:
        item.comment || (item.score_status === 1 ? '回答正确' : '回答错误'),
      reasoning: item.analysis || item.content_ocr || '基于图像识别的自动批改',
      rawResponse: { baseData, item },
    };
  }
}
