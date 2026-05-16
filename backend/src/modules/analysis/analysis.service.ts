import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  AnalysisProgress,
  AnalysisProgressDocument,
} from './schemas/analysis-progress.schema';

@Injectable()
export class AnalysisService {
  private readonly logger = new Logger(AnalysisService.name);

  constructor(
    @InjectModel(AnalysisProgress.name)
    private analysisProgressModel: Model<AnalysisProgressDocument>,
  ) {}

  async getProgress(studentAnswerId: string) {
    return this.analysisProgressModel.findOne({ studentAnswerId });
  }

  async getResults(studentAnswerId: string) {
    // Query StudentMistake collection for mistakes from this exam
    const mongoose = (this.analysisProgressModel as any).db;
    const mistakeModel = mongoose.model('StudentMistake');
    const examModel = mongoose.model('Exam');
    const studentAnswerModel = mongoose.model('StudentAnswer');

    const studentAnswer = await studentAnswerModel.findById(studentAnswerId);
    if (!studentAnswer) {
      return null;
    }

    const exam = await examModel.findById(studentAnswer.examId);
    if (!exam) {
      return null;
    }

    // Find all mistakes where sourceReference.examId matches this exam
    // and studentId matches
    const mistakes = await mistakeModel
      .find({
        studentId: studentAnswer.studentId,
        'sourceReference.examId': studentAnswer.examId,
      })
      .exec();

    // Build question results from StudentMistake + Exam data
    const questions = [];
    for (const m of mistakes) {
      const analysis = m.analysis || {};
      const questionId = m.questionId?.toString();
      const examQuestion = exam.questions.find(
        (q: any) => q._id?.toString() === questionId,
      );

      // Find corresponding student answer
      const studentAns = studentAnswer.answers.find(
        (a: any) => String(a.questionId) === questionId,
      );

      questions.push({
        questionNumber: examQuestion?.number,
        questionStem: examQuestion?.content || '',
        knowledgePoints: (examQuestion?.knowledgePoints || []).map(String),
        studentAnswer: studentAns?.content || '',
        correctAnswer: examQuestion?.standardAnswer || '',
        gridLabel: analysis.gridLabel,
        confidence: analysis.confidence,
        confidenceLevel: analysis.confidenceLevel,
        confidenceBreakdown: analysis.diagnosisDetail?.confidence_breakdown,
        routingPath: analysis.routingPath,
        diagnosisDetail: analysis.diagnosisDetail,
        diagnosticTrail: analysis.diagnosticTrail,
      });
    }

    // Sort by question number
    questions.sort((a, b) => (a.questionNumber || 0) - (b.questionNumber || 0));

    const confirmedCount = questions.filter(
      (q) => q.confidenceLevel === '确诊',
    ).length;
    const suspectedCount = questions.filter(
      (q) => q.confidenceLevel === '疑似',
    ).length;
    const uncertainCount = questions.filter(
      (q) => q.confidenceLevel === '存疑',
    ).length;

    return {
      studentAnswerId,
      examName: exam.name || exam.title || '',
      totalQuestions: exam.questions?.length || 0,
      wrongCount: questions.length,
      confirmedCount,
      suspectedCount,
      uncertainCount,
      questions,
    };
  }
}
