import { Logger } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  StudentAnswer,
  StudentAnswerDocument,
} from './schemas/student-answer.schema';
import {
  GradingBatch,
  GradingBatchDocument,
} from './schemas/grading-batch.schema';
import { Exam, ExamDocument } from '../exam/schemas/exam.schema';
import { LLMService } from '../llm/llm.service';
import { GradingStatus } from '../../shared/types';
import { PythonAnalysisClientService } from './python-analysis-client.service';
import {
  AnalysisProgress,
  AnalysisProgressDocument,
} from '../analysis/schemas/analysis-progress.schema';
import {
  StudentMistake,
  SourceType,
} from '../mistake-book/schemas/student-mistake.schema';

@Processor('grading')
export class GradingProcessor extends WorkerHost {
  private readonly logger = new Logger(GradingProcessor.name);

  constructor(
    @InjectModel(StudentAnswer.name)
    private studentAnswerModel: Model<StudentAnswerDocument>,
    @InjectModel(GradingBatch.name)
    private gradingBatchModel: Model<GradingBatchDocument>,
    @InjectModel(Exam.name) private examModel: Model<ExamDocument>,
    @InjectModel(AnalysisProgress.name)
    private analysisProgressModel: Model<AnalysisProgressDocument>,
    @InjectModel(StudentMistake.name)
    private mistakeModel: Model<StudentMistake>,
    private llmService: LLMService,
    private analysisClient: PythonAnalysisClientService,
  ) {
    super();
  }

