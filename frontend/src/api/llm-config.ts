import axios from 'axios';

const API_BASE = '/api/llm-config';

export interface LLMProviderConfig {
  _id: string;
  name: string;
  provider: string;
  model: string;
  apiKey?: string;
  baseUrl?: string;
  parameters?: {
    temperature?: number;
    maxTokens?: number;
    topP?: number;
  };
  isActive: boolean;
  costPer1kInput: number;
  costPer1kOutput: number;
  isVisionCapable: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PromptTemplate {
  _id: string;
  templateId: string;
  name: string;
  category: 'extraction' | 'analysis';
  template: string;
  variables: string[];
  defaultProvider?: string;
  isActive: boolean;
  description?: string;
  createdAt: string;
  updatedAt: string;
}

export const llmConfigApi = {
  // Provider APIs
  async getProviders(activeOnly = false): Promise<LLMProviderConfig[]> {
    const { data } = await axios.get(`${API_BASE}/providers`, {
      params: { active: activeOnly },
    });
    return data;
  },

  async getProvider(id: string): Promise<LLMProviderConfig> {
    const { data } = await axios.get(`${API_BASE}/providers/${id}`);
    return data;
  },

  async createProvider(
    provider: Omit<LLMProviderConfig, '_id' | 'createdAt' | 'updatedAt'>,
  ): Promise<LLMProviderConfig> {
    const { data } = await axios.post(`${API_BASE}/providers`, provider);
    return data;
  },

  async updateProvider(
    id: string,
    updates: Partial<LLMProviderConfig>,
  ): Promise<LLMProviderConfig> {
    const { data } = await axios.put(`${API_BASE}/providers/${id}`, updates);
    return data;
  },

  async deleteProvider(id: string): Promise<void> {
    await axios.delete(`${API_BASE}/providers/${id}`);
  },

  // Template APIs
  async getTemplates(category?: string): Promise<PromptTemplate[]> {
    const { data } = await axios.get(`${API_BASE}/templates`, {
      params: { category },
    });
    return data;
  },

  async getTemplate(id: string): Promise<PromptTemplate> {
    const { data } = await axios.get(`${API_BASE}/templates/${id}`);
    return data;
  },

  async getTemplateById(templateId: string): Promise<PromptTemplate> {
    const { data } = await axios.get(`${API_BASE}/templates/by-id/${templateId}`);
    return data;
  },

  async createTemplate(
    template: Omit<PromptTemplate, '_id' | 'createdAt' | 'updatedAt'>,
  ): Promise<PromptTemplate> {
    const { data } = await axios.post(`${API_BASE}/templates`, template);
    return data;
  },

  async updateTemplate(
    id: string,
    updates: Partial<PromptTemplate>,
  ): Promise<PromptTemplate> {
    const { data } = await axios.put(`${API_BASE}/templates/${id}`, updates);
    return data;
  },

  async deleteTemplate(id: string): Promise<void> {
    await axios.delete(`${API_BASE}/templates/${id}`);
  },

  async previewTemplate(
    id: string,
    variables: Record<string, any>,
  ): Promise<{ rendered: string }> {
    const { data } = await axios.post(`${API_BASE}/templates/${id}/preview`, {
      variables,
    });
    return data;
  },
};
