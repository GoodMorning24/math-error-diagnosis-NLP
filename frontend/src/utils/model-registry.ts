/**
 * AI Model Registry
 * Centralized configuration for available AI models
 */

import type { AIModel } from '@/types/ai';

/**
 * Available AI models for question solving
 * Only these 3 models are supported - unified flow for all
 */
export const AI_MODEL_REGISTRY: AIModel[] = [
  {
    id: 'deepseek',
    name: 'DeepSeek-V3',
    provider: 'deepseek',
    streamEndpoint: '/api/exams/solve-question-stream',
    outputFormat: 'text',
  },
  {
    id: 'doubao',
    name: '豆包',
    provider: 'doubao',
    streamEndpoint: '/api/exams/solve-question-stream',
    outputFormat: 'text',
  },
  {
    id: 'bigmodel',
    name: '智谱智能体',
    provider: 'bigmodel',
    streamEndpoint: '/api/exams/solve-question-stream',
    outputFormat: 'structured',  // BigModel returns structured JSON
  },
];

/**
 * Get model by provider
 */
export function getModelByProvider(provider: string): AIModel | undefined {
  return AI_MODEL_REGISTRY.find(m => m.provider === provider);
}

/**
 * Get model by id
 */
export function getModelById(id: string): AIModel | undefined {
  return AI_MODEL_REGISTRY.find(m => m.id === id);
}

/**
 * Get all available model names for display
 */
export function getAvailableModelNames(): string[] {
  return AI_MODEL_REGISTRY.map(m => m.name);
}

/**
 * Get provider name for display
 */
export function getProviderName(provider: string): string {
  const model = getModelByProvider(provider);
  return model?.name || provider;
}