  async process(job: Job<any, any, string>): Promise<any> {
    const { answerId, questionId, provider, model, batchId } = job.data;

    try {
      // 0. Check batch status before starting (to support granular cancellation)
      if (batchId && !batchId.startsWith('manual-')) {
        const batch = await this.gradingBatchModel.findById(batchId);
        if (!batch || batch.status !== GradingStatus.GRADING) {
          console.log(
            `Skipping job ${job.id} as batch ${batchId} is ${batch?.status || 'not found'}`,
          );
          return { skipped: true, reason: 'Batch cancelled' };
        }
      }

      const studentAnswer = await this.studentAnswerModel.findById(answerId);
      if (!studentAnswer) {
        throw new Error(`StudentAnswer with id ${answerId} not found.`);
      }

      const exam = await this.examModel.findById(studentAnswer.examId);
      if (!exam) {
        throw new Error(`Exam with id ${studentAnswer.examId} not found.`);
      }

      const question = exam.questions.find(
        (q) => (q as any)._id.toString() === questionId,
      );
      let answer = studentAnswer.answers.find(
        (a) => String(a.questionId) === String(questionId),
      );

      if (!question) {
        throw new Error(`Question with id ${questionId} not found in exam.`);
      }

      // If answer is missing, create a placeholder one
      if (!answer) {
        console.log(
          `Answer missing for qId=${questionId}, creating '未作答' placeholder.`,
        );
        const newAnswer = {
          questionId: questionId,
          content: '未作答',
          originalImageUrl: '',
          gradingResults: [],
        };
        studentAnswer.answers.push(newAnswer as any);
        answer = studentAnswer.answers[studentAnswer.answers.length - 1];
      }

      const isObjective =
        question.type === 'choice' || question.type === 'multiple_choice';
      let result: any;

      if (isObjective && question.standardAnswer) {
        // ... (existing objective logic)
        // 归一化函数：移除所有非字母字符并转大写
        const normalize = (str: string) =>
          (str || '').replace(/[^a-zA-Z]/g, '').toUpperCase();

        const studentNorm = normalize(answer.content);
        const standardNorm = normalize(question.standardAnswer);
        const studentContent = (answer.content || '').trim();

        if (studentContent === '未作答' || !studentNorm) {
          result = {
            score: 0,
            feedback: '未作答',
            reasoning: '学生未提供有效作答内容',
          };
        } else if (question.type === 'choice') {
          // 单选题逻辑：精确匹配
          const isCorrect = studentNorm === standardNorm;
          result = {
            score: isCorrect ? question.maxScore : 0,
            feedback: isCorrect
              ? '回答正确'
              : `回答错误，标准答案是 ${question.standardAnswer}`,
            reasoning: `系统自动比对：识别结果 [${studentNorm}]，标准答案 [${standardNorm}]`,
          };
        } else {
          // 多选题逻辑：每个正确选项平分总分，答错不得分
          const studentSet = new Set(studentNorm.split(''));
          const standardSet = new Set(standardNorm.split(''));

          // 检查是否有答错的项
          let hasWrongOption = false;
          for (const opt of studentSet) {
            if (!standardSet.has(opt)) {
              hasWrongOption = true;
              break;
            }
          }

          if (hasWrongOption) {
            result = {
              score: 0,
              feedback: `回答错误（选含错误选项），标准答案是 ${question.standardAnswer}`,
              reasoning: `识别结果 [${studentNorm}] 中包含不在标准答案 [${standardNorm}] 中的选项，故得 0 分。`,
            };
          } else {
            // 计算得分：选对的项数 * (总分 / 标准项数)
            const correctCount = studentSet.size;
            const totalCount = standardSet.size;
            const perOptionScore = question.maxScore / totalCount;
            const finalScore =
              Math.floor(correctCount * perOptionScore * 100) / 100; // 保留两位小数

            const isFull = correctCount === totalCount;
            result = {
              score: finalScore,
              feedback: isFull
                ? '回答正确'
                : `部分正确（选对 ${correctCount}/${totalCount} 项）`,
              reasoning: `多选题评分：标准答案共 ${totalCount} 项，每项 ${perOptionScore.toFixed(2)} 分。考生选对 ${correctCount} 项且无错选，得分 ${finalScore}。`,
            };
          }
        }
      } else if (question.type === 'fill') {
        // AI-grade fill-in-the-blank questions (Semantic comparison)
        const promptTemplate = `
          你是一位专业的数学老师。请对比学生的填空题答案与标准答案是否**语义一致**。
          
          【题目内容】
          {{questionContent}}
          
          【标准答案】
          {{standardAnswer}}
          
          【学生答题内容】
          {{studentAnswer}}
          
          【评分要求】
          1. 本题满分为 {{maxScore}} 分。
          2. **语义一致性判定**：如果学生答案与标准答案在数学上是等价的（例如：1/2 与 0.5，x>1 与 (1,+∞)，√2 与 2的1/2次方），则判定为正确，给满分。
          3. 如果学生未作答或完全错误，给0分。
          4. **不需要**展示解题过程或分析过程。
          5. 反馈 (feedback) 必须简洁：如“回答正确”或“回答错误，标准答案为...”。
          
          请严格以 JSON 格式返回：
          {
            "score": 数字 ({{maxScore}} 或 0),
            "feedback": "简洁的判定结果",
            "reasoning": "判定语义一致性的理由（简短）"
          }
        `;

        result = await this.llmService.grade(provider, {
          question: {
            ...question,
            content: (question as any).content,
            standardAnswer: (question as any).standardAnswer || '无',
            scoringCriteria: '语义一致即给满分',
            maxScore: question.maxScore,
          } as any,
          studentAnswer: answer.content,
          imageUrl: answer.originalImageUrl,
          promptTemplate,
          model,
        });
      } else {
        // AI-grade subjective questions (essay, calculation, etc.)
        const promptTemplate = `
          你是一位专业的数学老师。请根据提供的题目、标准答案、评分标准以及学生的解答进行严谨的批阅。
          
          【题目内容】
          {{questionContent}}
          
          【标准答案】
          {{standardAnswer}}

          【评分标准/参考】
          {{scoringCriteria}}
          
          【学生答题内容】
          {{studentAnswer}}
          
          【评分要求】
          1. 本题满分为 {{maxScore}} 分。
          2. 请对比学生答案与标准答案、评分标准。
          3. 如果是解答题，请采用**踩点给分**原则：
             - 识别出学生正确的步骤，并根据评分标准给予相应的步骤分。
             - 如果结果错误但过程有正确部分，严禁直接给0分。
             - 如果学生采用了不同于标准答案的正确解法，应予满分。
          4. 反馈 (feedback) 必须具体：指出学生在哪一步出错了，或者哪里表现优秀。
          5. 理由 (reasoning) 必须详细：列出得分点的明细（如：第一步公式正确 +2分，第二步计算错误 -3分）。
          
          请严格以 JSON 格式返回：
          {
            "score": 数字,
            "feedback": "具体的批改建议",
            "reasoning": "详细的得分点明细和评分理由"
          }
        `;

        result = await this.llmService.grade(provider, {
          question: {
            ...question,
            content: (question as any).content,
            standardAnswer: (question as any).standardAnswer || '无',
            scoringCriteria:
              (question as any).scoringCriteria || '参考标准答案给分',
            maxScore: question.maxScore,
          } as any,
          studentAnswer: answer.content,
          imageUrl: answer.originalImageUrl,
          promptTemplate,
          model,
        });
      }

      const newGradingResult = {
        llmProvider: provider,
        llmModel: model,
        score: result.score,
        feedback: result.feedback,
        reasoning: result.reasoning,
        isGroundTruth: isObjective,
      };

      // Update answer results — use atomic push to avoid race conditions
      // with concurrent grading jobs on the same StudentAnswer
      const existingResultIndex = answer.gradingResults.findIndex(
        (r) => r.llmProvider === provider && r.llmModel === model,
      );
      if (existingResultIndex > -1) {
        // Replace existing result for same provider+model
        answer.gradingResults[existingResultIndex] = newGradingResult;
        await this.studentAnswerModel.updateOne(
          { _id: studentAnswer._id, 'answers.questionId': questionId },
          {
            $set: {
              [`answers.$.gradingResults.${existingResultIndex}`]: newGradingResult,
            },
          },
        );
      } else {
        // Atomic push — other concurrent jobs won't overwrite
        answer.gradingResults.push(newGradingResult);
        await this.studentAnswerModel.updateOne(
          { _id: studentAnswer._id, 'answers.questionId': questionId },
          { $push: { 'answers.$.gradingResults': newGradingResult } },
        );
      }

      // Atomic backfill score/maxScore/selectedOption for Python (Gap 2, 3)
      const bestScore = Math.max(...answer.gradingResults.map((r) => r.score));
      const backfillSet: Record<string, any> = {
        'answers.$.score': bestScore,
        'answers.$.maxScore': question.maxScore,
      };
      if (
        question.type === 'choice' ||
        question.type === 'multiple_choice'
      ) {
        backfillSet['answers.$.selectedOption'] = answer.content;
      }
      const backfillResult = await this.studentAnswerModel.updateOne(
        { _id: studentAnswer._id, 'answers.questionId': questionId },
        { $set: backfillSet },
      );
      console.log(
        `[Backfill] Q${question.number} score=${bestScore}/${question.maxScore} ` +
        `type=${question.type} matched=${backfillResult.matchedCount} modified=${backfillResult.modifiedCount}`,
      );

      // Re-fetch from DB for accurate allGraded check (avoids stale in-memory state)
      const freshAnswer = await this.studentAnswerModel.findById(
        studentAnswer._id,
      );
      const allGraded = freshAnswer.answers.every(
        (a) => a.gradingResults && a.gradingResults.length > 0,
      );

      // Update overall status and total score (use freshAnswer, not stale in-memory)
      if (allGraded) {
        let totalScore = 0;
        freshAnswer.answers.forEach((a) => {
          totalScore += Math.max(
            ...(a.gradingResults || []).map((r) => r.score),
            0,
          );
        });
        await this.studentAnswerModel.updateOne(
          { _id: studentAnswer._id },
          {
            $set: {
              status: GradingStatus.COMPLETED,
              score: totalScore,
              totalScore: exam.totalScore,
            },
          },
        );
      } else {
        await this.studentAnswerModel.updateOne(
          { _id: studentAnswer._id },
          { $set: { status: GradingStatus.GRADING } },
        );
      }

      // Trigger Python error analysis when grading is complete (fire-and-forget)
      if (allGraded) {
        // Guard against multiple concurrent triggers: only create+trigger once
        const progress = await this.analysisProgressModel.findOne({
          studentAnswerId: studentAnswer._id.toString(),
        });
        if (progress) {
          // Already triggered by another concurrent job, skip
          return result;
        }

        const wrongCount = freshAnswer.answers.filter((a) => {
          const best = Math.max(
            ...(a.gradingResults || []).map((r) => r.score),
            0,
          );
          const q = exam.questions.find(
            (eq) => (eq as any)._id.toString() === String(a.questionId),
          );
          return best < (q?.maxScore || 0);
        }).length;

        const params = {
          studentAnswerId: studentAnswer._id.toString(),
          examId: studentAnswer.examId.toString(),
          studentId: studentAnswer.studentId.toString(),
        };

        // Initialize progress record (upsert to avoid duplicate key errors
        // when multiple grading jobs complete simultaneously)
        await this.analysisProgressModel.updateOne(
          { studentAnswerId: params.studentAnswerId },
          {
            $setOnInsert: {
              studentAnswerId: params.studentAnswerId,
              totalQuestions: wrongCount,
              status: 'pending',
              startedAt: new Date(),
            },
          },
          { upsert: true },
        );

        // Fire analysis asynchronously (don't block grading return),
        // but save results to StudentMistake on success
        this.analysisClient.triggerAnalysis(params).then(async ({ questionResults }) => {
          this.logger.log(
            `Saving ${questionResults.length} analysis results for studentAnswer=${params.studentAnswerId}`,
          );

          const now = new Date();
          const studentId = studentAnswer.studentId;
          const examId = studentAnswer.examId;

          for (const r of questionResults) {
            // Match Python question_number (1-based) to exam.questions[].number
            const eq = exam.questions.find(
              (q: any) => q.number === r.question_number,
            );
            if (!eq) {
              this.logger.warn(
                `No matching exam question for question_number=${r.question_number}`,
              );
              continue;
            }

            try {
              await this.mistakeModel.findOneAndUpdate(
                {
                  studentId,
                  'sourceReference.examId': examId,
                  questionId: (eq as any)._id,
                },
                {
                  $setOnInsert: {
                    studentId,
                    questionId: (eq as any)._id,
                    sourceType: SourceType.SYSTEM_EXAM,
                    sourceReference: { examId },
                    status: 'OPEN',
                    errorCount: 1,
                    lastErrorAt: now,
                  },
                  $set: {
                    'analysis.gridLabel': r.grid_label,
                    'analysis.diagnosisDetail': {
                      detail: r.diagnosis_detail,
                      confidence_breakdown: r.confidence_breakdown,
                      student_choice: r.student_choice,
                      correct_answer: r.correct_answer,
                    },
                    'analysis.confidence': r.confidence,
                    'analysis.confidenceLevel': r.confidence_level,
                    'analysis.routingPath': r.routing_path,
                    'analysis.diagnosticTrail': r.diagnostic_trail,
                    'analysis.needsConfirmation': r.needs_confirmation,
                    'analysis.pendingArbitration': r.pending_arbitration,
                  },
                },
                { upsert: true },
              );
            } catch (err: any) {
              this.logger.error(
                `Failed to save analysis for question ${r.question_number}: ${err.message}`,
              );
            }
          }

          await this.analysisProgressModel.updateOne(
            { studentAnswerId: params.studentAnswerId },
            {
              $set: {
                status: 'done',
                completedAt: now,
                resultsCount: questionResults.length,
              },
            },
          );
        }).catch(async (error) => {
          this.logger.error(
            `Analysis failed for studentAnswer=${params.studentAnswerId}: ${error.message}`,
          );
          await this.analysisProgressModel
            .updateOne(
              { studentAnswerId: params.studentAnswerId },
              { $set: { status: 'error', error: error.message } },
            )
            .exec();
        });
      }

      // Update Batch progress
      if (batchId && !batchId.startsWith('manual-')) {
        await this.updateBatchProgress(batchId, true);
      }

      return result;
    } catch (error) {
      console.error(`Grading failed for job ${job.id}:`, error);
      if (batchId && !batchId.startsWith('manual-')) {
        await this.updateBatchProgress(batchId, false);
      }
      throw error;
    }
  }

  private async updateBatchProgress(batchId: string, success: boolean) {
    const update: any = {
      $inc: success ? { completedJobs: 1 } : { failedJobs: 1 },
    };

    const batch = await this.gradingBatchModel.findByIdAndUpdate(
      batchId,
      update,
      { new: true },
    );
    if (batch) {
      if (batch.completedJobs + batch.failedJobs >= batch.totalJobs) {
        batch.status =
          batch.failedJobs > 0 ? GradingStatus.FAILED : GradingStatus.COMPLETED;
        await batch.save();
      }
    }
  }
}
