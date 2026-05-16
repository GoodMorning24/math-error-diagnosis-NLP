import { Injectable, Logger } from '@nestjs/common';
import {
  EduTutorProvider,
  EduTutorCutQuestionsRequest,
  EduTutorAnswerSseRequest,
} from './edututor.provider';

export interface RecognizedQuestion {
  number: number;
  type: string;
  content: string;
  options?: string[];
  maxScore: number;
  imageUrl: string;
  bbox: [number, number, number, number];
}

export interface CutQuestionsResult {
  success: boolean;
  originalImageUrl: string;
  questions: RecognizedQuestion[];
}

@Injectable()
export class EduTutorService {
  private readonly logger = new Logger(EduTutorService.name);

  constructor(private eduTutorProvider: EduTutorProvider) {}

  async cutQuestions(imageUrl: string): Promise<CutQuestionsResult> {
    this.logger.log(`Starting EduTutor cut_questions for image: ${imageUrl}`);

    const result = await this.eduTutorProvider.cutQuestions({
      imageUrl,
      struct: true,
      extractImages: true,
    });

    const transformedQuestions: RecognizedQuestion[] =
      result.data.questions.map((q, index) => ({
        number: q.ocrData.number || index + 1,
        type: this.mapType(q.ocrData.type),
        content: q.ocrData.content,
        options: q.ocrData.options,
        maxScore: this.getDefaultScore(this.mapType(q.ocrData.type)),
        imageUrl: q.imageUrl,
        bbox: q.bbox,
      }));

    this.logger.log(
      `Transformed ${transformedQuestions.length} questions from EduTutor response`,
    );

    return {
      success: true,
      originalImageUrl: result.data.originalImageUrl,
      questions: transformedQuestions,
    };
  }

  getAnswerSseConfig(request: EduTutorAnswerSseRequest) {
    return this.eduTutorProvider.getAnswerSseConfig(request);
  }

  getAnswerSseUrl(imageUrl: string): string {
    return this.eduTutorProvider.getAnswerSseUrl(imageUrl);
  }

  private mapType(edututorType: string): string {
    const typeMap: Record<string, string> = {
      single_choice: 'choice',
      single: 'choice',
      multiple_choice: 'multiple_choice',
      multiple: 'multiple_choice',
      fill_blank: 'fill',
      fill: 'fill',
      essay: 'essay',
      subjective: 'essay',
      answer: 'essay',
    };
    return typeMap[edututorType.toLowerCase()] || 'essay';
  }

  private getDefaultScore(type: string): number {
    const scoreMap: Record<string, number> = {
      choice: 5,
      multiple_choice: 5,
      fill: 5,
      essay: 12,
    };
    return scoreMap[type] || 10;
  }
}
