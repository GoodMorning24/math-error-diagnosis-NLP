# NLP Course Final Project Report Design

## 概述
- **报告类型**：CUHK(SZ) NLP 课程期末项目报告
- **模板**：ICLR LaTeX 格式（`模板.txt`）
- **核心定位**：完整系统全貌，应用型标题风格
- **写作策略**：方法论为主，用框架逻辑推演和案例研究替代量化实验评估
- **团队**：个人项目

## 报告标题（待定）
偏应用型，建议方向：`Intelligent Error Diagnosis System for High School Mathematics Based on LLM and Multi-Agent Orchestration`

最终标题可由用户自行调整。

## 章节结构

```
1. Abstract
2. Introduction
3. Related Work
4. Methodology (核心扩展章)
   4.1 The 4×4 Error Diagnosis Framework
   4.2 Three-Route Diagnostic Architecture
   4.3 Confidence Scoring & Output
5. System Architecture
   5.1 Overall Pipeline
   5.2 LangGraph-based Orchestration
6. Experimental Design & Case Analysis
   6.1 Experimental Setup
   6.2 Case Study
7. Conclusion
8. Division of Tasks
9. Acknowledgment
```

**与模板的调整**：将 `Task` → `Methodology`（聚焦框架设计），将 `Result Analysis` → `Case Analysis`（用逻辑验证替代量化评估），保留 `Experiment Setting` 但改为实验设计。

---

## 各章节设计

### 1. Abstract
简洁总结（150-200 字），覆盖：
- 研究问题：高中数学错题自动诊断
- 方法：基于 LLM + LangGraph 的 4×4 错因诊断框架
- 系统：OCR → 诊断 → 报告的全链路系统
- 核心价值：将传统"对错判断"升级为"错因溯源"

### 2. Introduction（三段式）
- **段1 - 研究问题**：高中数学错题诊断的现状痛点——传统错题本只记录"对错"，不分析"为什么错"。教师人工诊断效率低、覆盖面窄。NLP/LLM 技术为自动化诊断提供了新可能。
- **段2 - 为什么重要**：高考刚需场景（1100 万考生）。精准定位错因直接影响后续补救学习效果。NLP 技术在教育领域的高价值落地。
- **段3 - 做了什么**：设计并实现基于 LLM + LangGraph 的智能错因诊断系统。提出 4×4 错因分类框架，实现 3 条自适应路由路径，支持 OCR 输入到诊断报告的完整 pipeline。

### 3. Related Work（3 个方向）

| 方向 | 内容要点 |
|------|---------|
| **LLM in Education** | LLM 在教育领域的应用：自动批改、题目生成、个性化辅导；现有工作局限——多关注"对错判断"，缺少"错因溯源" |
| **Error Diagnosis in Learning** | 传统错题分析方法不足：基于规则的简单分类、依赖人工标注、缺少结构化诊断框架；Bayesian Knowledge Tracing 等认知诊断模型 |
| **Multi-Agent / LangGraph** | 多智能体编排在复杂推理任务中的应用；LangGraph 状态图模式在分步推理场景中的优势 |

### 4. Methodology（核心章节，3 小节）

#### 4.1 The 4×4 Error Diagnosis Framework
- **核心思想**：解题过程分解为 4 个阶段（Input → Retrieval → Transformation → Output），每阶段关联 4 类错因（Knowledge / Logic / Strategy / Operation），形成 4×4 诊断网格
- **Phase 1 有效诊断单元**：9 个有效格子（A×O, B×K, B×L, B×S→S-Select, B×O, C×O, C×L, C×S→S-Select, D×O），重点解释 S-Select = B×S ⊕ C×S 的合并逻辑
- **诊断倒退顺序**：D→C→B→A 的逆向诊断逻辑——从最终错误输出往前追溯，优先定位最近环节的错因
- **学生分层 L1-L7**：从 L1(135-150) 到 L7(0-59)，默认 L4。解释分层在诊断中的两个作用：(a) 阈值调整——高分层触发 D×O/A×O 直通条件；(b) 置信度修正——W_level 项调整

