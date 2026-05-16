import type * as MathTypes from '../types/math-recommendation';

// Re-export types for cleaner usage
type MathRecommendationState = MathTypes.MathRecommendationState;
type GenerateRecommendationsRequest = MathTypes.GenerateRecommendationsRequest;
type SubmitHumanReviewRequest = MathTypes.SubmitHumanReviewRequest;
type WorkflowStatusResponse = MathTypes.WorkflowStatusResponse;
type WorkflowVisualizationData = MathTypes.WorkflowVisualizationData;
type RecommendationReport = MathTypes.RecommendationReport;
type StreamEvent = MathTypes.StreamEvent;
type StepProgressData = MathTypes.StepProgressData;
type StreamInfo = MathTypes.StreamInfo;
type StreamEventType = MathTypes.StreamEventType;

// Base API configuration
const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001';

class MathRecommendationAPI {
  private baseUrl = `${API_BASE}/api`;

  /**
   * Start a new math recommendation workflow
   */
  async generateRecommendations(request: GenerateRecommendationsRequest): Promise<MathRecommendationState> {
    const response = await fetch(`${this.baseUrl}/math-recommendation/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(request),
    });

    if (!response.ok) {
      throw new Error(`Failed to start workflow: ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * Start a new math recommendation workflow with streaming output
   * Returns stream information for real-time updates
   */
  async generateRecommendationsWithStream(request: GenerateRecommendationsRequest): Promise<{
    runId: string;
    problemId: string;
    streamUrl: string;
  }> {
    const response = await fetch(`${this.baseUrl}/math-recommendation/stream/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(request),
    });

    if (!response.ok) {
      throw new Error(`Failed to start streaming workflow: ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * Get workflow status and current state
   */
  async getWorkflowStatus(problemId: string, runId: string): Promise<WorkflowStatusResponse> {
    const response = await fetch(`${this.baseUrl}/math-recommendation/${problemId}/status/${runId}`);
    
    if (!response.ok) {
      throw new Error(`Failed to get workflow status: ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * Get workflow visualization data
   */
  async getWorkflowVisualization(problemId: string, runId: string): Promise<WorkflowVisualizationData> {
    const response = await fetch(`${this.baseUrl}/math-recommendation/${problemId}/visualization/${runId}`);
    
    if (!response.ok) {
      throw new Error(`Failed to get visualization: ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * Submit human review for workflow
   */
  async submitHumanReview(
    problemId: string, 
    runId: string, 
    review: SubmitHumanReviewRequest
  ): Promise<MathRecommendationState> {
    const response = await fetch(`${this.baseUrl}/math-recommendation/${problemId}/review/${runId}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(review),
    });

    if (!response.ok) {
      throw new Error(`Failed to submit review: ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * Get final recommendation report
   */
  async getRecommendationReport(problemId: string, runId: string): Promise<RecommendationReport> {
    const response = await fetch(`${this.baseUrl}/math-recommendation/${problemId}/report/${runId}`);
    
    if (!response.ok) {
      throw new Error(`Failed to get report: ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * Get workflow execution history for a problem
   */
  async getWorkflowHistory(problemId: string, limit = 10, offset = 0): Promise<{
    total: number;
    workflows: Array<{
      runId: string;
      status: string;
      startTime: string;
      endTime?: string;
      qualityScore?: number;
    }>;
  }> {
    const params = new URLSearchParams({
      limit: limit.toString(),
      offset: offset.toString(),
    });

    const response = await fetch(`${this.baseUrl}/math-recommendation/${problemId}/history?${params}`);
    
    if (!response.ok) {
      throw new Error(`Failed to get history: ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * Cancel a running workflow
   */
  async cancelWorkflow(problemId: string, runId: string): Promise<void> {
    const response = await fetch(`${this.baseUrl}/math-recommendation/${problemId}/cancel/${runId}`, {
      method: 'POST',
    });

    if (!response.ok) {
      throw new Error(`Failed to cancel workflow: ${response.statusText}`);
    }
  }

  /**
   * Retry a failed workflow step
   */
  async retryWorkflowStep(problemId: string, runId: string, stepId: string): Promise<MathRecommendationState> {
    const response = await fetch(`${this.baseUrl}/math-recommendation/${problemId}/retry/${runId}/${stepId}`, {
      method: 'POST',
    });

    if (!response.ok) {
      throw new Error(`Failed to retry step: ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * Get all recommendations for browsing/filtering
   */
  async getAllRecommendations(filters?: {
    problemType?: string;
    difficulty?: string;
    dateFrom?: string;
    dateTo?: string;
    limit?: number;
    offset?: number;
  }): Promise<{
    total: number;
    recommendations: RecommendationReport[];
  }> {
    const params = new URLSearchParams();
    
    if (filters) {
      Object.entries(filters).forEach(([key, value]) => {
        if (value !== undefined) {
          params.append(key, value.toString());
        }
      });
    }

    const response = await fetch(`${this.baseUrl}/math-recommendation/browse?${params}`);
    
    if (!response.ok) {
      throw new Error(`Failed to browse recommendations: ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * Create WebSocket connection for real-time workflow updates
   * Note: For SSE, use createWorkflowEventSource instead
   */
  createWorkflowWebSocket(problemId: string, runId: string): WebSocket {
    const wsUrl = `ws://localhost:3000/math-recommendation/${problemId}/ws/${runId}`;
    return new WebSocket(wsUrl);
  }

  /**
   * Create SSE connection for real-time workflow streaming (true streaming, not polling)
   * This provides real-time events as the workflow executes
   */
  createWorkflowStream(problemId: string, runId: string): EventSource {
    const sseUrl = `${this.baseUrl}/math-recommendation/${problemId}/stream/${runId}`;
    return new EventSource(sseUrl);
  }

  /**
   * Listen for workflow updates via Server-Sent Events
   */
  createWorkflowEventSource(problemId: string, runId: string): EventSource {
    const sseUrl = `${this.baseUrl}/math-recommendation/${problemId}/events/${runId}`;
    return new EventSource(sseUrl);
  }
}

// Export singleton instance
export const mathRecommendationAPI = new MathRecommendationAPI();
export default mathRecommendationAPI;