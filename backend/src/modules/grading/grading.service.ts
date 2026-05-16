import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  StudentAnswer,
  StudentAnswerDocument,
  Answer,
} from './schemas/student-answer.schema';
import { Student, StudentDocument } from './schemas/student.schema';
import {
  GradingBatch,
  GradingBatchDocument,
} from './schemas/grading-batch.schema';
import {
  StudentReport,
  StudentReportDocument,
} from './schemas/student-report.schema';
import { Exam, ExamDocument } from '../exam/schemas/exam.schema';
import {
  KnowledgePoint,
  KnowledgePointDocument,
} from '../exam/schemas/knowledge-point.schema';
import { LLMService } from '../llm/llm.service';
import { LLMConfigService } from '../llm/llm-config.service';
import { OssService } from '../../shared/services/oss.service';
import { v4 as uuidv4 } from 'uuid';
import { Types } from 'mongoose';
import * as path from 'path';
import { GradingStatus } from '../../shared/types';

@Injectable()
export class GradingService {
  constructor(
    @InjectQueue('grading') private gradingQueue: Queue,
    @InjectModel(StudentAnswer.name)
    private studentAnswerModel: Model<StudentAnswerDocument>,
    @InjectModel(Student.name) private studentModel: Model<StudentDocument>,
    @InjectModel(GradingBatch.name)
    private gradingBatchModel: Model<GradingBatchDocument>,
    @InjectModel(StudentReport.name)
    private studentReportModel: Model<StudentReportDocument>,
    @InjectModel(Exam.name) private examModel: Model<ExamDocument>,
    @InjectModel(KnowledgePoint.name)
    private kpModel: Model<KnowledgePointDocument>,
    private llmService: LLMService,
    private llmConfigService: LLMConfigService,
    private ossService: OssService,
  ) {}

  /**
   * Normalize answer content to ensure it's never empty.
   * Handles empty strings, whitespace-only, null, undefined, and stringified null/undefined.
   * Returns the original content (trimmed) if valid, otherwise returns '未作答'.
   */
  private normalizeAnswerContent(content: any): string {
    if (content === null || content === undefined) {
      return '未作答';
    }

    const strContent = String(content).trim();

    // Check for empty or just whitespace
    if (!strContent || strContent === '') {
      return '未作答';
    }

    // Check for "null" or "undefined" strings (from String() conversion)
    if (strContent === 'null' || strContent === 'undefined') {
      return '未作答';
    }

    return strContent;
  }

  // ... (existing methods)

  async generateReport(studentId: string, examId?: string) {
    const student = await this.studentModel.findById(studentId);
    if (!student) throw new Error('Student not found');

    const query: any = { studentId: new Types.ObjectId(studentId) };
    if (examId) query.examId = new Types.ObjectId(examId);

    const answers = await this.studentAnswerModel.find(query).exec();
    if (answers.length === 0)
      throw new Error('No graded answers found for this student');

    // Aggregate knowledge point scores
    const knowledgeMap = {}; // { kpId: { score, total, name } }
    const answerIds = answers.map((a) => (a as any)._id);
    let totalAchievedScore = 0;
    let totalPossibleScore = 0;

    // First pass: collect all unique KP IDs
    const uniqueKpIds = new Set<string>();
    for (const answerRecord of answers) {
      const exam = await this.examModel.findById(answerRecord.examId);
      if (!exam) continue;
      for (const answer of answerRecord.answers) {
        const question = exam.questions.find(
          (q) => (q as any)._id.toString() === answer.questionId,
        );
        if (question?.knowledgePoints) {
          question.knowledgePoints.forEach((id) =>
            uniqueKpIds.add(id.toString()),
          );
        }
      }
    }

    // Batch fetch KP names
    const kpNamesMap = new Map();
    if (uniqueKpIds.size > 0) {
      const kps = await this.kpModel.find({
        _id: {
          $in: Array.from(uniqueKpIds).map((id) => new Types.ObjectId(id)),
        },
      });
      kps.forEach((kp) => kpNamesMap.set(kp._id.toString(), kp.name));
    }

    for (const answerRecord of answers) {
      const exam = await this.examModel.findById(answerRecord.examId);
      if (!exam) continue;

      for (const answer of answerRecord.answers) {
        const question = exam.questions.find(
          (q) => (q as any)._id.toString() === answer.questionId,
        );
        if (!question) continue;

        // Get student's max score for this question across all LLMs
        const studentScore =
          answer.gradingResults.length > 0
            ? Math.max(...answer.gradingResults.map((r) => r.score))
            : 0;

        totalAchievedScore += studentScore;
        totalPossibleScore += question.maxScore;

        if (question.knowledgePoints && question.knowledgePoints.length > 0) {
          for (const kpId of question.knowledgePoints) {
            const idStr = kpId.toString();
            if (!knowledgeMap[idStr]) {
              knowledgeMap[idStr] = {
                score: 0,
                total: 0,
                name: kpNamesMap.get(idStr) || '未知知识点',
              };
            }
            knowledgeMap[idStr].score += studentScore;
            knowledgeMap[idStr].total += question.maxScore;
          }
        }
      }
    }

    // AI Analysis
    const prompt = `
      请根据以下学生的知识点得分情况生成一份学习报告。
      学生姓名：${student.name}
      知识点数据：${JSON.stringify(knowledgeMap)}
      总体得分：${totalAchievedScore} / ${totalPossibleScore}
      
      请提供：
      1. 3个薄弱知识点
      2. 3个擅长知识点
      3. 整体学习建议（200字以内）

      请以 JSON 格式返回：
      {
        "weaknesses": ["知识点1", "知识点2", "知识点3"],
        "strengths": ["知识点1", "知识点2", "知识点3"],
        "analysis": "建议内容..."
      }
    `;

    const aiRes = await this.llmService.generate('deepseek', {
      prompt,
      jsonMode: true,
    });
    const analysisResult = JSON.parse(aiRes.content);

    const report = new this.studentReportModel({
      studentId: new Types.ObjectId(studentId),
      answerIds,
      type: examId ? 'single' : 'aggregate',
      examId: examId ? new Types.ObjectId(examId) : undefined,
      knowledgeMap,
      score: totalAchievedScore,
      totalScore: totalPossibleScore,
      weaknesses: analysisResult.weaknesses,
      strengths: analysisResult.strengths,
      analysis: analysisResult.analysis,
    });

    return report.save();
  }

