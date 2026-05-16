import { Question } from '../../../shared/types';

export interface LLMGradingRequest {
  question: Question;
  studentAnswer: string;
  promptTemplate: string;
  model?: string;
  imageUrl?: string;
}

export interface LLMGradingResponse {
  score: number;
  feedback: string;
  reasoning?: string;
  rawResponse: any;
}

export interface LLMGenerateRequest {
  prompt: string;
  systemPrompt?: string;
  model?: string;
  jsonMode?: boolean;
  images?: string[];
  attachments?: {
    name: string;
    data: Buffer;
    mimeType: string;
  }[];
  maxTokens?: number;
}

export interface ILLMProvider {
  name: string;
  grade(request: LLMGradingRequest): Promise<LLMGradingResponse>;
  generate(request: LLMGenerateRequest): Promise<any>;
  generateStream?(request: LLMGenerateRequest): Promise<any>; // Return a readable stream or async iterator
}
