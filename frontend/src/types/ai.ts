/**
 * AI Model Types
 * Types for AI model handling and results
 */

/**
 * AI Model configuration
 */
export interface AIModel {
  id: string;
  name: string;
  provider: string;
  streamEndpoint: string;
  outputFormat: 'text' | 'structured';
}

/**
 * AI Result from model generation
 */
export interface AIResult {
  provider: string;
  model?: string;
  success: boolean;
  answer?: string;
  reasoning?: string;
  error?: string;
  isStreaming?: boolean;
  createdAt?: string;
}

/**
 * Question annotation state
 */
export interface QuestionAnnotation {
  questionNumber: number;
  expanded: boolean;
  loading: boolean;
  loadingHistory?: boolean;
  singleModelLoading: boolean;
  retryingProviders: string[];
  results: AIResult[];
  historyList?: any[];
  historyStats?: any[];
  historyLoaded?: boolean;
  eventSource?: any;
}

/**
 * History statistics for a question
 */
export interface HistoryStats {
  answer: string;
  count: number;
  providers: string[];
}

/**
 * Question history data
 */
export interface QuestionHistory {
  questionNumber: number;
  results: AIResult[];
  historyList: AIResult[];
  historyStats?: HistoryStats[];
}

/**
 * Model statistics for analytics
 */
export interface ModelStats {
  provider: string;
  providerLabel: string;
  attemptCount: number;
  correctCount: number;
  incorrectCount: number;
  correctnessRate: number;
}

/**
 * Overall statistics
 */
export interface OverallStatistics {
  totalAttempts: number;
  modelCoverage: number;
  averageCorrectnessRate: number;
  bestModel: string;
}
