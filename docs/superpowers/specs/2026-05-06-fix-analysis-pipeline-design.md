# Fix: Python 分析结果入库链路

**日期**: 2026-05-06
**类型**: Bug Fix
**状态**: approved

## 问题

判题完成 → Python LangGraph 错因分析 这条链路中，分析结果虽然成功返回，但没有写入 MongoDB StudentMistake 集合。前端错因展示页面（AnalysisService.getResults）已经从 StudentMistake 读数据，但没有人往里写。

## 根因

`grading.processor.ts:382-394` — `triggerAnalysis()` 用 fire-and-forget 模式调用，`.catch()` 只处理了错误情况，成功返回的 `questionResults` 被丢弃。

## 设计

### 1. 修改 grading.processor.ts

**新增依赖注入**: GradingProcessor 当前没有 `StudentMistake` model，需要加 `@InjectModel(StudentMistake.name)`。

**将 fire-and-forget 改为 `.then()` 处理成功结果**:

```
triggerAnalysis(params)
  .then(async ({ questionResults }) => {
    for (const r of questionResults) {
      // 按 question_number 匹配 exam.questions
      // Python question_number 是 1-based
      const examQuestion = exam.questions.find(q => q.number === r.question_number)
      if (!examQuestion) continue

      await StudentMistake.findOneAndUpdate(
        {
          studentId,
          'sourceReference.examId': examId,
          questionId: examQuestion._id,  // 用 exam 内嵌题目的 _id
        },
        { $set: { sourceType: SYSTEM_EXAM, analysis: buildAnalysis(r) } },
        { upsert: true }
      )
    }
    // 更新 AnalysisProgress → completed
  })
  .catch(错误处理，记录 AnalysisProgress → error)
```

### 2. Python → MistakeAnalysis 字段映射

**关键**: `AnalysisService.getResults()` 第 71 行读 `analysis.diagnosisDetail?.confidence_breakdown`，所以 `diagnosisDetail` 必须是对象，且包含 `confidence_breakdown`。

Python `build_result.py` 输出:
```
question_number, student_choice, correct_answer, routing_path,
grid_label, diagnosis_detail, diagnostic_trail, confidence,
confidence_breakdown, confidence_level, needs_confirmation,
confirmation_question, pending_arbitration
```

存储到 MistakeAnalysis:
```
gridLabel        ← grid_label
diagnosisDetail  ← { detail: diagnosis_detail, confidence_breakdown, student_choice, correct_answer }
confidence       ← confidence
confidenceLevel  ← confidence_level
routingPath      ← routing_path
diagnosticTrail  ← diagnostic_trail
needsConfirmation ← needs_confirmation
pendingArbitration ← pending_arbitration
```

`diagnosisDetail` 包装为对象的原因：`diagnosis_detail` 在 Python 中是文字描述（string），但 `AnalysisService` 需要从中取 `confidence_breakdown` 子字段，所以必须合成一个对象。

### 3. questionId 说明

`StudentMistake.questionId` schema 标注 `ref: 'BankQuestion'`，但这里存的是 `exam.questions[i]._id`（Mongoose 子文档自带的 _id）。`AnalysisService.getResults()` 正是用 `examQuestion._id === m.questionId` 来匹配，所以存 exam 内嵌题目的 _id 即可正确关联。Mongoose 的 ref 标注不强制外键约束。

### 附加：前端 StudentAnswerUpload.vue

参照 `urlStudentId`（line 659）加 `urlExamId`，从 `route.query.examId` 读取。

## 不改动

- `python-service/main.py` — question_results 已正确返回（line 89）
- `python-analysis-client.service.ts` — 已正确接收完整数据，timeout 120s（line 27-45）
- `student-mistake.schema.ts` — Python 字段已添加（line 87-108）
- `analysis.service.ts` — 已从 StudentMistake 读取新字段（line 62-75）

## 影响范围

| 文件 | 改动量 |
|------|--------|
| `grading.processor.ts` | ~50 行，加依赖注入 + fire-and-forget → then+upsert |
| `StudentAnswerUpload.vue` | ~5 行，加 urlExamId |
