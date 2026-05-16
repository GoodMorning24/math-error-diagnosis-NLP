# 错题本系统重构与优化方案 (Mistake Book Refactor & Optimization Plan)

## 1. 现状评估 (Current Status Assessment)

### 1.1 现有能力
*   **数据模型**: `StudentMistake` 设计较为完善，包含来源、错因分析 (ErrorCategory/CauseType)、反思日志 (ReflectionLog) 和掌握状态 (MasteryLevel)。
*   **智能分析**: 已集成 `AnalysisEngineService`，支持基于 ROI (投资回报率) 的学习路径规划。
*   **来源支持**: 支持拍照录入 (`CAMERA_UPLOAD`) 和系统考试录入 (`SYSTEM_EXAM`)。

### 1.2 存在的问题
1.  **录入链路断层**: 目前智能判题 (Grading) 仅在 `StudentAnswer` 上标记了 `mistakeStatus`，尚未自动同步创建 `StudentMistake` 实体。
2.  **复习闭环缺失**: `generateDailyPlan` 仍为占位符，缺乏基于艾宾浩斯或类似算法的自动推题逻辑。
3.  **标签系统僵化**: 仅支持预定义的 `ErrorCategory`，缺乏用户自定义标签（如“期中考”、“粗心”、“压轴题”）的能力。
4.  **组卷打印弱**: 缺乏将错题“加入试题篮”并生成打印版 PDF 的完整流程。

---

## 2. 架构重构方案 (Architecture Refactor)

### 2.1 核心流程升级：事件驱动的自动入库

目前判题与错题本是解耦的，通过状态同步。

**新流程**:
1.  **触发动作**: 用户在判题界面点击“加入错题本”，或人工打分低于满分触发自动加入。
2.  **状态变更**: `StudentAnswersController` 更新 `StudentAnswer.answers[i].mistakeStatus = 'ADDED'`.
3.  **异步入库**:
    *   **方案**: 引入 `MistakeSyncService` 或使用 EventBus。
    *   **逻辑**: 监听状态变更 -> 读取 `StudentAnswer` 及题目详情 -> 调用 `MistakeBookService.ingestFromSystem` -> 创建 `StudentMistake` -> 回写 `mistakeBookId` 到 `StudentAnswer`。

### 2.2 复习引擎：基于间隔重复 (Spaced Repetition)

实现真正的 `DailyReviewService`。

*   **算法**: SuperMemo-2 (SM-2) 或简化版艾宾浩斯。
*   **逻辑**:
    *   用户对错题反馈：`Fuzzy` (模糊/一般), `Know` (会了), `Forgot` (忘了)。
    *   系统计算下次复习时间 (`nextReviewDate`)。
    *   每日 0 点定时任务生成 `DailyReviewTask`。

---

## 3. 功能增强 (Feature Enhancements)

### 3.1 标签系统 (Tagging System)
扩展 `StudentMistake` Schema，增加 `tags` 字段。
*   **来源标签**: 自动打标，如 "2023期末考", "数学卷一"。
*   **用户标签**: 手动打标，如 "需问老师", "经典模型"。

### 3.2 变式推荐 (Variant Recommendation)
利用 `AnalysisEngine` 的知识点关联。
*   当用户复习某道错题时，自动推荐 1-3 道同知识点的**变式题** (Variant Question)。
*   需要 `BankQuestionService` 支持“按知识点随机抽取”接口。

### 3.3 错题打印 (Mistake Printing)
完善 `PrintService`。
*   **错题篮 (Basket)**: 类似购物车，用户浏览错题时“加入打印列表”。
*   **排版生成**:
    *   模式 A: 原题 + 空白 (重做用)。
    *   模式 B: 原题 + 解析 (背诵用)。
*   **输出**: 生成 PDF 下载链接。

---

## 4. 接口重构与新增 (API Roadmap)

前端错题本模块开发需要以下新接口：

### A. 错题管理
*   `GET /mistakes`: 列表查询，支持 `keyword`, `tags`, `status`, `dateRange` 过滤。
*   `GET /mistakes/:id`: 详情。
*   `POST /mistakes/:id/tags`: 添加/删除标签。
*   `POST /mistakes/:id/mastery`: 更新掌握度 (0-5) 或状态 (MASTERED)。

### B. 复习与推题
*   `GET /mistakes/daily-review`: 获取今日复习任务（包含需复习的错题列表）。
*   `POST /mistakes/:id/review-result`: 提交复习结果 (`score`: 1-5)，触发下次复习时间更新。

### C. 打印服务
*   `POST /mistakes/print-basket`: 添加/移除错题到打印篮。
*   `POST /mistakes/generate-pdf`: 提交打印篮 ID 列表，生成 PDF。

### D. 统计看板
*   `GET /mistakes/stats/weakness-graph`: 获取知识点错误频率热力图。
*   `GET /mistakes/stats/trend`: 错题数量与掌握率趋势。

---

## 5. 实施步骤

1.  **Step 1 (Sync)**: 实现 `StudentAnswersController` 与 `MistakeBookService` 的联动，确保判题结果能生成错题记录。
2.  **Step 2 (Review)**: 实现基础的复习算法和 `review-result` 接口。
3.  **Step 3 (Print)**: 开发 PDF 生成服务。
4.  **Step 4 (UI)**: 前端对接错题列表、详情及打印功能。

---
**文档版本**: v1.0
**日期**: 2026-01-21
