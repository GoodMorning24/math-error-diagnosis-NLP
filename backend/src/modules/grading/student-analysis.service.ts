import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Student, StudentDocument } from './schemas/student.schema';
import {
  StudentAnswer,
  StudentAnswerDocument,
} from './schemas/student-answer.schema';
import { LLMService } from '../llm/llm.service';

@Injectable()
export class StudentAnalysisService {
  private readonly logger = new Logger(StudentAnalysisService.name);

  constructor(
    @InjectModel(Student.name) private studentModel: Model<StudentDocument>,
    @InjectModel(StudentAnswer.name)
    private studentAnswerModel: Model<StudentAnswerDocument>,
    private llmService: LLMService,
  ) {}

  /**
   * Check if student meets the 10-exam requirement and generate profile if so.
   */
  async checkAndGenerateInitialProfile(studentId: string) {
    const student = await this.studentModel.findById(studentId);
    if (!student) throw new Error('Student not found');

    // If already generated or requirement met, maybe skip or re-evaluate?
    // Plan says: "Trigger: Student uploads 10th exam."

    // Count distinct exams
    const answers = await this.studentAnswerModel.find({
      studentId: new Types.ObjectId(studentId),
    });
    const distinctExamIds = new Set(answers.map((a) => a.examId.toString()));
    const count = distinctExamIds.size;

    // Update count
    if (!student.initialUploadStatus) {
      student.initialUploadStatus = {
        isFirstTime: true,
        requirementMet: false,
        uploadedCount: 0,
      };
    }
    student.initialUploadStatus.uploadedCount = count;

    if (count >= 10 && !student.initialUploadStatus.requirementMet) {
      this.logger.log(
        `Student ${studentId} met the 10-exam requirement. Generating profile...`,
      );

      try {
        await this.generateStudentProfile(student, answers);
        student.initialUploadStatus.requirementMet = true;
        student.initialUploadStatus.isFirstTime = false; // logic complete
      } catch (error) {
        this.logger.error(`Failed to generate profile for ${studentId}`, error);
        // Don't set requirementMet to true so we can retry later?
        // Or maybe just log it.
      }
    }

    await student.save();
    return {
      count,
      requirementMet: student.initialUploadStatus.requirementMet,
    };
  }

  private async generateStudentProfile(
    student: StudentDocument,
    answers: StudentAnswerDocument[],
  ) {
    // 1. Aggregate Data
    // We need statistics: Score distribution, Mistake frequency (if we have it), Weak KPs

    // This is a simplified aggregation. Real world needs more data points.
    let totalScore = 0;
    const maxPossible = 0;
    const scores = [];

    // Collect aggregated mistake types if available in answers (assuming future feature)
    // For now, let's mock the distribution or calculate from what we have.
    // If we don't have detailed mistake types yet, we might need to rely on scores.

    for (const ans of answers) {
      // Calculate score for this exam answer
      let examScore = 0;
      if (ans.answers) {
        ans.answers.forEach((a) => {
          const max = a.gradingResults?.length
            ? Math.max(...a.gradingResults.map((r) => r.score))
            : 0;
          examScore += max;
        });
      }
      scores.push(examScore);
      totalScore += examScore;
    }

    const avgScore =
      scores.length > 0 ? (totalScore / scores.length).toFixed(1) : 0;
    const scoreDistribution = `Average: ${avgScore}, Scores: [${scores.join(', ')}]`;

    // Mocking Weak KPs for now as we don't have easy access to KP analysis here without more queries
    const weakKps = '需要根据错题关联知识点进行聚合分析';

    // 2. Call LLM
    const response = await this.llmService.execute({
      templateId: 'INITIAL_PROFILE_GENERATION',
      variables: {
        SCORE_DISTRIBUTION: scoreDistribution,
        MISTAKE_FREQUENCY: '暂无详细错因数据', // Placeholder
        WEAK_KNOWLEDGE_POINTS: weakKps,
      },
    });

    let result;
    try {
      result = JSON.parse(response.content);
    } catch (e) {
      this.logger.error('Failed to parse LLM profile result', e);
      return;
    }

    // 3. Update Student
    if (result.levelInfo) {
      student.levelInfo = result.levelInfo;
    }
    if (result.profile) {
      student.profile = result.profile;
    }

    // Save is done by caller
  }

  /**
   * Analyze the cause of a mistake for a specific question answer
   */
  async analyzeMistakeCause(
    questionContent: string,
    standardAnswer: string,
    studentAnswerContent: string,
    studentLevel: string = 'L4', // Default to Mid level
    difficulty: string = 'MID',
  ) {
    const response = await this.llmService.execute({
      templateId: 'MISTAKE_REASONING_CHAIN',
      variables: {
        QUESTION_CONTENT: questionContent,
        STANDARD_ANSWER: standardAnswer,
        STUDENT_ANSWER: studentAnswerContent,
        STUDENT_LEVEL: studentLevel,
        QUESTION_DIFFICULTY: difficulty,
      },
    });

    try {
      return JSON.parse(response.content);
    } catch (e) {
      return {
        error: 'Failed to parse analysis result',
        raw: response.content,
      };
    }
  }
}
