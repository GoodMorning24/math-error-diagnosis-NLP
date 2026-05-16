# 后端 API 接口梳理 (Backend API Overview)

本文档基于现有代码库梳理了各个模块的 API 接口，旨在辅助前端进行功能验证和开发。

---

## 1. 考试管理 (Exam Module)

负责试卷的上传、识别、解析以及题目和解题记录的管理。

### 1.1 试卷管理 (`ExamController`)
*   **上传试卷**: `POST /exams/upload` (multipart/form-data: `file`, `examId`)
*   **切片识别**: `POST /exams/recognize-slices` (multipart/form-data: `files`, `examId`, `tool`)
*   **重新识别**: `POST /exams/re-recognize` (body: `imageUrl`)
*   **AI 流式对话**: `POST /exams/agent-stream` (body: `prompt`, `imageUrl`) - *Server-Sent Events*
*   **创建试卷**: `POST /exams` (body: `examData`)
*   **更新试卷**: `PUT /exams/:id` (body: `examData`)
*   **获取列表**: `GET /exams`
*   **获取详情**: `GET /exams/:id`
*   **获取统计**: `GET /exams/:id/stats`
*   **获取知识图谱**: `GET /exams/:id/knowledge-map`
*   **删除试卷**: `DELETE /exams/:id`

### 1.2 题目解答 (`ExamController`)
*   **单题解答**: `POST /exams/solve-question` (body: `examId`, `questionNumber`, `questionContent`, `providers`, `includeImage`, `refresh`)
*   **流式解答**: `POST /exams/solve-question-stream` (body: ...) - *Server-Sent Events*
*   **批量解答**: `POST /exams/batch-answer` (body: `questions`)
*   **获取解题历史**: `GET /exams/:id/questions/:number/history`
*   **删除解题记录**: `DELETE /exams/:id/questions/:number/solutions`
*   **创建人工记录**: `POST /exams/solutions`
*   **更新解题记录**: `PUT /exams/solutions/:solutionId`
*   **删除单条记录**: `DELETE /exams/solutions/:solutionId`
*   **清空全卷记录**: `DELETE /exams/:id/solutions`

### 1.3 题库管理 (`BankQuestionController`)
*   **创建题目**: `POST /bank-questions`
*   **Word流式解析**: `POST /bank-questions/parse-word-stream` (multipart/form-data: `file`) - *Server-Sent Events*
*   **Word异步解析**: `POST /bank-questions/parse-word` (multipart/form-data: `file`) -> 返回 `taskId`
*   **查询任务状态**: `GET /bank-questions/task/:id`
*   **批量导入**: `POST /bank-questions/batch-import`
*   **获取列表**: `GET /bank-questions` (query: `kpId`, `difficulty`, `categoryTag`, `keyword`)
*   **获取详情**: `GET /bank-questions/:id`
*   **更新题目**: `PUT /bank-questions/:id`
*   **删除题目**: `DELETE /bank-questions/:id`
*   **清理孤立题目**: `DELETE /bank-questions/cleanup/unlinked`

### 1.4 知识点 (`KnowledgePointController`)
*   **创建**: `POST /knowledge-points`
*   **列表**: `GET /knowledge-points`
*   **树形结构**: `GET /knowledge-points/tree`
*   **更新**: `PUT /knowledge-points/:id`
*   **删除**: `DELETE /knowledge-points/:id`
*   **AI 自动打标**: `POST /knowledge-points/tag-ai` (body: `examId`, `questionNumber`)

---

## 2. 智能阅卷 (Grading Module)

负责学生答题卡的识别、评分、人工修正及报告生成。

