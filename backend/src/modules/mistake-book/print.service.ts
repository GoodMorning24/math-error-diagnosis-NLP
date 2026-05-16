import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as puppeteer from 'puppeteer';
import { StudentMistake } from './schemas/student-mistake.schema';
import { BankQuestion } from '../exam/schemas/bank-question.schema';
import { StrategyEngineService } from './strategy-engine.service';

@Injectable()
export class PrintService {
  constructor(
    @InjectModel(StudentMistake.name)
    private mistakeModel: Model<StudentMistake>,
    @InjectModel(BankQuestion.name) private questionModel: Model<BankQuestion>,
    private readonly strategyEngine: StrategyEngineService,
  ) {}

  private async getBrowser() {
    return puppeteer.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });
  }

  private async generatePdfFromHtml(html: string): Promise<Buffer> {
    const browser = await this.getBrowser();
    try {
      const page = await browser.newPage();
      await page.setContent(html, { waitUntil: 'networkidle0' });
      const pdf = await page.pdf({
        format: 'A4',
        printBackground: true,
        margin: { top: '20mm', bottom: '20mm', left: '15mm', right: '15mm' },
      });
      return Buffer.from(pdf);
    } finally {
      await browser.close();
    }
  }

  async generateWorkbookPDF(
    studentId: string,
    mistakeIds?: string[],
  ): Promise<Buffer> {
    const query = { studentId } as any;
    if (mistakeIds && mistakeIds.length > 0) {
      query._id = { $in: mistakeIds };
    }

    // Fetch mistakes and populate question data
    const mistakes = await this.mistakeModel
      .find(query)
      .populate('questionId')
      .exec();

    let html = `
      <html>
      <head>
        <style>
          body { font-family: sans-serif; }
          .header { text-align: center; margin-bottom: 30px; border-bottom: 2px solid #333; padding-bottom: 10px; }
          .question-box { margin-bottom: 40px; page-break-inside: avoid; }
          .q-index { font-weight: bold; font-size: 1.1em; margin-bottom: 10px; }
          .q-content { margin-bottom: 15px; font-size: 1em; line-height: 1.5; }
          .workspace { height: 200px; border: 1px dashed #ccc; border-radius: 5px; background: #f9f9f9; }
          .meta { font-size: 0.8em; color: #666; margin-top: 5px; }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>错题攻坚本 (Workbook)</h1>
          <p>生成日期: ${new Date().toLocaleDateString()}</p>
        </div>
    `;

    mistakes.forEach((m, index) => {
      // Use Question content if linked, else fallback to OCR text or Image
      const question = m.questionId as unknown as BankQuestion;
      const content =
        question?.content || m.sourceReference?.ocrText || '[图片题目]';
      const hasImage = m.sourceReference?.imageUrl;

      html += `
        <div class="question-box">
          <div class="q-index">题目 ${index + 1}</div>
          <div class="q-content">
            ${content}
            ${hasImage ? `<br/><img src="${hasImage}" style="max-width: 100%; margin-top:10px;">` : ''}
          </div>
          <div class="meta">
            来源: ${m.sourceType} | 错误次数: ${m.errorCount} | 难度: ${'★'.repeat(m.analysis?.difficultyLevel || 3)}
          </div>
          <div class="workspace"></div>
        </div>
      `;
    });

    html += `</body></html>`;

    return this.generatePdfFromHtml(html);
  }

  async generateSolutionKeyPDF(
    studentId: string,
    mistakeIds?: string[],
  ): Promise<Buffer> {
    const query = { studentId } as any;
    if (mistakeIds && mistakeIds.length > 0) {
      query._id = { $in: mistakeIds };
    }

    const mistakes = await this.mistakeModel
      .find(query)
      .populate('questionId')
      .exec();

    let html = `
      <html>
      <head>
        <style>
          body { font-family: sans-serif; }
          .header { text-align: center; margin-bottom: 30px; border-bottom: 2px solid #333; padding-bottom: 10px; }
          .question-box { margin-bottom: 30px; border-bottom: 1px solid #eee; padding-bottom: 20px; }
          .label { font-weight: bold; color: #333; display: inline-block; width: 60px; }
          .analysis-block { background: #f0f4f8; padding: 10px; border-radius: 5px; margin-top: 10px; }
          .highlight { color: #d9534f; font-weight: bold; }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>错题解析卷 (Solution Key)</h1>
          <p>生成日期: ${new Date().toLocaleDateString()}</p>
        </div>
    `;

    mistakes.forEach((m, index) => {
      const question = m.questionId as unknown as BankQuestion;
      const content =
        question?.content || m.sourceReference?.ocrText || '[图片题目]';
      const answer = question?.answer || '暂无参考答案';
      const analysis =
        question?.analysis ||
        m.analysis?.initialCauses.join(', ') ||
        '暂无解析';

      html += `
        <div class="question-box">
          <h3>题目 ${index + 1}</h3>
          <div>${content}</div>
          
          <div style="margin-top: 15px;">
            <span class="label">【答案】</span> ${answer}
          </div>

          <div class="analysis-block">
            <p><span class="label">【解析】</span> ${analysis}</p>
            <p><span class="label">【诊断】</span> 
              错因类型: <span class="highlight">${m.analysis?.errorCategory || '未知'}</span> | 
              归因结论: <span class="highlight">${m.analysis?.verifiedCause || '分析中'}</span>
            </p>
          </div>
        </div>
      `;
    });

    html += `</body></html>`;
    return this.generatePdfFromHtml(html);
  }

  async generatePlanPDF(studentId: string): Promise<Buffer> {
    const plan = await this.strategyEngine.generateMacroPlan(studentId);

    if (!plan) {
      return this.generatePdfFromHtml('<h1>尚未生成学习计划</h1>');
    }

    let html = `
      <html>
      <head>
        <style>
          body { font-family: sans-serif; }
          .header { text-align: center; margin-bottom: 30px; }
          .card { border: 1px solid #ddd; padding: 15px; border-radius: 8px; margin-bottom: 20px; box-shadow: 0 2px 4px rgba(0,0,0,0.05); }
          .week-title { font-size: 1.2em; font-weight: bold; color: #2c3e50; border-bottom: 2px solid #3498db; padding-bottom: 5px; margin-bottom: 10px; }
          .task-list { padding-left: 20px; }
          .task-item { margin-bottom: 5px; }
          .score-target { font-size: 2em; color: #e74c3c; font-weight: bold; text-align: center; }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>个性化备考战略计划书</h1>
          <div class="score-target">目标分数: ${plan.target?.score || 'N/A'}</div>
          <p>大考日期: ${plan.target?.deadline ? new Date(plan.target.deadline).toLocaleDateString() : 'N/A'}</p>
        </div>
    `;

    if (plan.timeline) {
      plan.timeline.forEach((week) => {
        html += `
          <div class="card">
            <div class="week-title">第 ${week.weekNumber} 周重点攻克</div>
            <ul class="task-list">
              ${week.focusPoints
                .map(
                  (p) => `
                <li class="task-item">
                  <b>${p.patternName || '知识点'}</b> 
                  (预计提分: +${p.estimatedScoreGain?.toFixed(1) || 0})
                  <br/>
                  <span style="color: #7f8c8d; font-size: 0.9em;">ROI: ${p.priority?.toFixed(2)} | 策略: ${p.strategy}</span>
                </li>
              `,
                )
                .join('')}
            </ul>
          </div>
        `;
      });
    }

    html += `</body></html>`;
    return this.generatePdfFromHtml(html);
  }
}
