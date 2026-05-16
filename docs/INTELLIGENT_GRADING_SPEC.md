# 智能判题系统开发指南 (Intelligent Grading System Development Guide)

## 1. 系统概述 (Overview)

智能判题系统旨在实现从“答题卡图像”到“结构化分数数据”的全自动/半自动处理流程。系统支持 AI 手写识别 (OCR)、AI 智能评分、人工辅助修正（学校分数录入）以及错题本的自动联动。

### 核心价值流程
1.  **识别 (Recognition)**: 图像 -> 结构化作答内容 (OCR)。
2.  **评分 (Grading)**: 作答内容 + 标准答案 -> AI 评分建议。
3.  **核对 (Verification)**: AI 评分 vs 老师手写分 (School Score) -> 确认最终得分。
4.  **归因 (Diagnosis)**: 错题 -> AI 分析错因 -> 自动归入错题本。

---

## 2. 核心业务流程 (Core Workflows)

### 2.1 答题卡切片上传与识别
前端通过切割算法将答题卡图片切分为单题或题组图片，上传至后端进行识别。

*   **场景**: 批量上传全班答题卡，或单张上传。
*   **接口**: `POST /student-answers/recognize-slices`
*   **逻辑**: 后端调用视觉大模型 (Vision LLM) 提取手写内容 (A/B/C, 公式, 步骤)。

### 2.2 判题与打分 (AI & Manual)
系统提供双重分数体系：
1.  **AI 评分**: 基于 LLM 对识别内容的评估。
2.  **人工/卷面分 (Manual Score)**: 老师在纸质卷面上的打分 (通常是红笔书写)。

*   **自动提取卷面分**: 使用 `POST .../recognize-paper-score` 识别图片上的红色分数。
*   **人工修正**: 老师可以手动输入或修改 AI 识别的分数。
*   **错题联动**: 当录入的分数低于满分时，且考试开启了“错题本功能”，系统会自动将该题标记为 `PENDING` (待入库错题)。

### 2.3 错题归档与分析
*   **状态流转**: `NONE` (无错) -> `PENDING` (疑似错题/低分) -> `ADDED` (已入库) / `IGNORED` (忽略)。
*   **深度分析**: 对已确认的错题，调用 `StudentAnalysisService` 生成错因链 (Reasoning Chain) 和能力画像。

---

## 3. 接口规范 (API Specification)

### A. 答题卡管理 (Answer Management)

#### 1. 上传并识别切片 (Upload & Recognize)
上传切片图片，后端自动创建或更新学生的答题记录。

- **URL**: `POST /student-answers/recognize-slices`
- **Content-Type**: `multipart/form-data`
- **Body**:
  - `files`: File[] (图片文件)
  - `examId`: string
  - `studentId`: string
  - `metadata`: JSON string (描述切片对应的题号)
    ```json
    [
      { "fileIndex": 0, "questionNumbers": "1-5", "type": "choice_group" },
      { "fileIndex": 1, "questionNumbers": "17", "type": "essay" }
    ]
    ```
- **Response**: Updated `StudentAnswer` object.

#### 2. 重新识别单题 (Re-recognize Single Question)
当首次识别效果不佳时，强制 AI 重新识别某道题。

- **URL**: `POST /student-answers/re-recognize`
- **Body**:
  - `examId`, `studentId`, `questionId`
  - `type`: 题目类型 (choice/essay/fill)
  - `imageUrl`: (可选) 指定图片 URL，不传则使用原图
- **Response**: Updated `StudentAnswer`.

---

### B. 评分与核对 (Grading & Verification)

#### 3. 启动 AI 判题任务 (Start AI Grading)
让 AI 对识别出的文本内容进行评分（对比标准答案）。

- **URL**: `POST /grading/batch-start`
- **Body**:
  - `examId`: string
  - `studentAnswerIds`: string[] (学生列表)
  - `providers`: `[{ "name": "deepseek", "model": "deepseek-chat" }]`
- **Response**: `GradingBatch` object (Task ID).