### 2.1 学生答卷 (`StudentAnswersController`)
*   **获取答卷**: `GET /student-answers` (query: `examId`)
*   **创建记录**: `POST /student-answers`
*   **切片识别**: `POST /student-answers/recognize-slices` (multipart/form-data: `files`, `metadata`)
*   **预处理切片**: `POST /student-answers/prepare-slices`
*   **单题识别**: `POST /student-answers/recognize-question`
*   **重新识别**: `POST /student-answers/re-recognize`
*   **删除单题作答**: `DELETE /student-answers/:examId/:studentId/:questionId`
*   **删除整卷作答**: `DELETE /student-answers/:examId/:studentId`
*   **更新记录**: `PUT /student-answers/:id`
*   **更新人工分**: `PUT /student-answers/:id/questions/:qid/score` (body: `score`) **[NEW]**
*   **标记错题状态**: `PUT /student-answers/:id/questions/:qid/mistake-status` (body: `status`) **[NEW]**
*   **识别卷面分**: `POST /student-answers/:id/questions/:qid/recognize-paper-score` **[NEW]**

### 2.2 阅卷任务 (`GradingController`)
*   **启动单题阅卷**: `POST /grading/start`
*   **启动批量阅卷**: `POST /grading/batch-start`
*   **获取批次状态**: `GET /grading/batch-status/:id`
*   **获取活跃任务**: `GET /grading/active-batches`
*   **清空队列**: `POST /grading/clear-queue`
*   **清空结果**: `POST /grading/clear-results`
*   **重新打分**: `POST /grading/re-grade`

### 2.3 学生管理 (`StudentsController`)
*   **学生列表**: `GET /students`
*   **创建学生**: `POST /students`
*   **更新学生**: `PUT /students/:id`
*   **删除学生**: `DELETE /students/:id`
*   **生成报告**: `POST /students/:id/reports`
*   **获取报告**: `GET /students/:id/reports`
*   **生成画像**: `POST /students/:id/analyze-profile` **[NEW]**

---

## 3. 错题本与策略 (Mistake Book Module)

负责错题的收集、分析、复习策略及打印。

### 3.1 错题录入 (`MistakeBookController`)
*   **拍照录入**: `POST /mistake-book/ingest/camera`
*   **系统录入**: `POST /mistake-book/ingest/system`
*   **添加反思**: `POST /mistake-book/reflection`
*   **手动创建**: `POST /mistake-book/mistakes` (Legacy)

### 3.2 查询与复习
*   **获取错题**: `GET /mistake-book/mistakes/:studentId`
*   **生成复习计划**: `POST /mistake-book/plan/generate`
*   **提交复习结果**: `PUT /mistake-book/review/submit`

### 3.3 学习策略
*   **评估目标可行性**: `POST /mistake-book/student/strategy/assess`
*   **生成取舍策略**: `POST /mistake-book/student/strategy/tradeoff`
*   **获取宏观计划**: `Get /mistake-book/student/plan/macro/:studentId`

### 3.4 习惯干预
*   **分配干预**: `POST /mistake-book/student/habit/assign`
*   **干预打卡**: `POST /mistake-book/student/habit/checkin`
*   **评估习惯**: `GET /mistake-book/student/habit/evaluate/:studentId`

### 3.5 打印服务
*   **下载错题本**: `POST /mistake-book/print/workbook` (PDF)
*   **下载答案**: `POST /mistake-book/print/solution` (PDF)
*   **下载计划**: `POST /mistake-book/print/plan` (PDF)

---

## 4. 其他模块

### 4.1 题型管理 (`QuestionPatternController`)
*   CRUD 接口: `GET`, `POST`, `PATCH`, `DELETE` 针对 `/question-pattern`
*   **批量删除**: `POST /question-pattern/batch-delete`

### 4.2 统计分析 (`StatisticsController`)
*   **总览**: `GET /statistics/summary`

### 4.3 外部服务集成
*   **阿里云 OCR**: `/aliyun-ocr/cut-questions` (普通/文件上传)
*   **EduTutor**: `/edututor/cut-questions`, `/edututor/answer-sse`

---
**生成时间**: 2026-01-21
