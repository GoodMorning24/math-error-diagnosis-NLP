import axios from 'axios';

const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001';

export interface AnalysisProgressResponse {
  studentAnswerId: string;
  status: 'pending' | 'running' | 'done' | 'error';
  totalQuestions: number;
  completedQuestions: number;
  currentQuestion: number | null;
  questionStatus: Record<string, { status: string }>;
  startedAt: string;
  completedAt?: string;
  error?: string;
}

export interface QuestionDiagnosis {
  questionNumber: number;
  questionStem: string;
  knowledgePoints: string[];
  studentAnswer: string;
  correctAnswer: string;
  gridLabel: string;
  confidence: number;
  confidenceLevel: string;
  confidenceBreakdown: Record<string, number>;
  routingPath: string;
  diagnosisDetail: Record<string, any>;
  diagnosticTrail: Array<{
    stage: string;
    candidates: Array<{
      grid_label: string;
      confidence: number;
      reasoning: string;
    }>;
  }>;
}

export interface AnalysisResultsResponse {
  studentAnswerId: string;
  examName: string;
  totalQuestions: number;
  wrongCount: number;
  confirmedCount: number;
  suspectedCount: number;
  uncertainCount: number;
  questions: QuestionDiagnosis[];
}

export const analysisApi = {
  async getProgress(studentAnswerId: string): Promise<AnalysisProgressResponse> {
    const res = await axios.get(`${BASE_URL}/api/analysis/progress/${studentAnswerId}`);
    return res.data;
  },

  async getResults(studentAnswerId: string): Promise<AnalysisResultsResponse> {
    const res = await axios.get(`${BASE_URL}/api/analysis/results/${studentAnswerId}`);
    return res.data;
  },
};
