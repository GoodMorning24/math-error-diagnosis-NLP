/**
 * Question Analysis Composable
 * Handles difficulty analysis and extension info analysis
 */

import { ref, type Ref } from 'vue';
import axios from 'axios';
import type { DifficultyAnalysis, QuestionExtensionInfo } from '@/types/extension';
import type { Question } from '@/shared/types';

export interface UseQuestionAnalysisReturn {
  analyzeDifficulty: (
    question: Question,
    provider?: string
  ) => Promise<DifficultyAnalysis | null>;
  analyzeExtension: (
    question: Question,
    provider?: string
  ) => Promise<QuestionExtensionInfo | null>;
  saveExtension: (
    question: Question,
    extension: QuestionExtensionInfo
  ) => Promise<boolean>;
  isAnalyzing: Ref<boolean>;
  analysisError: Ref<string | null>;
}

/**
 * Composable for question analysis features
 * Handles difficulty analysis and extension info
 */
export function useQuestionAnalysis(examId: Ref<string>): UseQuestionAnalysisReturn {
  const isAnalyzing = ref(false);
  const analysisError = ref<string | null>(null);

  /**
   * Analyze question difficulty
   * Returns structured difficulty data across 4 dimensions
   */
  const analyzeDifficulty = async (
    question: Question,
    provider?: string
  ): Promise<DifficultyAnalysis | null> => {
    isAnalyzing.value = true;
    analysisError.value = null;

    try {
      const res = await axios.post(
        `/api/exams/${examId.value}/questions/${question.number}/difficulty`,
        {
          provider: provider || 'deepseek',
          question: {
            content: question.content,
            type: question.type,
            imageUrl: question.imageUrl,
          },
        }
      );

      return res.data;
    } catch (error: any) {
      console.error('Difficulty analysis error:', error);
      analysisError.value = error.response?.data?.message || error.message || '难度分析失败';
      return null;
    } finally {
      isAnalyzing.value = false;
    }
  };

  /**
   * Analyze question extension info using AI
   * Returns comprehensive extension information
   */
  const analyzeExtension = async (
    question: Question,
    provider?: string
  ): Promise<QuestionExtensionInfo | null> => {
    isAnalyzing.value = true;
    analysisError.value = null;

    try {
      const res = await axios.post(
        `/api/exams/${examId.value}/questions/${question.number}/extension/ai-analyze`,
        {
          provider: provider || 'deepseek',
          question: {
            content: question.content,
            type: question.type,
            imageUrl: question.imageUrl,
          },
        }
      );

      return res.data;
    } catch (error: any) {
      console.error('Extension analysis error:', error);
      analysisError.value = error.response?.data?.message || error.message || '拓展信息分析失败';
      return null;
    } finally {
      isAnalyzing.value = false;
    }
  };

  /**
   * Save extension info for a question
   */
  const saveExtension = async (
    question: Question,
    extension: QuestionExtensionInfo
  ): Promise<boolean> => {
    isAnalyzing.value = true;
    analysisError.value = null;

    try {
      await axios.put(
        `/api/exams/${examId.value}/questions/${question.number}/extension`,
        extension
      );

      return true;
    } catch (error: any) {
      console.error('Save extension error:', error);
      analysisError.value = error.response?.data?.message || error.message || '保存拓展信息失败';
      return false;
    } finally {
      isAnalyzing.value = false;
    }
  };

  return {
    analyzeDifficulty,
    analyzeExtension,
    saveExtension,
    isAnalyzing,
    analysisError,
  };
}
