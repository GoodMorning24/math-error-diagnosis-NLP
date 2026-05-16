import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { BatchTask, BatchTaskDocument } from './schemas/batch-task.schema';
import { LLMService } from '../llm/llm.service';
import { LLMConfigService } from '../llm/llm-config.service';
import { LLMGenerateRequest } from '../llm/interfaces/llm-provider.interface';

@Processor('batch-task', {
  lockDuration: 30 * 60 * 1000, // 30 minutes
})
export class BatchTaskProcessor extends WorkerHost {
  constructor(
    @InjectModel(BatchTask.name) private taskModel: Model<BatchTaskDocument>,
    private llmService: LLMService,
    private llmConfigService: LLMConfigService,
  ) {
    super();
  }

  async process(job: Job<any, any, string>): Promise<any> {
    const { taskId, fileBuffer } = job.data;
    const task = await this.taskModel.findById(taskId);
    if (!task) return;

    try {
      task.status = 'processing';
      task.progress = 10;
      await task.save();

      const buf = Buffer.from(fileBuffer.data);
      const attachment = {
        name: 'document.docx',
        data: buf,
        mimeType:
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      };

      // 1. Extract Summary using attachment
      const summaryTemplate = await this.llmConfigService.getTemplateContent(
        'extract_atlas_summary',
      );
      const parsingProvider =
        await this.llmConfigService.getActiveProviderByName('doubao');
      const providerName = parsingProvider?.provider || 'doubao';
      const model = parsingProvider?.model || 'doubao-seed-1-8-251228';

      const summaryRequest: LLMGenerateRequest = {
        prompt: summaryTemplate + '\n请务必以 JSON 格式返回。',
        attachments: [attachment],
        jsonMode: true,
        model,
        maxTokens: 4096,
      };

      const summaryRes = await this.llmService.generate(
        providerName,
        summaryRequest,
      );
      const summaryData = JSON.parse(summaryRes.content);

      task.result = {
        knowledgePoint: summaryData.knowledgePoint || {
          coreConcepts: '',
          solvingTips: '',
        },
        questions: [],
      };
      task.progress = 40;
      await task.save();

      // 2. Extract Questions using attachment
      const questionTemplate = await this.llmConfigService.getTemplateContent(
        'extract_atlas_questions',
      );
      const questionRequest: LLMGenerateRequest = {
        prompt: questionTemplate + '\n请务必以 JSON 格式返回。',
        attachments: [attachment],
        jsonMode: true,
        model,
        maxTokens: 4096,
      };

      const questionRes = await this.llmService.generate(
        providerName,
        questionRequest,
      );

      const questionData = JSON.parse(questionRes.content);
      task.result.questions = questionData.questions || [];

      task.status = 'completed';
      task.progress = 100;
      await task.save();

      return task.result;
    } catch (error) {
      console.error(`[Task ${taskId}] Global failure:`, error);
      task.status = 'failed';
      task.error = error.message;
      await task.save();
      throw error;
    }
  }
}