  async getStudentReports(studentId: string) {
    return this.studentReportModel
      .find({ studentId: new Types.ObjectId(studentId) })
      .sort({ createdAt: -1 })
      .exec();
  }

  // Student Management
  async findAllStudents(query?: any): Promise<
    | StudentDocument[]
    | {
        data: StudentDocument[];
        total: number;
        page: number;
        pageSize: number;
        totalPages: number;
      }
  > {
    // If no query provided, return all (legacy behavior)
    if (!query || Object.keys(query).length === 0) {
      return this.studentModel.find().exec();
    }

    // New behavior with pagination and filtering
    const {
      school,
      grade,
      class: className,
      search,
      page = 1,
      pageSize = 10,
      sortBy = 'createdAt',
      sortOrder = 'desc',
      examId,
      submissionStatus,
    } = query;
    const filter: any = {};

    // Basic filters
    if (school) filter.school = school;
    if (grade) filter.grade = grade;
    if (className) filter.class = className;

    // Text search (name or studentNumber)
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { studentNumber: { $regex: search, $options: 'i' } },
      ];
    }

    // Handle submission status filtering
    let submittedStudentIds: Set<string> = new Set();
    if (examId && submissionStatus && submissionStatus !== 'all') {
      const answers = await this.studentAnswerModel
        .find({ examId })
        .select('studentId')
        .exec();
      submittedStudentIds = new Set(answers.map((a) => a.studentId.toString()));

      if (submissionStatus === 'submitted') {
        filter._id = {
          $in: Array.from(submittedStudentIds).map(
            (id) => new Types.ObjectId(id),
          ),
        };
      } else if (submissionStatus === 'unsubmitted') {
        filter._id = {
          $nin: Array.from(submittedStudentIds).map(
            (id) => new Types.ObjectId(id),
          ),
        };
      }
    }

    const skip = (page - 1) * pageSize;
    const sortOption: any = {};
    sortOption[sortBy] = sortOrder === 'asc' ? 1 : -1;

    const [data, total] = await Promise.all([
      this.studentModel
        .find(filter)
        .skip(skip)
        .limit(pageSize)
        .sort(sortOption)
        .exec(),
      this.studentModel.countDocuments(filter),
    ]);

    return {
      data,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async createStudent(data: any): Promise<StudentDocument> {
    const { _id, ...cleanData } = data;
    return new this.studentModel(cleanData).save();
  }

  async updateStudent(id: string, data: any): Promise<StudentDocument> {
    const { _id, ...cleanData } = data;
    return this.studentModel
      .findByIdAndUpdate(id, cleanData, { new: true })
      .exec();
  }

  async removeStudent(id: string): Promise<any> {
    return this.studentModel.findByIdAndDelete(id).exec();
  }

  async findStudentById(id: string): Promise<StudentDocument> {
    const student = await this.studentModel.findById(id).exec();
    if (!student) {
      throw new Error('Student not found');
    }
    return student;
  }

  // Grading Tasks
  async startBatchGrading(params: {
    examId: string;
    studentAnswerIds: string[];
    providers: { name: string; model: string }[];
    iterations?: number;
    questionIds?: string[]; // 新增可选参数
  }) {
    const {
      examId,
      studentAnswerIds,
      providers,
      iterations = 1,
      questionIds: targetQuestionIds,
    } = params;

    // 1. Get questions for this batch
    const exam = await this.examModel.findById(examId);
    if (!exam) throw new Error('Exam not found');

    // 如果指定了题目，则只使用指定的题目，否则使用全卷题目
    const questionIds =
      targetQuestionIds && targetQuestionIds.length > 0
        ? targetQuestionIds
        : exam.questions.map((q) => (q as any)._id.toString());

    const totalJobs =
      studentAnswerIds.length *
      questionIds.length *
      providers.length *
      iterations;

    // 2. Create GradingBatch record
    const batch = new this.gradingBatchModel({
      examId: new Types.ObjectId(examId),
      studentAnswerIds: studentAnswerIds.map((id) => new Types.ObjectId(id)),
      providers,
      totalJobs,
      completedJobs: 0,
      failedJobs: 0,
      status: GradingStatus.GRADING,
    });
    await batch.save();

    const batchId = (batch as any)._id.toString();

    // 3. Queue jobs
    const jobs = [];
    for (let i = 0; i < iterations; i++) {
      for (const answerId of studentAnswerIds) {
        for (const questionId of questionIds) {
          for (const provider of providers) {
            jobs.push({
              name: 'grade-question',
              data: {
                examId,
                answerId,
                questionId,
                provider: provider.name,
                model: provider.model,
                batchId,
              },
            });
          }
        }
      }
    }

    await this.gradingQueue.addBulk(jobs);
    return batch;
  }

  async getBatchStatus(batchId: string) {
    return this.gradingBatchModel.findById(batchId);
  }

  async getActiveBatches() {
    return this.gradingBatchModel
      .find({
        status: GradingStatus.GRADING,
      })
      .populate({
        path: 'examId',
        select: 'name',
      })
      .populate({
        path: 'studentAnswerIds',
        select: 'studentName',
      })
      .sort({ createdAt: -1 })
      .exec();
  }

  /**
   * 按条件清除队列
   * @param filters 包含 examId, studentAnswerId, model
   */
  async clearQueueBy(filters: {
    examId?: string;
    studentAnswerId?: string;
    model?: string;
  }) {
    const query: any = { status: GradingStatus.GRADING };

    if (filters.examId) {
      query.examId = new Types.ObjectId(filters.examId);
    }

    if (filters.studentAnswerId) {
      query.studentAnswerIds = new Types.ObjectId(filters.studentAnswerId);
    }

    if (filters.model) {
      query['providers.model'] = filters.model;
    }

    // 1. 查找匹配的批次
    const batchesToCancel = await this.gradingBatchModel.find(query);
    if (batchesToCancel.length === 0) return { success: true, count: 0 };

    // 2. 将这些批次标记为失败/取消
    const batchIds = batchesToCancel.map((b) => b._id);
    await this.gradingBatchModel.updateMany(
      { _id: { $in: batchIds } },
      { status: GradingStatus.FAILED, error: 'User Cancelled' },
    );

    // 3. 如果是全局清空（无特定过滤条件），则直接 drain 队列
    if (!filters.examId && !filters.studentAnswerId && !filters.model) {
      await this.gradingQueue.drain();
    }

    return { success: true, count: batchesToCancel.length };
  }

  async clearGradingQueue() {
    return this.clearQueueBy({});
  }

  async clearGradingResults(answerId: string) {
    const studentAnswer = await this.studentAnswerModel.findById(answerId);
    if (!studentAnswer) throw new Error('Student answer record not found');

    studentAnswer.answers.forEach((answer) => {
      answer.gradingResults = [];
    });

    return studentAnswer.save();
  }

  async reGradeQuestion(params: {
    answerId: string;
    questionId: string;
    provider: string;
    model: string;
  }) {
    const { answerId, questionId, provider, model } = params;

    // Create a mini batch for a single job to track progress if needed,
    // or just return the job info. For simplicity, let's just queue it.
    // We can use a special batchId or null.

    const job = await this.gradingQueue.add('grade-question', {
      answerId,
      questionId,
      provider,
      model,
      batchId: 'manual-' + uuidv4(),
    });

    return { jobId: job.id };
  }

  async startGradingTask(params: {
    answerId: string;
    questionIds: string[];
    providers: { name: string; model: string }[];
    iterations?: number;
  }) {
    const studentAnswer = await this.studentAnswerModel.findById(
      params.answerId,
    );
    if (!studentAnswer) throw new Error('Student answer not found');

    return this.startBatchGrading({
      examId: studentAnswer.examId.toString(),
      studentAnswerIds: [params.answerId],
      providers: params.providers,
      questionIds: params.questionIds, // 修复：正确透传题目 ID 列表
      iterations: params.iterations,
    });
  }

  // Answer Recognition
  async prepareStudentSlices(
    examId: string,
    studentId: string,
    files: Array<Express.Multer.File>,
    slicesMetadata: any[],
  ): Promise<any> {
    const exam = await this.examModel.findById(examId);
    const student = await this.studentModel.findById(studentId);
    if (!exam || !student) throw new Error('Exam or Student not found');

    const savedUrls: string[] = [];
    for (const file of files) {
      const ext = path.extname(file.originalname) || '.png';
      const filename = `${uuidv4()}${ext}`;
      const objectPath = `zhaokao-exam/exampic/${examId}/students/${studentId}/${filename}`;
      const url = await this.ossService.upload(file.buffer, objectPath);
      savedUrls.push(url);
    }

    let studentAnswer = await this.studentAnswerModel.findOne({
      examId,
      studentId,
    });
    if (!studentAnswer) {
      const initialAnswers = exam.questions.map((q) => ({
        questionId: (q as any)._id,
        content: '正在识别...',
        originalImageUrl: '',
        gradingResults: [],
      }));
      studentAnswer = new this.studentAnswerModel({
        examId: new Types.ObjectId(examId),
        studentId: new Types.ObjectId(studentId),
        studentName: student.name,
        answers: initialAnswers,
      });
    }

    // Assign image URLs
    slicesMetadata.forEach((meta, idx) => {
      const imageUrl = savedUrls[meta.fileIndex ?? idx];
      const qNums = this.expandQuestionNumbers(meta.questionNumbers, meta.type);

      qNums.forEach((num) => {
        const question = exam.questions.find((q) => q.number === num);
        if (question) {
          const ansIdx = studentAnswer.answers.findIndex(
            (a) => a.questionId.toString() === (question as any)._id.toString(),
          );
          if (ansIdx >= 0) {
            studentAnswer.answers[ansIdx].originalImageUrl = imageUrl;
            studentAnswer.answers[ansIdx].content = '等待识别...';
          }
        }
      });
    });

    return studentAnswer.save();
  }

  private expandQuestionNumbers(input: string, type?: string): number[] {
    if (!input) return [];

    // 1. Handle explicit range "1-8"
    if (String(input).includes('-')) {
      const parts = String(input)
        .split('-')
        .map((p) => parseInt(p.trim()))
        .filter((n) => !isNaN(n));
      if (parts.length === 2) {
        const start = Math.min(parts[0], parts[1]);
        const end = Math.max(parts[0], parts[1]);
        const result = [];
        for (let i = start; i <= end; i++) result.push(i);
        return result;
      }
    }

    // 2. Handle comma separated list "1,2,3" or "1,8"
    const nums = String(input)
      .split(/[,，\s]+/)
      .map((n) => parseInt(n.trim()))
      .filter((n) => !isNaN(n));

    // 3. Special case: if exactly 2 numbers and type is 'batch_*', treat as range (as requested)
    if (
      nums.length === 2 &&
      nums[1] > nums[0] &&
      type &&
      type.startsWith('batch')
    ) {
      const result = [];
      for (let i = nums[0]; i <= nums[1]; i++) result.push(i);
      return result;
    }

    return nums;
  }

  async recognizeStructuredSlices(
    examId: string,
    studentId: string,
    files: Array<Express.Multer.File>,
    slicesMetadata: any[],
  ): Promise<any> {
    const exam = await this.examModel.findById(examId);
    const student = await this.studentModel.findById(studentId);
    if (!exam || !student) throw new Error('Exam or Student not found');

    const savedUrls: string[] = [];
    const base64Images: string[] = [];

    // 1. Upload and Prepare Images
    for (const file of files) {
      const ext = path.extname(file.originalname) || '.png';
      const filename = `${uuidv4()}${ext}`;
      const objectPath = `zhaokao-exam/exampic/${examId}/students/${studentId}/${filename}`;
      const url = await this.ossService.upload(file.buffer, objectPath);
      savedUrls.push(url);

      const base64Image = `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
      base64Images.push(base64Image);
    }

    // 2. Initialize Answer Record and pre-assign Image URLs
    let studentAnswer = await this.studentAnswerModel.findOne({
      examId,
      studentId,
    });
    if (!studentAnswer) {
      const initialAnswers = exam.questions.map((q) => ({
        questionId: (q as any)._id,
        content: '未作答',
        originalImageUrl: '',
        gradingResults: [],
      }));
      studentAnswer = new this.studentAnswerModel({
        examId: new Types.ObjectId(examId),
        studentId: new Types.ObjectId(studentId),
        studentName: student.name,
        answers: initialAnswers,
      });
    }

    // Force assign image URLs to questions based on metadata BEFORE AI recognition
    slicesMetadata.forEach((meta, idx) => {
      const imageUrl = savedUrls[meta.fileIndex ?? idx];
      const qNums = this.expandQuestionNumbers(meta.questionNumbers, meta.type);

      qNums.forEach((num) => {
        const question = exam.questions.find((q) => q.number === num);
        if (question) {
          const ansIdx = studentAnswer.answers.findIndex(
            (a) => a.questionId.toString() === (question as any)._id.toString(),
          );
          if (ansIdx >= 0) {
            studentAnswer.answers[ansIdx].originalImageUrl = imageUrl;
          }
        }
      });
    });

    await studentAnswer.save();

    // 3. Process Recognition (Keep synchronous for now but improve result merging)
    const tasks = slicesMetadata.map(async (meta, index) => {
      const fileIndex = meta.fileIndex !== undefined ? meta.fileIndex : index;
      if (fileIndex >= base64Images.length) return null;

      const base64 = base64Images[fileIndex];
      const imageUrl = savedUrls[fileIndex];
      let prompt = '';
      let systemPrompt = '';

      const qNums = this.expandQuestionNumbers(meta.questionNumbers, meta.type);
      const qNumsStr = qNums.join(', ');

      // Determine prompt based on type
      if (meta.type.includes('choice')) {
        const template = await this.llmConfigService.getTemplateContent(
          'recognize_choice_group',
        );
        prompt = template.replace('{{QUESTION_NUMBERS}}', qNumsStr);
        systemPrompt =
          '你是一个阅卷助手。请识别选择题。如果是多选，选项间用逗号分隔。';
      } else if (meta.type.includes('fill')) {
        const template = await this.llmConfigService.getTemplateContent(
          'recognize_fill_group',
        );
        prompt = template.replace('{{QUESTION_NUMBERS}}', qNumsStr);
        systemPrompt = '你是一个阅卷助手。请识别填空题答案。';
      } else if (meta.type.includes('essay')) {
        const template = await this.llmConfigService.getTemplateContent(
          'recognize_essay_group',
        );
        prompt = template.replace('{{QUESTION_NUMBERS}}', qNumsStr);
        systemPrompt = '你是一个阅卷助手。请识别解答题过程。';
      } else {
        prompt = `识别第 ${qNumsStr} 题的作答内容。`;
      }

      try {
        const recognitionProvider =
          await this.llmConfigService.getActiveProviderByName('doubao');
        const providerName = recognitionProvider?.provider || 'doubao';
        const model = recognitionProvider?.model || 'doubao-seed-1-8-251228';

        const response = await this.llmService.generate(providerName, {
          prompt:
            systemPrompt + '\n' + prompt + '\n请务必以 JSON 格式返回结果。',
          images: [base64],
          jsonMode: true,
          model,
        });

        console.log(
          `[Batch Recognition] Raw AI Response for slice ${index}: ${response.content}`,
        );

        let parsed: any;
        try {
          parsed = JSON.parse(response.content);
        } catch (e) {
          console.error(
            `[Batch Recognition] Failed to parse JSON for slice ${index}`,
          );
          return [];
        }

        let answers: any[] = [];
        if (Array.isArray(parsed)) {
          answers = parsed;
        } else if (parsed.answers && Array.isArray(parsed.answers)) {
          answers = parsed.answers;
        } else if (parsed.answer) {
          answers = Array.isArray(parsed.answer)
            ? parsed.answer
            : [parsed.answer];
        } else if (typeof parsed === 'object' && parsed !== null) {
          // Support Map format: { "1": "A", "2": ["B", "C"] }
          Object.entries(parsed).forEach(([key, value]) => {
            if (/^\d+$/.test(key)) {
              if (typeof value === 'string' || typeof value === 'number') {
                answers.push({ number: key, content: value });
              } else if (Array.isArray(value)) {
                answers.push({ number: key, content: value.join(',') });
              }
            }
          });
        }

        // Normalization helper
        const extractNum = (n: any): number | null => {
          if (typeof n === 'number') return n;
          if (typeof n === 'string') {
            const m = n.match(/\d+/);
            return m ? parseInt(m[0]) : null;
          }
          return null;
        };

        return answers
          .map((ans) => {
            const num = extractNum(
              ans.number ?? ans.questionNumber ?? ans.qNum ?? ans.no,
            );
            const content = ans.content ?? ans.answer ?? ans.ans ?? ans.result;
            if (num !== null && content !== undefined) {
              return {
                number: num,
                content: this.normalizeAnswerContent(content),
                originalImageUrl: imageUrl,
              };
            }
            return null;
          })
          .filter((a) => a);
      } catch (error) {
        console.error(`Error recognizing slice ${index}:`, error);
        return [];
      }
    });

    const results = await Promise.all(tasks);
    const flatAnswers = results.flat().filter((a) => a);

    // 4. Update contents from AI results
    let updateCount = 0;
    for (const rec of flatAnswers) {
      const matchedQuestion = exam.questions.find(
        (q) => q.number === rec.number,
      );
      if (matchedQuestion) {
        const ansIdx = studentAnswer.answers.findIndex(
          (a) =>
            a.questionId.toString() === (matchedQuestion as any)._id.toString(),
        );
        if (ansIdx >= 0) {
          studentAnswer.answers[ansIdx].content = rec.content;
          studentAnswer.answers[ansIdx].gradingResults = [];
          updateCount++;
        }
      }
    }

    console.log(
      `[Batch Recognition] Total updated questions in structured flow: ${updateCount}`,
    );
    return studentAnswer.save();
  }

  async recognizeStudentSlices(
    examId: string,
    studentId: string,
    files: Array<Express.Multer.File>,
  ): Promise<any> {
    const exam = await this.examModel.findById(examId);
    const student = await this.studentModel.findById(studentId);
    if (!exam || !student) throw new Error('Exam or Student not found');

    const savedUrls: string[] = [];
    const base64Images: string[] = [];

    for (const file of files) {
      const ext = path.extname(file.originalname) || '.png';
      const filename = `${uuidv4()}${ext}`;
      const objectPath = `zhaokao-exam/exampic/${examId}/students/${studentId}/${filename}`;
      const url = await this.ossService.upload(file.buffer, objectPath);
      savedUrls.push(url);
      const base64Image = `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
      base64Images.push(base64Image);
    }

    const questionsContext = exam.questions.map((q) => ({
      number: q.number,
      type: q.type,
      content: q.content.substring(0, 50) + '...', // Truncate content for prompt
      score: q.maxScore,
    }));

    const template = await this.llmConfigService.getTemplateContent(
      'recognize_student_answers',
    );
    const prompt = template
      .replace(/{{COUNT}}/g, questionsContext.length.toString())
      .replace('{{QUESTIONS_JSON}}', JSON.stringify(questionsContext, null, 2));

    const recognitionProvider =
      await this.llmConfigService.getActiveProviderByName('doubao');
    const providerName = recognitionProvider?.provider || 'doubao';
    const model = recognitionProvider?.model || 'doubao-seed-1-8-251228';

    const response = await this.llmService.generate(providerName, {
      prompt: prompt + '\n请务必以 JSON 格式返回结果。',
      images: base64Images,
      jsonMode: true,
      model,
    });

    let recognizedAnswers = [];
    try {
      const parsed = JSON.parse(response.content);
      recognizedAnswers = parsed.answers;
    } catch (e) {
      throw new Error('AI识别返回格式错误');
    }

    const answers: Answer[] = exam.questions.map((q) => {
      const rec = recognizedAnswers.find((r: any) => r.number === q.number);
      return {
        questionId: (q as any)._id,
        content: this.normalizeAnswerContent(rec?.content),
        originalImageUrl: savedUrls[0], // Assuming all slices map to the first image for simplicity
        gradingResults: [],
        mistakeStatus: 'NONE', // Default mistake status
      };
    });

    const existing = await this.studentAnswerModel.findOne({
      examId,
      studentId,
    });
    if (existing) {
      existing.answers = answers;
      return existing.save();
    }

    return new this.studentAnswerModel({
      examId: new Types.ObjectId(examId),
      studentId: new Types.ObjectId(studentId),
      studentName: student.name,
      answers,
    }).save();
  }

  async recognizeSingleQuestion(
    examId: string,
    studentId: string,
    questionId: string,
    file: Express.Multer.File,
  ): Promise<any> {
    const exam = await this.examModel.findById(examId);
    if (!exam) throw new Error('Exam not found');

    const question = exam.questions.find(
      (q: any) => q._id.toString() === questionId,
    );
    if (!question) throw new Error('Question not found');

    const ext = path.extname(file.originalname) || '.png';
    const filename = `${uuidv4()}${ext}`;
    const objectPath = `zhaokao-exam/exampic/${examId}/students/${studentId}/${filename}`;
    const url = await this.ossService.upload(file.buffer, objectPath);
    const base64 = `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;

    let prompt = '';
    let systemPrompt = '';
    const type = question.type as string;
    const qNum = question.number;

    if (
      type === 'choice' ||
      type === 'single_choice' ||
      type === 'multiple_choice'
    ) {
      const template = await this.llmConfigService.getTemplateContent(
        'recognize_choice_group',
      );
      prompt = template.replace('{{QUESTION_NUMBERS}}', String(qNum));
      systemPrompt = '请识别选择题。';
    } else if (type === 'fill') {
      const template = await this.llmConfigService.getTemplateContent(
        'recognize_fill_in_blank',
      );
      prompt = template.replace('{{QUESTION_NUMBER}}', String(qNum));
      systemPrompt = '请识别填空题。';
    } else if (type === 'essay') {
      const template =
        await this.llmConfigService.getTemplateContent('recognize_essay');
      prompt = template.replace('{{QUESTION_NUMBER}}', String(qNum));
      systemPrompt = '请识别解答题。';
    } else {
      prompt = '请识别此题答案';
    }

    const recognitionProvider =
      await this.llmConfigService.getActiveProviderByName('doubao');
    const providerName = recognitionProvider?.provider || 'doubao';
    const model = recognitionProvider?.model || 'doubao-seed-1-8-251228';

    const response = await this.llmService.generate(providerName, {
      prompt: systemPrompt + '\n' + prompt + '\n请务必以 JSON 格式返回结果。',
      images: [base64],
      jsonMode: true,
      model,
    });

    let content = '未能识别';
    try {
      const parsed = JSON.parse(response.content);
      if (parsed.content) content = parsed.content;
      else if (parsed.answer) content = parsed.answer.content || parsed.answer;
      else if (parsed.answers && parsed.answers.length > 0)
        content = parsed.answers[0].content;
    } catch (e) {}

    // Normalize the extracted content to handle empty/invalid values
    content = this.normalizeAnswerContent(content);

    let studentAnswer = await this.studentAnswerModel.findOne({
      examId,
      studentId,
    });
    if (!studentAnswer) {
      studentAnswer = new this.studentAnswerModel({
        examId: new Types.ObjectId(examId),
        studentId: new Types.ObjectId(studentId),
        answers: [],
      });
    }

    const existingAnswerIndex = studentAnswer.answers.findIndex(
      (a) => a.questionId.toString() === questionId,
    );
    if (existingAnswerIndex >= 0) {
      studentAnswer.answers[existingAnswerIndex].content = content;
      studentAnswer.answers[existingAnswerIndex].originalImageUrl = url;
    } else {
      studentAnswer.answers.push({
        questionId: questionId,
        content,
        originalImageUrl: url,
        gradingResults: [],
        mistakeStatus: 'NONE',
      });
    }

    return studentAnswer.save();
  }

  async reRecognizeAnswer(
    examId: string,
    studentId: string,
    questionId: string,
    type: string,
    overrideImage?: string,
    questionNumbers?: string,
  ): Promise<any> {
    const exam = await this.examModel.findById(examId);
    const studentAnswer = await this.studentAnswerModel.findOne({
      examId,
      studentId,
    });
    if (!exam || !studentAnswer) throw new Error('Record not found');

    const question = exam.questions.find(
      (q: any) => q._id.toString() === questionId,
    );
    if (!question) throw new Error('Question not found');

    const answerEntry = studentAnswer.answers.find(
      (a) => a.questionId.toString() === questionId,
    );
    const imageUrl =
      overrideImage || (answerEntry ? answerEntry.originalImageUrl : '');

    if (!imageUrl) throw new Error('No original image found to re-recognize');

    // Use provided questionNumbers or fallback to single question number
    const qNums = this.expandQuestionNumbers(
      questionNumbers || String(question.number),
      type || 'batch_essay', // Default to essay if type is not provided
    );
    const qNumsStr = qNums.join(', ');

    let prompt = '';
    let systemPrompt = '';

    // Handle undefined type gracefully - default to essay mode
    const safeType = type || 'batch_essay';

    if (safeType.includes('choice')) {
      const template = await this.llmConfigService.getTemplateContent(
        'recognize_choice_group',
      );
      prompt = template.replace('{{QUESTION_NUMBERS}}', qNumsStr);
      systemPrompt = safeType.includes('multi')
        ? '请识别多选题。'
        : '请识别单选题。';
    } else if (safeType.includes('fill')) {
      const template = await this.llmConfigService.getTemplateContent(
        'recognize_fill_group',
      );
      prompt = template.replace('{{QUESTION_NUMBERS}}', qNumsStr);
      systemPrompt = '请识别填空题。';
    } else if (safeType.includes('essay')) {
      const template = await this.llmConfigService.getTemplateContent(
        'recognize_essay_group',
      );
      prompt = template.replace('{{QUESTION_NUMBERS}}', qNumsStr);
      systemPrompt = '请识别解答题。';
    } else {
      prompt = `请识别第 ${qNumsStr} 题的答案`;
    }

    try {
      const recognitionProvider =
        await this.llmConfigService.getActiveProviderByName('doubao');
      const providerName = recognitionProvider?.provider || 'doubao';
      const model = recognitionProvider?.model || 'doubao-seed-1-8-251228';

      const response = await this.llmService.generate(providerName, {
        prompt: systemPrompt + '\n' + prompt + '\n请务必以 JSON 格式返回结果。',
        images: [imageUrl],
        jsonMode: true,
        model,
      });

      console.log(`[Recognition] Raw AI Response: ${response.content}`);

      let parsed: any;
      try {
        parsed = JSON.parse(response.content);
      } catch (e) {
        console.error('[Recognition] Failed to parse AI JSON response');
        throw new Error('AI 返回格式非有效 JSON');
      }

      let recognizedAnswers: any[] = [];

      // Robust Extraction Logic
      if (Array.isArray(parsed)) {
        recognizedAnswers = parsed;
      } else if (parsed.answers && Array.isArray(parsed.answers)) {
        recognizedAnswers = parsed.answers;
      } else if (parsed.answer) {
        recognizedAnswers = Array.isArray(parsed.answer)
          ? parsed.answer
          : [parsed.answer];
      } else if (parsed.content && qNums.length === 1) {
        recognizedAnswers = [{ number: qNums[0], content: parsed.content }];
      } else if (typeof parsed === 'object' && parsed !== null) {
        // Support Map format: { "1": "A", "2": ["B", "C"] }
        Object.entries(parsed).forEach(([key, value]) => {
          const isNumericKey =
            /^\d+$/.test(key) || qNums.includes(parseInt(key));
          if (isNumericKey) {
            if (typeof value === 'string' || typeof value === 'number') {
              recognizedAnswers.push({ number: key, content: value });
            } else if (Array.isArray(value)) {
              recognizedAnswers.push({ number: key, content: value.join(',') });
            }
          }
        });
      }

      // Helper to normalize number
      const extractNum = (n: any): number | null => {
        if (typeof n === 'number') return n;
        if (typeof n === 'string') {
          const match = n.match(/\d+/);
          return match ? parseInt(match[0]) : null;
        }
        return null;
      };

      // Update all questions found in the AI response
      let updateCount = 0;
      for (const rec of recognizedAnswers) {
        // Support various key names used by different LLMs
        const rawNum = rec.number ?? rec.questionNumber ?? rec.qNum ?? rec.no;
        const content = rec.content ?? rec.answer ?? rec.ans ?? rec.result;

        const num = extractNum(rawNum);
        if (num !== null && content !== undefined) {
          const matchedQuestion = exam.questions.find((q) => q.number === num);
          if (matchedQuestion) {
            const ansIdx = studentAnswer.answers.findIndex(
              (a) =>
                a.questionId.toString() ===
                (matchedQuestion as any)._id.toString(),
            );
            if (ansIdx >= 0) {
              studentAnswer.answers[ansIdx].content =
                this.normalizeAnswerContent(content);
              studentAnswer.answers[ansIdx].gradingResults = [];
              updateCount++;
              console.log(
                `[Recognition] Updated Question ${num} with content: ${content}`,
              );
            }
          }
        }
      }

      console.log(
        `[Recognition] Total updated questions: ${updateCount} / Requested: ${qNums.length}`,
      );

      await studentAnswer.save();
      return studentAnswer;
    } catch (e) {
      console.error(`[Recognition] Error in reRecognizeAnswer: ${e.message}`);
      throw new Error('识别失败: ' + e.message);
    }
  }

  async deleteSingleAnswer(
    examId: string,
    studentId: string,
    questionId: string,
  ): Promise<any> {
    const studentAnswer = await this.studentAnswerModel.findOne({
      examId,
      studentId,
    });
    if (!studentAnswer) throw new Error('Student answer record not found');
    studentAnswer.answers = studentAnswer.answers.filter(
      (a) => a.questionId.toString() !== questionId,
    );
    return studentAnswer.save();
  }

  async deleteStudentAnswers(examId: string, studentId: string): Promise<any> {
    return this.studentAnswerModel
      .findOneAndDelete({ examId, studentId })
      .exec();
  }

  async findStudentAnswers(examId: string): Promise<any[]> {
    // Use lean() for better performance and query in parallel
    const [answers, exam] = await Promise.all([
      this.studentAnswerModel.find({ examId }).lean().exec(),
      this.examModel.findById(examId).select('totalScore').lean().exec(),
    ]);

    // Cache exam total score
    const examTotalScore = exam?.totalScore || 0;

    return answers.map((answer) => {
      // Provide fallback for score and totalScore if not stored in DB
      if (!answer.totalScore || answer.totalScore === 0) {
        answer.totalScore = examTotalScore;
      }

      // Only calculate score if not already stored
      if (!answer.score || answer.score === 0) {
        let currentTotal = 0;
        // Use optional chaining and early continue for performance
        for (const a of answer.answers || []) {
          const results = a.gradingResults;
          if (results && results.length > 0) {
            // Use reduce instead of map+Math.max for better performance
            let maxScore = results[0].score;
            for (let i = 1; i < results.length; i++) {
              if (results[i].score > maxScore) maxScore = results[i].score;
            }
            currentTotal += maxScore;
          }
        }
        answer.score = currentTotal;
      }
      return answer;
    });
  }

  // Lightweight method to get only student summaries for an exam (no detailed answers)
  async findStudentAnswerSummaries(examId: string): Promise<any[]> {
    // Use aggregation for efficient projection - exclude large answers array
    const summaries = await this.studentAnswerModel
      .find({ examId })
      .select(
        '_id studentId studentName score totalScore status createdAt updatedAt',
      )
      .lean()
      .exec();

    return summaries.map((summary) => ({
      _id: summary._id,
      studentId: summary.studentId,
      studentName: summary.studentName,
      score: summary.score || 0,
      totalScore: summary.totalScore || 0,
      status: summary.status,
      createdAt: summary.createdAt,
      updatedAt: summary.updatedAt,
    }));
  }

  async findStudentAnswersByStudent(
    studentId: string,
    uploadedOnly = false,
  ): Promise<any[]> {
    // 1. Get this student's answer records
    const studentAnswers = await this.studentAnswerModel
      .find({ studentId: new Types.ObjectId(studentId) })
      .sort({ createdAt: -1 })
      .lean()
      .exec();

    // 2. Build a map of examId -> answer for O(1) lookup
    const answerMap = new Map<string, any>();
    const examIdSet = new Set<string>();
    studentAnswers.forEach((answer) => {
      answerMap.set(answer.examId.toString(), answer);
      examIdSet.add(answer.examId.toString());
    });

    // 3. If uploadedOnly, only return exams with uploaded answers
    //    Otherwise, return all exams with hasUploaded flag
    let examsToReturn: any[] = [];

    if (uploadedOnly) {
      // Only return exams that have uploaded answers
      if (examIdSet.size === 0) {
        return [];
      }
      examsToReturn = await this.examModel
        .find({ _id: { $in: Array.from(examIdSet) } })
        .select('_id name totalScore subject grade examDate')
        .sort({ examDate: -1 })
        .lean()
        .exec();
    } else {
      // Return all exams with hasUploaded flag
      examsToReturn = await this.examModel
        .find()
        .select('_id name totalScore subject grade examDate')
        .sort({ examDate: -1 })
        .lean()
        .exec();
    }

    // 4. Build result
    return examsToReturn.map((exam) => {
      const answer = answerMap.get(exam._id.toString());
      const obj: any = {
        examId: exam._id,
        exam: exam,
        studentId: new Types.ObjectId(studentId),
        hasUploaded: !!answer,
        answers: answer?.answers || [],
        createdAt: answer?.createdAt || null,
        updatedAt: answer?.updatedAt || null,
      };

      // Calculate score if answer exists
      if (answer) {
        obj._id = answer._id;
        obj.score = answer.score || 0;
        obj.status = answer.status;

        if (!obj.score || obj.score === 0) {
          let currentTotal = 0;
          answer.answers?.forEach((a: any) => {
            if (a.gradingResults && a.gradingResults.length > 0) {
              currentTotal += Math.max(
                ...a.gradingResults.map((r: any) => r.score),
              );
            }
          });
          obj.score = currentTotal;
        }

        if (!obj.totalScore || obj.totalScore === 0) {
          obj.totalScore = exam.totalScore;
        }
      }

      return obj;
    });
  }

  async findStudentAnswersByExamAndStudent(
    examId: string,
    studentId: string,
  ): Promise<any[]> {
    const answer = await this.studentAnswerModel
      .findOne({
        examId: new Types.ObjectId(examId),
        studentId: new Types.ObjectId(studentId),
      })
      .lean()
      .exec();

    if (!answer) {
      return [];
    }

    // Fetch exam data
    const exam = await this.examModel
      .findById(examId)
      .select('_id name totalScore subject grade')
      .lean()
      .exec();

    const obj: any = { ...answer, exam: exam || null };

    // Calculate score if not stored
    if (!obj.score || obj.score === 0) {
      let currentTotal = 0;
      obj.answers?.forEach((a: any) => {
        if (a.gradingResults && a.gradingResults.length > 0) {
          currentTotal += Math.max(
            ...a.gradingResults.map((r: any) => r.score),
          );
        }
      });
      obj.score = currentTotal;
    }

    // Set total score from exam if not stored
    if (exam && (!obj.totalScore || obj.totalScore === 0)) {
      obj.totalScore = exam.totalScore;
    }

    return [obj];
  }

  async createStudentAnswer(data: any): Promise<StudentAnswerDocument> {
    const { _id, ...cleanData } = data;
    return new this.studentAnswerModel(cleanData).save();
  }

  async updateStudentAnswer(
    id: string,
    data: any,
  ): Promise<StudentAnswerDocument> {
    const { _id, ...cleanData } = data;
    return this.studentAnswerModel
      .findByIdAndUpdate(id, cleanData, { new: true })
      .exec();
  }

  async getResultsByBatch(batchId: string) {
    return Promise.resolve([]);
  }

  async getStabilityAnalysis(questionId: string, promptTemplateId: string) {
    return Promise.resolve([]);
  }

  // --- NEW FEATURES ---

  async recognizeScoreOnPaper(
    examId: string,
    studentId: string,
    questionId: string,
    imageUrl?: string,
  ): Promise<number | null> {
    // 1. Resolve image URL
    if (!imageUrl) {
      const studentAnswer = await this.studentAnswerModel.findOne({
        examId,
        studentId,
      });
      const ans = studentAnswer?.answers.find(
        (a) => a.questionId.toString() === questionId,
      );
      imageUrl = ans?.originalImageUrl;
    }
    if (!imageUrl) return null;

    // 2. Call LLM with RECOGNIZE_SCORE template
    try {
      const template =
        await this.llmConfigService.getTemplateContent('recognize_score');
      const recognitionProvider =
        await this.llmConfigService.getActiveProviderByName('doubao');
      const providerName = recognitionProvider?.provider || 'doubao';
      const model = recognitionProvider?.model || 'doubao-seed-1-8-251228';

      const rawRes = await this.llmService.generate(providerName, {
        prompt: template + '\n请务必以 JSON 格式返回。',
        images: [imageUrl],
        jsonMode: true,
        model,
      });

      const parsed = JSON.parse(rawRes.content);
      return typeof parsed.score === 'number' ? parsed.score : null;
    } catch (e) {
      console.warn('Failed to recognize score:', e);
      return null;
    }
  }

  async updateManualScore(answerId: string, questionId: string, score: number) {
    const studentAnswer = await this.studentAnswerModel.findById(answerId);
    if (!studentAnswer) throw new Error('Answer not found');

    const ansIdx = studentAnswer.answers.findIndex(
      (a) => a.questionId.toString() === questionId,
    );
    if (ansIdx === -1) throw new Error('Question answer not found');

    studentAnswer.answers[ansIdx].manualScore = score;

    // Check Mistake Logic
    const exam = await this.examModel.findById(studentAnswer.examId);
    if (exam && exam.settings?.enableMistakeBook) {
      const question = exam.questions.find(
        (q) => (q as any)._id.toString() === questionId,
      );
      if (question && score < question.maxScore) {
        if (studentAnswer.answers[ansIdx].mistakeStatus === 'NONE') {
          studentAnswer.answers[ansIdx].mistakeStatus = 'PENDING';
        }
      } else if (score === question.maxScore) {
        // If full score, remove pending mistake
        if (studentAnswer.answers[ansIdx].mistakeStatus === 'PENDING') {
          studentAnswer.answers[ansIdx].mistakeStatus = 'NONE';
        }
      }
    }

    return studentAnswer.save();
  }

  async markAsMistake(
    answerId: string,
    questionId: string,
    status: 'PENDING' | 'ADDED' | 'IGNORED',
  ) {
    const studentAnswer = await this.studentAnswerModel.findById(answerId);
    if (!studentAnswer) throw new Error('Answer not found');

    const ansIdx = studentAnswer.answers.findIndex(
      (a) => a.questionId.toString() === questionId,
    );
    if (ansIdx === -1) throw new Error('Question answer not found');

    studentAnswer.answers[ansIdx].mistakeStatus = status;
    return studentAnswer.save();
  }
}
