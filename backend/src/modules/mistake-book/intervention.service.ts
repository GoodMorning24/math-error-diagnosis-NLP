import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  StudentHabitIntervention,
  InterventionType,
  IssueTag,
  EvaluationStatus,
} from './schemas/student-habit-intervention.schema';
import * as dayjs from 'dayjs';

const SOLUTION_MAP = {
  [IssueTag.BUBBLING_ERROR]: {
    methodName: '分段涂卡法',
    affirmationQuote: '做完一部分就涂卡，稳中求胜。',
  },
  [IssueTag.ANXIETY]: {
    methodName: '刻意心理暗示法',
    affirmationQuote: '我难别人也难，只要我把能做的做了就比别人排名好。',
  },
  [IssueTag.TIME_MANAGEMENT]: {
    methodName: '5分钟熔断法',
    affirmationQuote: '先易后难，舍得放弃，才能拥有。',
  },
};

@Injectable()
export class InterventionService {
  constructor(
    @InjectModel(StudentHabitIntervention.name)
    private habitModel: Model<StudentHabitIntervention>,
  ) {}

  /**
   * Assign a new intervention task
   */
  async assignIntervention(
    studentId: string,
    type: InterventionType,
    issueTag: IssueTag,
  ): Promise<StudentHabitIntervention> {
    const solution = SOLUTION_MAP[issueTag];
    if (!solution) {
      throw new Error(`No standard solution found for issue: ${issueTag}`);
    }

    // Check if active intervention already exists
    const existing = await this.habitModel.findOne({
      studentId: new Types.ObjectId(studentId),
      issueTag,
      'evaluation.status': { $ne: EvaluationStatus.IMPROVING }, // If still struggling
    });

    if (existing) {
      return existing;
    }

    const intervention = new this.habitModel({
      studentId: new Types.ObjectId(studentId),
      type,
      issueTag,
      solution: {
        methodName: solution.methodName,
        affirmationQuote: solution.affirmationQuote,
      },
      checkInLogs: [],
      evaluation: {
        status: EvaluationStatus.STAGNANT, // Initial status
        lastEvaluatedAt: new Date(),
      },
    });

    return intervention.save();
  }

  /**
   * Daily check-in
   */
  async checkIn(
    interventionId: string,
    status: 'COMPLETED' | 'SKIPPED',
  ): Promise<void> {
    const intervention = await this.habitModel.findById(interventionId);
    if (!intervention) {
      throw new NotFoundException('Intervention not found');
    }

    intervention.checkInLogs.push({
      date: new Date(),
      status,
    });

    await intervention.save();
  }

  /**
   * "Heart-to-Heart" Teacher Logic (AI Evaluation)
   */
  async evaluateAndCoach(studentId: string): Promise<string> {
    const interventions = await this.habitModel.find({
      studentId: new Types.ObjectId(studentId),
    });

    if (interventions.length === 0) {
      return '你目前没有正在进行的习惯养成任务。保持好心态，继续加油！';
    }

    let feedback = '';

    for (const item of interventions) {
      // Analyze last 7 check-ins
      const logs = item.checkInLogs.slice(-7);
      if (logs.length === 0) continue;

      const completedCount = logs.filter(
        (l) => l.status === 'COMPLETED',
      ).length;
      const rate = completedCount / logs.length;

      if (rate >= 0.8) {
        // Coach Role
        feedback += `[${item.solution.methodName}] 太棒了！过去一周你坚持得很好，我相信这种习惯正在形成肌肉记忆。\n`;
        item.evaluation.status = EvaluationStatus.IMPROVING;
      } else {
        // Empathetic Teacher Role
        feedback += `[${item.solution.methodName}] 我注意到最近几次打卡有些断断续续。是遇到了什么困难吗？\n`;
        feedback += `记住这句话：“${item.solution.affirmationQuote}” 哪怕只坚持一次，也是进步。我们重新开始，好吗？\n`;
        item.evaluation.status = EvaluationStatus.STAGNANT;
      }

      item.evaluation.lastEvaluatedAt = new Date();
      item.evaluation.aiFeedback = feedback; // Persist last feedback
      await item.save();
    }

    return feedback || '坚持打卡，积少成多！';
  }
}
