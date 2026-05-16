import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';

@Injectable()
export class PythonAnalysisClientService {
  private readonly logger = new Logger(PythonAnalysisClientService.name);

  /** Python service base URL, configurable via env */
  private readonly baseUrl =
    process.env.PYTHON_SERVICE_URL || 'http://localhost:8000';

  /**
   * Trigger error analysis after grading completes.
   * Synchronous: awaits Python analysis result (typically 30-60s).
   */
  async triggerAnalysis(params: {
    studentAnswerId: string;
    examId: string;
    studentId: string;
  }): Promise<{ runId: string; status: string; questionResults: any[] }> {
    const runId = params.studentAnswerId;

    try {
      this.logger.log(
        `Triggering analysis for studentAnswer=${params.studentAnswerId}, runId=${runId}`,
      );
      const response = await axios.post(
        `${this.baseUrl}/api/analyze`,
        {
          student_answer_id: params.studentAnswerId,
          exam_id: params.examId,
          student_id: params.studentId,
          run_id: runId,
        },
        { timeout: 120000 },
      );

      this.logger.log(
        `Analysis completed: runId=${runId}, status=${response.data.status}, results=${response.data.question_results?.length || 0}`,
      );
      return {
        runId,
        status: response.data.status || 'done',
        questionResults: response.data.question_results || [],
      };
    } catch (error: any) {
      this.logger.error(
        `Failed to trigger analysis for studentAnswer=${params.studentAnswerId}: ${error.message}`,
      );
      return { runId, status: 'failed', questionResults: [] };
    }
  }
}
