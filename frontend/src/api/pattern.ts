import axios from 'axios';
import type { QuestionPattern } from './types';

const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001';

export const patternApi = {
  async findAll(): Promise<QuestionPattern[]> {
    const res = await axios.get(`${BASE_URL}/question-pattern`);
    return res.data;
  },

  async findOne(id: string): Promise<QuestionPattern> {
    const res = await axios.get(`${BASE_URL}/question-pattern/${id}`);
    return res.data;
  },

  async create(data: Partial<QuestionPattern>): Promise<QuestionPattern> {
    const res = await axios.post(`${BASE_URL}/question-pattern`, data);
    return res.data;
  },

  async update(id: string, data: Partial<QuestionPattern>): Promise<QuestionPattern> {
    const res = await axios.patch(`${BASE_URL}/question-pattern/${id}`, data);
    return res.data;
  },

  async remove(id: string): Promise<void> {
    await axios.delete(`${BASE_URL}/question-pattern/${id}`);
  },

  async removeMany(ids: string[]): Promise<void> {
    await axios.post(`${BASE_URL}/question-pattern/batch-delete`, { ids });
  }
};