#### 4. 识别卷面手写分 (Recognize Paper Score) **[NEW]**
让 AI 尝试读取老师在卷面上打的红色分数。

- **URL**: `POST /student-answers/:id/questions/:qid/recognize-paper-score`
- **Params**: `id` (Answer ID), `qid` (Question ID)
- **Body**: `examId`, `studentId`
- **Response**: `{ "score": 5.0 }` or `null`

#### 5. 更新人工得分/卷面分 (Update Manual Score) **[NEW]**
录入或修正分值，**此操作会触发错题状态判定**。

- **URL**: `PUT /student-answers/:id/questions/:qid/score`
- **Body**: `{ "score": 3.5 }`
- **Logic**: 
  - 若 `score < maxScore` 且考试开启错题本 -> `mistakeStatus = 'PENDING'`
  - 若 `score == maxScore` -> `mistakeStatus = 'NONE'`

#### 6. 手动标记错题状态 (Toggle Mistake Status) **[NEW]**
- **URL**: `PUT /student-answers/:id/questions/:qid/mistake-status`
- **Body**: `{ "status": "PENDING" | "ADDED" | "IGNORED" }`

---

### C. 分析与报告 (Analysis & Report)

#### 7. 生成学生画像 (Analyze Profile)
基于历史数据生成能力雷达图和层级判定。

- **URL**: `POST /students/:id/analyze-profile`
- **Response**: 
  ```json
  {
    "levelInfo": { "levelCode": "L4", "levelName": "进阶层" },
    "profile": { "knowledgeWeaknesses": [...] }
  }
  ```

#### 8. 获取/生成单次考试报告
- **URL**: `POST /students/:id/reports`
- **Body**: `{ "examId": "..." }`

---

## 4. 数据结构参考 (Data Structures)

### 4.1 学生答题记录 (`StudentAnswer`)

前端渲染判题界面时，主要依赖 `answers` 数组。

```typescript
interface StudentAnswer {
  _id: string;
  examId: string;
  studentId: string;
  studentName: string;
  score: number;       // AI 或 统计的总分
  totalScore: number;  // 卷面满分
  
  answers: AnswerItem[]; // 核心数组
}

interface AnswerItem {
  questionId: string;
  content: string;            // AI 识别的学生作答文本 (OCR结果)
  originalImageUrl: string;   // 切片图片 URL
  
  // --- 评分相关 ---
  gradingResults: {           // AI 评分结果列表 (支持多模型对比)
    llmProvider: string;
    score: number;
    feedback: string;         // AI 点评
  }[];
  
  manualScore?: number;       // [NEW] 老师/卷面分数 (人工核准)
  
  // --- 错题联动 ---
  mistakeStatus: 'NONE' | 'PENDING' | 'ADDED' | 'IGNORED'; // [NEW] 错题状态
  mistakeBookId?: string;     // 关联的错题本记录 ID
}
```

### 4.2 考试配置 (`Exam`)

需关注 `settings` 字段，决定前端是否显示“一键加入错题”按钮。

```typescript
interface Exam {
  _id: string;
  name: string;
  // ...
  settings: {
    enableMistakeBook: boolean; // 是否开启错题本联动
  }
}
```

## 5. 前端开发建议 (UI/UX Hints)

1.  **判题主界面**:
    *   左侧：展示 `originalImageUrl` (原始切片)。
    *   中间：展示 `content` (识别文本)，支持编辑修正 OCR 错误。
    *   右侧：
        *   **得分控制区**: 显示 AI 评分建议，提供输入框修改 `manualScore`。
        *   **卷面分识别按钮**: 点击调用 `/recognize-paper-score` 自动填入输入框。
        *   **错题状态**: 显示 `PENDING` 徽章。提供 "加入错题本" (转 ADDED) 和 "忽略" (转 IGNORED) 按钮。
2.  **快捷键**: 建议支持 `Enter` 确认分数并跳转下一题。
3.  **状态反馈**: 修改分数后，如果触发了错题标记，应给予视觉提示 (如：边框变红，出现“已标记为错题”Toast)。

---
**文档版本**: v1.1
**更新时间**: 2026-01-21
