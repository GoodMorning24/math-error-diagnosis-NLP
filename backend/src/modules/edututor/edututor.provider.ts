import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

export interface EduTutorCutQuestionsRequest {
  imageUrl: string;
  struct?: boolean;
  extractImages?: boolean;
}

export interface EduTutorCutQuestionsResponse {
  code: number;
  data: {
    questions: Array<{
      bbox: [number, number, number, number];
      imageUrl: string;
      ocrData: {
        number?: number;
        type: string;
        content: string;
        options?: string[];
      };
    }>;
    originalImageUrl: string;
  };
}

export interface EduTutorAnswerSseRequest {
  imageUrl: string;
  grade?: string;
  stage?: string;
  subject?: string;
}

@Injectable()
export class EduTutorProvider {
  private readonly logger = new Logger(EduTutorProvider.name);
  private readonly baseURL: string;
  private readonly workspaceId: string;
  private readonly apiKey: string;

  constructor(private configService: ConfigService) {
    this.baseURL =
      this.configService.get<string>('EDUTUTOR_API_URL') ||
      'https://edututor.cn-hangzhou.aliyuncs.com';
    this.workspaceId =
      this.configService.get<string>('BAILIAN_WORKSPACE_ID') || '';
    this.apiKey = this.configService.get<string>('EDUTUTOR_API_KEY') || '';
  }
  async cutQuestions(
    request: EduTutorCutQuestionsRequest,
  ): Promise<EduTutorCutQuestionsResponse> {
    try {
      this.logger.log(
        `Calling EduTutor cut_questions API for image: ${request.imageUrl}`,
      );

      const response = await axios.post(
        `${this.baseURL}/cut_questions`,
        {
          image: request.imageUrl,
          parameters: {
            struct: request.struct ?? true,
            extract_images: request.extractImages ?? true,
          },
          workspace_id: this.workspaceId,
        },
        {
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
          timeout: 60000,
        },
      );

      this.logger.log(
        `EduTutor cut_questions succeeded: ${response.data.data?.questions?.length || 0} questions found`,
      );

      return response.data;
    } catch (error: any) {
      this.logger.error(
        `EduTutor cutQuestions error: ${error.message}`,
        error.stack,
      );
      if (error.response) {
        this.logger.error(`Response status: ${error.response.status}`);
        this.logger.error(
          `Response data: ${JSON.stringify(error.response.data)}`,
        );
      }
      throw error;
    }
  }

  getAnswerSseConfig(request: EduTutorAnswerSseRequest) {
    return {
      url: `${this.baseURL}/answer_sse`,
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: {
        messages: [
          {
            content: [
              { image: request.imageUrl },
              { type: 'text', text: '回答这个问题' },
            ],
            role: 'user',
          },
        ],
        parameters: {
          grade: parseInt(request.grade || '0', 10),
          stage: request.stage || 'other',
          subject: request.subject || 'other',
        },
        workspace_id: this.workspaceId,
      },
    };
  }

  getAnswerSseUrl(imageUrl: string): string {
    return `${this.baseURL}/answer_sse`;
  }
}
