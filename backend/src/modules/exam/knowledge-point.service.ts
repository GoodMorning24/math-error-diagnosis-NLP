import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  KnowledgePoint,
  KnowledgePointDocument,
} from './schemas/knowledge-point.schema';
import { LLMService } from '../llm/llm.service';
import { Exam, ExamDocument } from './schemas/exam.schema';

@Injectable()
export class KnowledgePointService {
  constructor(
    @InjectModel(KnowledgePoint.name)
    private kpModel: Model<KnowledgePointDocument>,
    @InjectModel(Exam.name) private examModel: Model<ExamDocument>,
    private llmService: LLMService,
  ) {}

  async create(data: any) {
    return new this.kpModel(data).save();
  }

  async findAll() {
    return this.kpModel.find().exec();
  }

  async findByName(name: string) {
    return this.kpModel.findOne({ name }).exec();
  }

  async findTree() {
    const all = await this.kpModel
      .find()
      .sort({ order: 1, createdAt: 1 })
      .lean()
      .exec();
    const map = new Map();
    const tree = [];

    all.forEach((item) => {
      map.set(item._id.toString(), { ...item, children: [] });
    });

    all.forEach((item) => {
      if (item.parentId) {
        const parent = map.get(item.parentId.toString());
        if (parent) {
          parent.children.push(map.get(item._id.toString()));
        } else {
          tree.push(map.get(item._id.toString()));
        }
      } else {
        tree.push(map.get(item._id.toString()));
      }
    });

    return tree;
  }

  async update(id: string, data: any) {
    return this.kpModel.findByIdAndUpdate(id, data, { new: true }).exec();
  }

  async remove(id: string): Promise<any> {
    // 1. 递归查找所有子节点 ID
    console.log(`[知识点] 准备删除节点及其子孙: ${id}`);
    const descendantIds = await this.getAllDescendantIds(id);
    const allIds = [new Types.ObjectId(id), ...descendantIds];

    console.log(
      `[知识点] 命中的待删除 ID 列表 (共 ${allIds.length} 个):`,
      allIds.map((i) => i.toString()),
    );

    // 2. 执行批量删除
    const result = await this.kpModel
      .deleteMany({ _id: { $in: allIds } })
      .exec();
    console.log(`[知识点] 删除操作执行完毕，影响行数: ${result.deletedCount}`);
    return result;
  }

  /**
   * 递归获取所有子孙节点的 ID
   */
  private async getAllDescendantIds(
    parentId: string,
  ): Promise<Types.ObjectId[]> {
    // 强制转换为 ObjectId 进行查询，确保数据库索引匹配
    const children = await this.kpModel
      .find({ parentId: new Types.ObjectId(parentId) })
      .lean()
      .exec();
    let ids: Types.ObjectId[] = [];

    for (const child of children) {
      const childId = child._id as Types.ObjectId;
      ids.push(childId);
      // 递归获取孙子节点
      const subDescendants = await this.getAllDescendantIds(childId.toString());
      ids = [...ids, ...subDescendants];
    }

    return ids;
  }

  async tagQuestionWithAI(examId: string, questionNumber: number) {
    const exam = await this.examModel.findById(examId);
    if (!exam) throw new Error('Exam not found');

    const question = exam.questions.find((q) => q.number === questionNumber);
    if (!question) throw new Error('Question not found');

    const allKP = await this.kpModel.find().exec();
    const kpContext = allKP.map((kp) => ({
      id: kp._id,
      name: kp.name,
      description: kp.description,
    }));

    const prompt = `
      你是一个高中教育专家。请分析以下数学题目，并从提供的知识点列表中选择最相关的1-3个知识点。
      同时，请评估题目的难度（1-5分，1最易，5最难）。

      题目内容：
      ${question.content}

      知识点列表：
      ${JSON.stringify(kpContext)}

      请以 JSON 格式返回：
      {
        "knowledgePointIds": ["id1", "id2"],
        "difficulty": 3,
        "reason": "简要理由"
      }
    `;

    const response = await this.llmService.generate('deepseek', {
      prompt,
      jsonMode: true,
    });

    const result = JSON.parse(response.content);

    // Update question
    const qIdx = exam.questions.findIndex((q) => q.number === questionNumber);
    exam.questions[qIdx].knowledgePoints = result.knowledgePointIds.map(
      (id) => new Types.ObjectId(id),
    );
    exam.questions[qIdx].difficulty = result.difficulty;

    await exam.save();
    return exam.questions[qIdx];
  }
}
