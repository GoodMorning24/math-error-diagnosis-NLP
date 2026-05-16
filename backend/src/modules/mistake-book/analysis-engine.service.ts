import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  StudentMistake,
  ErrorCategory,
  CauseType,
} from './schemas/student-mistake.schema';
import { StudentKnowledgeProfile } from './schemas/student-knowledge-profile.schema';
import { LLMService } from '../llm/llm.service';

@Injectable()
export class AnalysisEngineService {
  constructor(
    @InjectModel(StudentMistake.name)
    private studentMistakeModel: Model<StudentMistake>,
    @InjectModel(StudentKnowledgeProfile.name)
    private knowledgeProfileModel: Model<StudentKnowledgeProfile>,
    private llmService: LLMService,
  ) {}

  /**
   * Step 1: Classify the mistake type
   * Based on Question Type, Score, and Student Answer content.
   */
  classifyMistake(
    questionType: string,
    userScore: number,
    fullScore: number,
    studentAnswer?: string,
  ): ErrorCategory {
    const isObjective = ['SINGLE', 'MULTI', 'JUDGE'].includes(questionType);
    const isEmpty = !studentAnswer || studentAnswer.trim() === '';

    if (isEmpty) {
      return ErrorCategory.BLANK;
    }

    if (isObjective) {
      return ErrorCategory.OBJECTIVE_WRONG;
    }

    // For subjective questions (ESSAY/FILL)
    if (userScore > 0 && userScore < fullScore) {
      return ErrorCategory.PROCESS_PARTIAL;
    }

    return ErrorCategory.OBJECTIVE_WRONG; // Fallback for subjective questions with 0 score but not blank
  }

  /**
   * Step 2: AI Prediction for initial causes
   * Calls LLM to analyze the mistake reasoning chain.
   * Implements "Dual-Verification" Logic.
   */
  async predictInitialCauses(
    questionContent: string,
    standardAnswer: string = '',
    studentAnswer: string = '',
    context: { studentLevel?: string; difficulty?: string } = {},
  ): Promise<{ causes: string[]; confidence: number; reasoning: string }> {
    if (!questionContent) return { causes: [], confidence: 0, reasoning: '' };

    const { studentLevel = 'L4', difficulty = 'MID' } = context;

    // 1. Noise Penalty (Hard Filter)
    // If Low Level (L6/L7) doing Hard Question -> Force Guessing
    if (['L6', 'L7'].includes(studentLevel) && difficulty === 'HARD') {
      return {
        causes: ['E08'],
        confidence: 0.2, // Low confidence in knowledge analysis, high confidence it's guessing
        reasoning: '跨级挑战难题，推测为非智力因素（蒙猜）。',
      };
    }

    // If we have enough info, use LLM
    if (questionContent && studentAnswer) {
      try {
        const response = await this.llmService.execute({
          templateId: 'MISTAKE_REASONING_CHAIN',
          variables: {
            QUESTION_CONTENT: questionContent,
            STANDARD_ANSWER: standardAnswer || '未提供',
            STUDENT_ANSWER: studentAnswer,
            STUDENT_LEVEL: studentLevel,
            QUESTION_DIFFICULTY: difficulty,
          },
        });

        let result;
        try {
          result = JSON.parse(response.content);
        } catch (e) {
          console.warn(
            'Analysis Engine: Failed to parse LLM JSON',
            response.content,
          );
          return {
            causes: ['UNCERTAIN'],
            confidence: 0,
            reasoning: 'AI Response Error',
          };
        }

        // Return structured result
        if (result.mistakeType) {
          return {
            causes: [result.mistakeType],
            confidence: result.confidence || 0.8,
            reasoning: result.reasoning || result.suggestion,
          };
        }
      } catch (e) {
        console.error('Analysis Engine: LLM Analysis failed', e);
      }
    }

    // Fallback logic
    return { causes: ['E05'], confidence: 0.5, reasoning: 'Default fallback' };
  }

  /**
   * Step 3: Statistical Verification
   * Determines if the error is KNOWLEDGE based or NON_KNOWLEDGE based on history.
   */
  async verifyCause(
    studentId: string,
    knowledgePointId: string,
  ): Promise<{
    causeType: CauseType;
    verifiedCause: string;
    confidence: number;
  }> {
    if (!knowledgePointId) {
      return {
        causeType: CauseType.UNCERTAIN,
        verifiedCause: 'Unclassified',
        confidence: 0,
      };
    }

    const profile = await this.knowledgeProfileModel.findOne({
      studentId,
      knowledgePointId,
    });

    // Default if no history exists
    if (!profile || profile.stats.totalAttempted < 3) {
      return {
        causeType: CauseType.UNCERTAIN,
        verifiedCause: 'Insufficient Data',
        confidence: 0.3,
      };
    }

    const { accuracyRate } = profile.stats;

    // Logic from Spec 2.2
    if (accuracyRate > 0.8) {
      return {
        causeType: CauseType.NON_KNOWLEDGE,
        verifiedCause: 'Careless / Strategy Error',
        confidence: 0.9,
      };
    } else if (accuracyRate < 0.4) {
      return {
        causeType: CauseType.KNOWLEDGE,
        verifiedCause: 'Knowledge Gap',
        confidence: 0.9,
      };
    }

    return {
      causeType: CauseType.UNCERTAIN,
      verifiedCause: 'Mixed Factors',
      confidence: 0.6,
    };
  }

  /**
   * Update Student Knowledge Profile with new result.
   * Should be called by GradingService for EVERY question (correct or incorrect).
   */
  async updateKnowledgeProfile(
    studentId: string,
    knowledgePointIds: string[],
    isCorrect: boolean,
    errorCategory?: ErrorCategory,
  ): Promise<void> {
    if (!knowledgePointIds || knowledgePointIds.length === 0) return;

    for (const kpId of knowledgePointIds) {
      let profile = await this.knowledgeProfileModel.findOne({
        studentId,
        knowledgePointId: kpId,
      });

      if (!profile) {
        profile = new this.knowledgeProfileModel({
          studentId: new Types.ObjectId(studentId),
          knowledgePointId: kpId,
          stats: {
            totalAttempted: 0,
            correctCount: 0,
            errorCount: 0,
            accuracyRate: 0,
            errorTypeDistribution: new Map(),
            lastUpdated: new Date(),
          },
        });
      }

      // Update basic stats
      profile.stats.totalAttempted += 1;
      if (isCorrect) {
        profile.stats.correctCount += 1;
      } else {
        profile.stats.errorCount += 1;
        // Update error distribution
        if (errorCategory) {
          const currentCount =
            profile.stats.errorTypeDistribution.get(errorCategory) || 0;
          profile.stats.errorTypeDistribution.set(
            errorCategory,
            currentCount + 1,
          );
        }
      }

      // Recalculate accuracy
      profile.stats.accuracyRate =
        profile.stats.totalAttempted > 0
          ? profile.stats.correctCount / profile.stats.totalAttempted
          : 0;

      profile.stats.lastUpdated = new Date();

      await profile.save();
    }
  }
}
