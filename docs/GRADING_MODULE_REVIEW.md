# Grading & Analysis Module Review Report

## 1. 概述 (Overview)

基于最新的 **"Mistake Book Advanced Optimization"** (深度错因分析) 方案，对现有的 `Grading` 和 `MistakeBook` 模块进行了代码审查。

**核心发现**: 现有代码逻辑与新的“外科手术式诊断”理念存在显著差距，主要体现在**分层定义的倒置**、**错因分类的颗粒度不足**以及**缺乏双重验证算法**。

---

## 2. 差距分析 (Gap Analysis)

### 2.1 学生分层定义冲突 (Student Profiling)
*   **现状 (`StudentSchema` & Prompts)**:
    *   当前 Prompt `INITIAL_PROFILE_GENERATION` 定义为：L1-L3 (基础薄弱), L6-L7 (顶尖)。
    *   Schema `StudentLevelInfo` 仅定义了枚举 `['L1'...'L7']`，无语义约束。
*   **目标 (New Plan)**:
    *   **L1 = 荣耀顶尖层 (140+)**。
    *   **L7 = 入门起步层 (0-59)**。
*   **风险**: 如果不修改，系统会把顶尖学生判定为“基础薄弱”，导致推荐逻辑完全错误。

### 2.2 错因体系不统一 (Error Taxonomy)
*   **现状 (`MISTAKE_REASONING_CHAIN`)**:
    *   使用了 E01-E07，但定义较为通用（如 "E01: 概念模糊"）。
    *   缺失 **E08 (非智力/蒙猜)** 这一关键分类。
*   **目标**:
    *   统一使用新的 **8大通用错因 (E01-E08)**。
    *   引入 **Trap Specificity (陷阱指向性)** 概念。

### 2.3 归因逻辑缺失 (Attribution Logic)
*   **现状 (`AnalysisEngineService`)**:
    *   `predictInitialCauses` 仅简单透传 LLM 的返回结果。
    *   缺乏“人设匹配”逻辑：即没有判断“这个层级的学生犯这个错是否合理”。
*   **目标**:
    *   实现 **双重验证算法 (Dual-Verification)**。
    *   引入 **置信度 (Confidence Score)** 计算。
    *   实现 **噪音过滤**：如 `L6 + Hard Question -> Force E08`。

---

## 3. 重构建议 (Refactor Recommendations)

### 3.1 立即修改 Prompt 配置 (`prompts.config.ts`)

**Action 1**: 重写 `INITIAL_PROFILE_GENERATION`。
*   将分层描述翻转：L1 (Top) -> L7 (Bottom)。
*   注入新的画像关键词（如“六边形战士”、“暴力计算型”）。

**Action 2**: 重写 `MISTAKE_REASONING_CHAIN`。
*   补全 E08 错因。
*   增加 `Confidence` 字段要求。
*   在 Prompt 中植入简单的“身份过滤器”逻辑（CoT），让 LLM 模拟双重验证。

### 3.2 升级分析服务 (`AnalysisEngineService`)

**Action 3**: 改造 `predictInitialCauses` 方法。
*   **入参扩展**: 增加 `studentLevel` (L1-L7) 和 `questionDifficulty` (Easy/Mid/Hard)。
*   **后处理逻辑**:
    ```typescript
    // 伪代码
    if (studentLevel >= 'L6' && difficulty === 'HARD') {
        return { code: 'E08', confidence: 0.1, reason: '跨级挑战，推测为蒙猜' };
    }
    ```

### 3.3 数据结构微调 (`StudentSchema`)

**Action 4**: 确保 `StudentLevelInfo` 存储正确的 Level Code。
*   建议在代码中增加常量映射 `LEVEL_DEFINITIONS` 以便维护。

---

## 4. 实施优先级

1.  **P0**: 修改 `prompts.config.ts` 中的分层定义和错因列表。（解决根本的语义冲突）
2.  **P1**: 在 `AnalysisEngineService` 中引入 `StudentLevel` 上下文。（实现个性化诊断）
3.  **P2**: 完善 `StudentAnalysisService` 的画像生成逻辑，确保生成准确的 L1-L7 标签。

---
**Reviewer**: Gemini Agent
**Date**: 2026-01-21