#### 4.2 Three-Route Diagnostic Architecture
- **Rule 1 (Direct D×O/A×O)**：L1/L2 高分层 + 前 5 题 + 难度 ≤ 3 → 纯规则判断，零 LLM 调用。相邻选项 → D×O(0.85)，非相邻且同知识点全对 → B×O，否则 → A×O
- **Rule 2 (Strong Signal B×K)**：同一知识点连续错 ≥ 3 次 → B×K，置信度 0.75+
- **Rule 3 (Standard Backward)**：逆向路径 LLM 推演 → C 环节诊断(C×O→C×L→S-Select) → B 环节(B×K→B×L) → 兜底"未确定"
- **LLM 调用预算**：最坏 3 次/题，全部 15s 内完成

#### 4.3 Confidence Scoring & Output
- 置信度公式：C = C_base + ΣW_e[:4] - ΣW_c[:3] + W_level，夹在 [0, 0.99]
- 3 级裁决：确诊(≥0.80)、疑似(0.50-0.79，触发人工复核)、存疑(<0.50)
- 输出结构：错因标签 + 置信度 + 裁决级别 + 矫正建议

### 5. System Architecture

#### 5.1 Overall Pipeline
- 三段式服务架构：NestJS (API 网关/考试管理，:3001) + Python/FastAPI (LLM 诊断引擎，:8000) + Vue 3 (前端，:5173)
- 数据流：OCR 识别 → NestJS 评分 → 触发 Python 诊断 → 结果回写 MongoDB → 前端展示
- 基础设施：MongoDB (数据存储) + Redis (任务队列) + SQLite (LangGraph 状态持久化)

#### 5.2 LangGraph-based Orchestration
- **主图 (Main State)**：load_context → pre_filter → diagnose_all_questions → save_results
- **单题子图 (Per-Question State)**：precheck_empty → route → {direct / strong_BK / reverse_path → C → B} → calc_confidence → build_result
- **状态管理**：SQLite checkpointer 实现断点续诊
- **关键设计决策**：历史数据一次性加载，节点不查 DB；State 分离（主图/子图）

### 6. Experimental Design & Case Analysis

#### 6.1 Experimental Setup
因系统刚完成开发，本章为实验设计：
- **数据集构建方案**：试卷来源（高考真题/模拟卷）、题目类型分布（单选题为主，Phase 1）
- **评估指标定义**：错因诊断准确率、框架覆盖率（非"未确定"占比）、置信度校准误差
- **基线对比**：与纯 LLM 直接诊断（不经过框架/路由）的对比方案

#### 6.2 Case Study
3 个典型场景的逻辑推演：
- **案例 1 - D×O 直通**：高分层简单题，选项相邻选错 → D×O(0.85)，零 LLM
- **案例 2 - C×O 标准诊断**：计算步骤出错 → LLM 逆向推理定位 → C×O(0.80+evidence)
- **案例 3 - B×K 强信号**：同一知识点连续 3 题错 → B×K(0.75+)

每个案例展示完整链路：题目 → 学生答案 → 诊断路径 → 错因判定 → 置信度 → 矫正建议。

### 7. Conclusion
- **核心贡献**：(1) 结构化的 4×4 错因诊断框架；(2) 自适应 3 路由诊断架构，平衡精度与效率；(3) 多维度置信度量化体系
- **当前局限**：仅覆盖单选题（Phase 1）、依赖 LLM 推理质量、缺乏大规模真实验证
- **未来方向**：扩展到填空/解答题、引入知识图谱辅助提升 B×K 精度、AB 实验验证学习效果

### 8. Division of Tasks
个人项目，注明所有工作由个人完成。

### 9. Acknowledgment
按模板格式，引用课程链接 https://nlp-course-cuhksz.github.io/

## 技术实现说明

### 模板文件
- 路径：`D:\A-GZS\AI-NLP\4.30\zhaokao-exam-main\zhaokao-exam-main\模板.txt`
- 基于 ICLR LaTeX 模板，支持 CJK（CJKutf8 + gbsn）
- 使用 `lipsum` 占位文本，写作时替换为实际内容
- 使用 `iclr_conference` bib style

### 写作注意事项
1. 模板中 `\usepackage{minted}` 需要 Pygments（需安装）；如未安装可改用 `listings`
2. CJK 编码使用 `\begin{CJK}{UTF8}{gbsn}`，确保 LaTeX 环境支持
3. 标题和作者信息需要填入实际值
4. `\lipsum` 占位符全部替换为实际内容
5. 参考文献使用 `iclr_conference.bib`
