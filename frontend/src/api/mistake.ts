import axios from 'axios';
import type { 
  StudentMistake, 
  DailyReviewTask, 
  MacroPlan, 
  TargetAssessment, 
  StudentHabitIntervention,
  InterventionType,
  IssueTag
} from './types';

const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001';

export const mistakeApi = {
  // --- Ingestion ---
  async ingestFromCamera(data: { studentId: string; imageUrl: string; ocrText?: string }): Promise<StudentMistake> {
    const res = await axios.post(`${BASE_URL}/mistake-book/ingest/camera`, data);
    return res.data;
  },

  async ingestFromSystem(data: { studentId: string; questionId: string; examId: string; userScore?: number; fullScore?: number; studentAnswer?: string }): Promise<StudentMistake> {
    const res = await axios.post(`${BASE_URL}/mistake-book/ingest/system`, data);
    return res.data;
  },

  async getStudentMistakes(studentId: string): Promise<StudentMistake[]> {
    const res = await axios.get(`${BASE_URL}/mistake-book/mistakes/${studentId}`);
    return res.data;
  },

  // --- Strategy ---
  async assessStrategy(data: { studentId: string; targetScore: number; deadline: string; dailyStudyHours: number }): Promise<TargetAssessment> {
    const res = await axios.post(`${BASE_URL}/mistake-book/student/strategy/assess`, data);
    return res.data;
  },

  async getMacroPlan(studentId: string): Promise<MacroPlan> {
    const res = await axios.get(`${BASE_URL}/mistake-book/student/plan/macro/${studentId}`);
    return res.data;
  },

  async generateDailyPlan(studentId: string): Promise<DailyReviewTask> {
    const res = await axios.post(`${BASE_URL}/mistake-book/plan/generate`, { studentId });
    return res.data;
  },

  // --- Intervention ---
  async assignIntervention(data: { studentId: string; type: InterventionType; issueTag: IssueTag }): Promise<StudentHabitIntervention> {
    const res = await axios.post(`${BASE_URL}/mistake-book/student/habit/assign`, data);
    return res.data;
  },

  async checkInHabit(data: { interventionId: string; status: 'COMPLETED' | 'SKIPPED' }): Promise<void> {
    await axios.post(`${BASE_URL}/mistake-book/student/habit/checkin`, data);
  },

  async getHabitEvaluation(studentId: string): Promise<string> {
    const res = await axios.get(`${BASE_URL}/mistake-book/student/habit/evaluate/${studentId}`);
    return res.data;
  },

  async addReflection(data: { mistakeId: string; content: string; version: number }): Promise<StudentMistake> {
    const res = await axios.post(`${BASE_URL}/mistake-book/reflection`, data);
    return res.data;
  },

  // --- Print (Blob Downloads) ---
  async downloadWorkbook(data: { studentId: string; mistakeIds?: string[] }): Promise<Blob> {
    const res = await axios.post(`${BASE_URL}/mistake-book/print/workbook`, data, { responseType: 'blob' });
    return res.data;
  },

  async downloadSolutionKey(data: { studentId: string; mistakeIds?: string[] }): Promise<Blob> {
    const res = await axios.post(`${BASE_URL}/mistake-book/print/solution`, data, { responseType: 'blob' });
    return res.data;
  },

  async downloadPlan(studentId: string): Promise<Blob> {
    const res = await axios.post(`${BASE_URL}/mistake-book/print/plan`, { studentId }, { responseType: 'blob' });
    return res.data;
  },

  // --- Legacy ---
  async createMistake(data: Partial<StudentMistake>): Promise<StudentMistake> {
    const res = await axios.post(`${BASE_URL}/mistake-book/mistakes`, data);
    return res.data;
  },

  async submitReview(mistakeId: string, result: 'FORGOT' | 'HARD' | 'GOOD' | 'EASY'): Promise<StudentMistake> {
    const res = await axios.put(`${BASE_URL}/mistake-book/review/submit`, { mistakeId, result });
    return res.data;
  }
};
