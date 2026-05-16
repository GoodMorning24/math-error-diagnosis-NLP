/**
 * AI Model Composable
 * Unified AI model handling for deepseek, doubao, and bigmodel
 */

import { type Ref } from 'vue';
import { SSE } from 'sse.js';
import axios from 'axios';
import type { AIResult } from '@/types/ai';
import { getModelByProvider } from '@/utils/model-registry';
import type { Question } from '@/shared/types';

export interface UseAIModelOptions {
  baseUrl?: string;
}

export interface UseAIModelReturn {
  solveQuestion: (
    question: Question,
    provider: string,
    onChunk: (chunk: string, provider: string) => void,
    onComplete: (result: AIResult) => void,
    onError: (error: string) => void
  ) => SSE | null;
  abortGeneration: (provider: string) => void;
}

/**
 * Composable for unified AI model handling
 * All 3 models (deepseek, doubao, bigmodel) use the same flow
 */
export function useAIModel(examId: Ref<string>, options: UseAIModelOptions = {}): UseAIModelReturn {
  const { baseUrl = '' } = options;

  // Track active event sources for abort capability
  const activeEventSources = new Map<string, SSE>();

  /**
   * Solve a question using the specified AI model
   * Uses SSE streaming for real-time response
   */
  const solveQuestion = (
    question: Question,
    provider: string,
    onChunk: (chunk: string, provider: string) => void,
    onComplete: (result: AIResult) => void,
    onError: (error: string) => void
  ): SSE | null => {
    const model = getModelByProvider(provider);
    if (!model) {
      onError(`Unknown provider: ${provider}`);
      return null;
    }

    // Abort any existing connection for this provider
    abortGeneration(provider);

    const url = `${baseUrl}${model.streamEndpoint}`;
    const eventSource = new SSE(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      payload: JSON.stringify({
        examId: examId.value,
        questionNumber: question.number,
        provider,
        questionContent: question.content,
        includeImage: !!question.imageUrl,
      }),
    });

    activeEventSources.set(provider, eventSource);

    let fullReasoning = '';
    let fullAnswer = '';

    eventSource.addEventListener('message', (e: any) => {
      try {
        const chunk = e.data;
        if (!chunk) return;

        // Check for stream end marker
        if (chunk === '[DONE]') {
          activeEventSources.delete(provider);
          eventSource.close();

          // Parse final result to extract answer
          const parsed = parseResult(fullReasoning, model.outputFormat);
          const answer = parsed.answer || fullAnswer || '见解析';
          const finalReasoning = fullReasoning || parsed.reasoning || '';

          // Save solution record to backend
          saveSolutionRecord(question, provider, answer, finalReasoning);

          onComplete({
            provider,
            success: true,
            answer,
            reasoning: fullReasoning || parsed.reasoning,
          });
          return;
        }

        // Handle different output formats
        if (model.outputFormat === 'structured') {
          // BigModel structured format
          try {
            const json = JSON.parse(chunk);
            if (json.choices?.[0]?.messages?.[0]?.content?.text) {
              const text = json.choices[0].messages[0].content.text;
              fullReasoning += text;
              onChunk(text, provider);
            } else if (json.content) {
              fullReasoning += json.content;
              onChunk(json.content, provider);
            }
          } catch {
            // Treat as raw text
            fullReasoning += chunk;
            onChunk(chunk, provider);
          }
        } else {
          // Text format (deepseek, doubao)
          try {
            const json = JSON.parse(chunk);
            if (json.content) {
              fullReasoning += json.content;
              onChunk(json.content, provider);
            } else if (json.reasoning) {
              fullReasoning += json.reasoning;
              onChunk(json.reasoning, provider);
            } else if (json.answer) {
              fullAnswer = json.answer;
              onChunk(json.answer, provider);
            }
          } catch {
            // Raw text
            fullReasoning += chunk;
            onChunk(chunk, provider);
          }
        }
      } catch (err) {
        console.error('Error parsing SSE chunk:', err);
      }
    });

    eventSource.addEventListener('error', (e: any) => {
      console.error('SSE Error:', e);
      activeEventSources.delete(provider);
      eventSource.close();
      onError('连接失败，请重试');
    });

    eventSource.addEventListener('close', () => {
      activeEventSources.delete(provider);

      // Parse final result to extract answer
      const parsed = parseResult(fullReasoning, model.outputFormat);
      const answer = parsed.answer || fullAnswer || '见解析';

      onComplete({
        provider,
        success: true,
        answer,
        reasoning: fullReasoning || parsed.reasoning,
      });
    });

    eventSource.stream();

    return eventSource;
  };

  /**
   * Abort an ongoing generation
   */
  const abortGeneration = (provider: string): void => {
    const existing = activeEventSources.get(provider);
    if (existing) {
      existing.close();
      activeEventSources.delete(provider);
    }
  };

  /**
   * Save solution record to backend
   */
  async function saveSolutionRecord(
    question: Question,
    provider: string,
    answer: string,
    reasoning: string
  ): Promise<void> {
    try {
      await axios.post('/api/exams/solutions', {
        examId: examId.value,
        questionNumber: question.number,
        provider,
        answer,
        reasoning,
        success: true,
      });
    } catch (error) {
      console.error('Failed to save solution record:', error);
      // Don't throw - we don't want to fail the stream if saving fails
    }
  }

  /**
   * Parse the reasoning to extract answer
   * Handles different formats from different models
   */
  function parseResult(content: string, outputFormat: 'text' | 'structured'): { answer?: string; reasoning?: string } {
    // Try to extract answer from common patterns
    const patterns = [
      /【答案】\s*([\s\S]*?)(?=\n|$)/,
      /答案[:：]\s*([\s\S]*?)(?=\n|$)/,
      /Answer[:：]\s*([\s\S]*?)(?=\n|$)/,
      /答[:：]\s*([\s\S]*?)(?=\n|$)/,
    ];

    for (const pattern of patterns) {
      const match = content.match(pattern);
      if (match && match[1]) {
        return {
          answer: match[1].trim(),
          reasoning: content,
        };
      }
    }

    // For structured output, try to parse as JSON
    if (outputFormat === 'structured') {
      try {
        const json = JSON.parse(content);
        if (json.answer) {
          return {
            answer: json.answer,
            reasoning: json.reasoning || content,
          };
        }
      } catch {
        // Not JSON, continue
      }
    }

    return { reasoning: content };
  }

  return {
    solveQuestion,
    abortGeneration,
  };
}
