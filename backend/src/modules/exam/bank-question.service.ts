import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  BankQuestion,
  BankQuestionDocument,
} from './schemas/bank-question.schema';
import { BatchTask, BatchTaskDocument } from './schemas/batch-task.schema';
import * as mammoth from 'mammoth';
import { LLMService } from '../llm/llm.service';
import { LLMConfigService } from '../llm/llm-config.service';
import { LLMGenerateRequest } from '../llm/interfaces/llm-provider.interface';
import * as crypto from 'crypto';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

@Injectable()
export class BankQuestionService {
  constructor(
    @InjectModel(BankQuestion.name)
    private bankQuestionModel: Model<BankQuestionDocument>,
    @InjectModel(BatchTask.name) private taskModel: Model<BatchTaskDocument>,
    @InjectQueue('batch-task') private taskQueue: Queue,
    private llmService: LLMService,
    private llmConfigService: LLMConfigService,
  ) {}

  async create(data: any) {
    if (!data.md5) {
      data.md5 = crypto.createHash('md5').update(data.content).digest('hex');
    }
    return new this.bankQuestionModel(data).save();
  }

  async batchCreate(questions: any[], defaultKpId?: string) {
    const results = [];

    for (const q of questions) {
      // Prioritize per-question IDs, fallback to defaultKpId
      const targetKpId = q.kpId || defaultKpId;
      const targetPatternId = q.patternId;

      const md5 = crypto.createHash('md5').update(q.content).digest('hex');
      const existing = await this.findByMd5(md5);

      if (existing) {
        // Append KP ID if not already present
        if (targetKpId) {
          const kpObjId = new Types.ObjectId(targetKpId);
          const currentKPs = existing.knowledgePoints.map((id) =>
            id.toString(),
          );
          if (!currentKPs.includes(targetKpId)) {
            existing.knowledgePoints.push(kpObjId);
          }
        }

        // Update Pattern ID if provided
        if (targetPatternId) {
          existing.patternId = targetPatternId;
        }

        // Update other fields to latest教研成果
        Object.assign(existing, q);
        results.push(await existing.save());
      } else {
        const payload = {
          ...q,
          md5,
          knowledgePoints: targetKpId ? [new Types.ObjectId(targetKpId)] : [],
          patternId: targetPatternId
            ? new Types.ObjectId(targetPatternId)
            : undefined,
        };
        results.push(await this.create(payload));
      }
    }
    return results;
  }

  /**
   * Starts an asynchronous parsing task
   */
  async createTask(buffer: Buffer): Promise<string> {
    const task = new this.taskModel({
      type: 'word_parse',
      status: 'pending',
      progress: 0,
    });
    await task.save();

    await this.taskQueue.add('parse-docx', {
      taskId: task._id,
      fileBuffer: buffer,
    });

    return task._id.toString();
  }

  async getTaskStatus(taskId: string) {
    return this.taskModel.findById(taskId).exec();
  }

  async getStreamedParser(
    fileBuffer: Buffer,
    fileName: string,
    mimeType: string,
  ) {
    const template = await this.llmConfigService.getTemplateContent(
      'stream_atlas_parser',
    );

    const request: LLMGenerateRequest = {
      prompt: template,
      attachments: [
        {
          name: fileName,
          data: fileBuffer,
          mimeType: mimeType,
        },
      ],
      model: undefined, // Will use provider's default model
      jsonMode: false, // Explicitly disable JSON mode for tag-based parsing
    };

    const parsingProvider =
      await this.llmConfigService.getActiveProviderByName('doubao');
    const providerName = parsingProvider?.provider || 'doubao';
    if (parsingProvider?.model) {
      request.model = parsingProvider.model;
    }

    return this.llmService.generateStream(providerName, request);
  }

  async getActiveTasks() {
    return this.taskModel
      .find({
        status: { $in: ['pending', 'processing'] },
      })
      .sort({ createdAt: -1 })
      .limit(10)
      .exec();
  }

  async clearTasks() {
    // 1. Drain the queue
    await this.taskQueue.drain();

    // 2. Mark active tasks as failed/cancelled in DB
    await this.taskModel.updateMany(
      { status: { $in: ['pending', 'processing'] } },
      { status: 'failed', error: 'User cancelled' },
    );

    return { success: true };
  }

  async parseWord(buffer: Buffer) {
    // Legacy support or fallback
    const result = await mammoth.extractRawText({ buffer });
    const text = result.value;
    // ... rest of implementation if still needed, but we'll use createTask
  }

  async findAll(query: any = {}) {
    const { kpId, difficulty, categoryTag, keyword } = query;
    const filter: any = {};

    if (kpId) {
      filter.knowledgePoints = new Types.ObjectId(kpId);
    }
    if (difficulty) {
      filter.difficulty = parseInt(difficulty);
    }
    if (categoryTag) {
      filter.categoryTag = categoryTag;
    }
    if (keyword) {
      filter.$or = [
        { content: { $regex: keyword, $options: 'i' } },
        { analysis: { $regex: keyword, $options: 'i' } },
      ];
    }

    return this.bankQuestionModel
      .find(filter)
      .populate('knowledgePoints')
      .sort({ createdAt: -1 })
      .exec();
  }

  async findOne(id: string) {
    return this.bankQuestionModel
      .findById(id)
      .populate('knowledgePoints')
      .exec();
  }

  async update(id: string, data: any) {
    return this.bankQuestionModel
      .findByIdAndUpdate(id, data, { new: true })
      .exec();
  }

  async remove(id: string) {
    return this.bankQuestionModel.findByIdAndDelete(id).exec();
  }

  async removeUnlinked(): Promise<any> {
    console.log('[清理] 开始执行孤立题目清理程序...');

    // 1. 获取有效知识点白名单
    // 注意：使用 model() 获取时需确保名称准确
    const validKPs = await this.bankQuestionModel.db
      .model('KnowledgePoint')
      .find({}, { _id: 1 })
      .lean()
      .exec();
    const validIds = new Set(validKPs.map((kp) => kp._id.toString()));

    console.log(`[清理] 当前系统有效知识点总数: ${validIds.size}`);

    // 2. 扫描所有题目进行判定
    const allQuestions = await this.bankQuestionModel
      .find({}, { _id: 1, knowledgePoints: 1 })
      .lean()
      .exec();
    console.log(`[清理] 当前题库题目总数: ${allQuestions.length}`);

    const idsToDelete = [];

    for (const q of allQuestions) {
      const kps = q.knowledgePoints || [];

      // 判定逻辑：
      // 情况 A: 数组本身就是空的 -> 孤立题
      // 情况 B: 数组里的每一个 ID，在有效白名单里都找不到了 -> 孤立题

      if (kps.length === 0) {
        idsToDelete.push(q._id);
        continue;
      }

      // 检查是否至少有一个 ID 还在白名单中
      const hasAnyValidRef = kps.some(
        (id) => id && validIds.has(id.toString()),
      );

      if (!hasAnyValidRef) {
        idsToDelete.push(q._id);
      }
    }

    console.log(`[清理] 判定完毕，发现孤立题目数量: ${idsToDelete.length}`);

    if (idsToDelete.length === 0) {
      return { deletedCount: 0 };
    }

    // 3. 执行删除
    const result = await this.bankQuestionModel
      .deleteMany({ _id: { $in: idsToDelete } })
      .exec();
    console.log(`[清理] 删除操作成功，实际清理数量: ${result.deletedCount}`);

    return result;
  }

  async findByMd5(md5: string) {
    return this.bankQuestionModel.findOne({ md5 }).exec();
  }
}
