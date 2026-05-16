# Python/LangGraph 错因分析引擎 — 设计规格（v2）

> 状态：待批准
> 日期：2026-05-03
> 设计来源：`D:\A-GZS\AI-NLP\4.30\流程\梳理流程.md`
> 替代：`2026-05-01-langgraph-error-analysis-design.md`（旧版，基于废弃的 E01-E08 框架）

---

## 0. 概述

本规格实现 `梳理流程.md` 定义的 **4×4 错因诊断框架**（9 个有效格子 + 诊断兜底），使用 LangGraph 构建诊断推理引擎。

### Phase 1 范围

- **题型**：高中数学单选题（CHOICE_WRONG + CHOICE_EMPTY）
- **诊断路径**：3 条路由路径（直通 / 强信号 / 标准倒退）
- **深度实现格子**：C×O、C×L、B×K
- **降级实现格子**：S-Select、B×L、B×O
- **直通格子**：D×O、A×O（硬规则，零 LLM）
- **兜底**："未确定"（confidence=0，触发人工交互）

### 技术栈

- Python 3.11 / FastAPI / LangGraph
- pymongo（MongoDB 读写）
- SQLite checkpointer（LangGraph 状态持久化）
- DeepSeek API（LLM 推理）
- 异步通信：NestJS POST → Python `/analyze`，Python 直写 MongoDB

### 不在此 scope

- 填空题、解答题
- Part 3 跨题仲裁（9 大修正法则）
- Part 4 四象限错题分层 + ROI 改错规划
- Part 5 改错题本生成（保留在 NestJS）
- 评分逻辑（保留在 NestJS）

### 核心设计原则

1. **诊断倒退**：D → C → B → A，从最末端排除
2. **分流优先**：3 条路由路径在诊断前决定走向
3. **反推核心**：反推错误选项生成路径是所有 C/B 诊断的共享基础设施
4. **置信度量化**：每个格子诊断结果都有 C_base + 证据加权 + 三级判定
5. **单题不可区分的格子标记为临时/降级**，等 Part 3 跨题仲裁修正

---

## 1. State 定义

### 1.1 主图 State：`ErrorAnalysisState`

主图 State 只保留全卷共享字段和汇总输出。单题处理字段放在 1.2 的 `PerQuestionState` 中。

```python
from typing import TypedDict, Literal, Annotated, List, Dict, Optional
from operator import add

class ErrorAnalysisState(TypedDict):
    # ── 运行标识 ──────────────
    run_id: str
    analysis_status: Literal["idle", "loading", "routing", "diagnosing",
                              "confidence", "confirming", "saving", "done", "error"]

    # ── 输入（load_context 加载）──────────
    exam_id: str
    student_id: str
    student_answer_id: str
    exam: Optional[Dict]                              # Exam 集合：题目、选项、标准答案、难度、知识点
    student: Optional[Dict]                           # Student 集合：层级(L1-L7)、画像
    student_answer: Optional[Dict]                    # StudentAnswer 集合：作答、评分结果
    question_solutions: Optional[Dict[int, Dict]]     # {question_number: {reasoning, answer, trapAnalysis}}

    # ── 历史数据（load_context 加载）──────────
    error_distribution: Optional[Dict[str, float]]    # 历史 grid_label 分布 {"C×O": 0.3, ...}
    knowledge_point_history: Optional[Dict]            # 本题知识点下答题记录 {kp: {total, wrong}}

    # ── 汇总输出 ──────────────
    question_results: Annotated[List[Dict], add]      # reducer: 累加每题结果

    # ── 人工交互 ──────────────
    pending_confirmations: List[Dict]
    confirmation_index: int

    # ── 追踪 ──────────────
    errors_log: Annotated[List[str], add]
```

### 1.2 单题子图 State：`PerQuestionState`

Send API 并行处理每道错题时，每个分支独立使用此 State。从主图 State 中提取当前题的数据，处理完成后将 `QuestionResult` 写回主图的 `question_results`。

```python
class PerQuestionState(TypedDict):
    # ── 运行标识 ──────────────
    run_id: str

    # ── 当前题输入（从主图 State 提取）──────────
    question_index: int
    question: Dict                                    # exam.questions[question_index]
    question_solution: Optional[Dict]                 # question_solutions[question_number]
    student_choice: Optional[str]                     # 学生选的选项，None=未作答
    correct_answer: str                               # 正确答案

    # ── 上下文（从主图 State 传入）──────────
    student_level: str                                # "L1"-"L7"
    question_position: int                            # 题目在试卷中的位置 (1-based)
    question_difficulty: int                          # 题目难度 (1-10)
    trap_analysis: Optional[List[Dict]]               # 该题的 trapAnalysis
    error_distribution: Optional[Dict[str, float]]    # 历史 grid_label 分布
    knowledge_point_history: Optional[Dict]           # 本题知识点历史
    reasoning_text: Optional[str]                     # solveQuestion() 的 reasoning 原文

    # ── 路由 ──────────────
    routing_path: Optional[Literal["precheck_empty", "direct_DO_AO", "strong_BK", "standard_backward"]]

    # ── 反推工具输出 ──────────────
    reverse_path_result: Optional[Dict]

    # ── 诊断结果 ──────────────
    grid_label: Optional[str]                         # "C×O", "C×L", "B×K", "S-Select", "B×O", "D×O", "A×O", "未确定", "时间不足"
    diagnosis_detail: Optional[Dict]
    diagnostic_trail: Optional[List[Dict]]

    # ── 置信度 ──────────────
    confidence: Optional[float]
    confidence_breakdown: Optional[Dict]
    needs_confirmation: Optional[bool]

    # ── 输出 ──────────────
    result: Optional[Dict]                            # 最终的 QuestionResult
```

### 1.3 反推错误路径工具 State：`ReversePathState`

```python
class ReversePathState(TypedDict):
    # 输入
    question_stem: str                   # 题干
    options: List[Dict]                  # 四个选项 [{label, content}]
    correct_answer: str                  # 正确答案标签 "C"
    reasoning_text: str                  # solveQuestion() 的 reasoning 原文
    student_choice: str                  # 学生错选 "A"

    # 输出
    paths: Optional[List[Dict]]          # 反推路径数组
```

### 1.4 诊断输出结构：`QuestionResult`

```python
class QuestionResult(TypedDict):
    question_number: int
    student_choice: str
    correct_answer: str
    routing_path: str                    # 走了哪条路由路径
    grid_label: str                      # 最终诊断格子
    diagnosis_detail: Optional[Dict]     # 格子特有输出（S-Select hints, B×O arbitration 等）
    diagnostic_trail: Optional[List[Dict]]
    confidence: float
    confidence_breakdown: Dict           # {c_base, w_e_items, w_c_items, w_level, raw, clamped}
    confidence_level: Literal["确诊", "疑似", "存疑"]
    needs_confirmation: bool
    confirmation_question: Optional[str]
    pending_arbitration: Optional[bool]  # B×O 等待跨题仲裁
```

### 1.5 设计决策记录

| 决策 | 说明 |
|------|------|
| `grid_label` 替代旧 `cause` | 使用 `"C×O"`, `"B×K"`, `"S-Select"`, `"未确定"` 等，对齐 4×4 框架 |
| `trapAnalysis` 为预加载数据 | load_context 时加载到 State，仅置信度节点消费，不是独立节点 |
| 历史数据一次性加载 | load_context 加载 `error_distribution` + `knowledge_point_history`，节点不查 DB |
| `question_results` 使用 add reducer | LangGraph Send API 并行处理多题，自动累加结果 |
| 主图/单题 State 分离 | 主图只保留共享字段 + 汇总输出，单题字段在 `PerQuestionState` 中，避免并行冲突 |
| `question_solutions` 为 Dict[int, Dict] | 按题号索引，每题分支取自己的 solution |
| `"未确定"` 和 `"时间不足"` 不入表 | 不进入 error_distribution，不污染学生画像 |

---

## 2. 节点拓扑

### 2.1 主图

```
START
  │
  ▼
load_context          ← MongoDB: Exam + Student + StudentAnswer + QuestionSolution + 历史数据
  │
  ▼
pre_filter            ← 筛选错题（score < max_score 或未作答），记录 wrong_indices
  │
  ├─ wrong_indices=[] ──▶ save_empty ──▶ END
  │
  ▼
Send API              ← 每个 wrong_index → per_question subgraph 并行执行
  │
  ▼
collect_results       ← add reducer 自动汇聚 QuestionResult[]
  │
  ▼
flag_confirmations    ← 筛选 0.50 ≤ confidence < 0.80 → pending_confirmations
  │
  ├─ has_pending ──▶ wait_for_human (interrupt) ──▶ apply_confirm ──┐
  │                                                                  │
  └─ no_pending ─────────────────────────────────────────────────────┤
                                                                     │
  ◀──────────────────────────────────────────────────────────────────┘
  │
  ▼
save_results          ← MongoDB: StudentMistake + StudentKnowledgeProfile
  │
  ▼
END
```

### 2.2 单题子图（per_question）

```
per_question entry
  │
  ▼
╔═══════════════════════════════════════╗
║  预检：CHOICE_EMPTY                   ║
║  学生未作答？→ 直接输出，结束          ║
╚═════════════════════╤═════════════════╝
                      │ 否
  ▼
╔═══════════════════════════════════════╗
║  路由节点（route_question）            ║
║  Rule 1 → direct_DO_AO               ║
║  Rule 2 → strong_BK                  ║
║  Rule 3 → standard_diagnosis         ║
╚═════════════════════╤═════════════════╝
                      │
        ┌─────────────┼─────────────┐
        │             │             │
        ▼             ▼             ▼
  direct_DO_AO   strong_BK    standard_diagnosis
  (纯规则)       (纯规则)     (反推工具+LLM)
        │             │             │
        ▼             ▼             ▼
  build_result   build_result  ┌──────────────────┐
                               │ 反推错误路径工具   │
                               │ (共享子图，1次LLM) │
                               └────────┬─────────┘
                                        │
                                        ▼
                               ┌──────────────────┐
                               │ diagnose_C_stage  │
                               │ C×O / C×L / S-Select│
                               └────────┬─────────┘
                                        │ 未命中
                                        ▼
                               ┌──────────────────┐
                               │ diagnose_B_stage  │
                               │ B×K → B×L         │
                               └────────┬─────────┘
                                        │ 未命中
                                        ▼
                               ┌──────────────────┐
                               │ diagnose_fallback │
                               │ 输出 "未确定"      │
                               └────────┬─────────┘
                                        │
                                        ▼
                                  calc_confidence
                                        │
                                        ▼
                                    build_result
```

### 2.3 关键设计决策

1. **路由节点是单节点** `route_question`：内部按 Rule 1 → Rule 2 → Rule 3 顺序判定，一次路由确定走向。
2. **直通路径和强信号路径直接到 build_result**：build_result 内部完成置信度计算（C_base + 可用证据），不需要经过标准诊断路径的完整 calc_confidence 节点。
3. **标准诊断路径是串行的**：反推工具 → C 阶段 → B 阶段 → 兜底，逐步排除。不并行是因为后一步依赖前一步的排除结果。
4. **C 阶段内部判定顺序**：C×O → C×L → S-Select。C×O 最常见，优先判定可减少 LLM 调用。
5. **B 阶段内部判定顺序**：B×K → B×L。B×K 是低分学生的最常见错因，优先。B×O 在 Phase 1 不通过标准倒退路径产出（见 #6）。
6. **B×O 在 Phase 1 仅通过 Rule 1 变体可达**：标准倒退路径中 B×K → B×L → 结束，B×O 不会出现在 B 阶段末端。B×O 的入口是 Rule 1 触发后，选项不相邻 + 同类题全对时，将默认的 A×O 改判为 B×O。B×O 在标准路径的完整归属（B×L 回溯至 B×O）等待 Part 3 跨题仲裁。
7. **Rule 1 优先级高于 Rule 2**：L1 学生 + 前5题低难度 + 同知识点≥3次全错时，Rule 1 先捕获。设计意图：高分学生简单题优先假设操作失误，知识强信号留待 Part 3 跨题仲裁捕获。不为此场景新增特殊路由。
8. **build_result 内部执行置信度计算**：直通路径和强信号路径在 `build_result` 节点内部完成置信度计算，不使用独立的 `calc_confidence` 节点。逻辑公式相同但位置不同，未来置信度公式变更需同步两处。

### 2.4 LLM 调用预算

| 路径 | LLM 调用序列 | 最大调用数 |
|------|-------------|-----------|
| 路径1（直通） | 无 | 0 |
| 路径2（强信号） | 无 | 0 |
| 路径3（标准诊断）- 最常见 | 反推工具 → C×O 确认 | 2 |
| 路径3（标准诊断）- 最坏情况 | 反推工具 → C×O 确认(否定) → C×L 确认(否定) | 3 |

- B 阶段不调用 LLM（B×K 纯规则、B×L/B×O 降级标签）
- 单题最坏 3 次串行 LLM ≈ 6-9s，在性能预算（< 15s）内
- 单份试卷 15 道错题（混合路径）≈ 15-25 次 LLM 调用（含并行）

---

## 3. 反推错误路径工具

### 3.1 定位

- 不是独立节点，而是**标准诊断路径调用的 LLM 工具函数**
- 路径1（直通）和路径2（强信号）不调用此工具
- 路径3（标准诊断）在进入 C 阶段前调用一次，结果缓存在 `State.reverse_path_result`

### 3.2 Function Contract

```
输入：
  - 题目（题干 + 四个选项）
  - 正确答案
  - 正确解题路径（QuestionSolution.reasoning 原文，LLM 内部解析）
  - 学生选择的错误选项

输出：
  {
    paths: [
      {
        steps: ["正确读取条件", "正确提取公式X", "在计算a·b时出错，得m而非n"],
        first_divergence_step_index: 2,       // 从第几步开始出错 (0-indexed)
        divergence_operation_type: "C2",       // 出错步骤的操作类型 (C1-C7)
        plausibility_score: 0.92              // 合理性得分 (0-1)
      },
      { ... }  // 备选路径，plausibility 递减
    ]
  }
```

### 3.3 LLM Prompt 设计原则

1. **输入处理**：将 `reasoning` 原文 + 题目 + 正确答案 + 学生错选一起传入 prompt，LLM 一步完成：解析正确路径 + 生成错误路径 + 定位分歧点
2. **操作类型标注**：prompt 中列出 C1-C7 的定义（代数变形/数值计算/方程求解/等价转化/逻辑分支/函数性质/选项排除），要求 LLM 对分歧步骤标注操作类型
3. **多路径输出**：要求输出 1-3 条候选错误路径，按 plausibility 降序排列
4. **约束**：错误路径必须能合理解释"为什么学生会选到这个错误选项"
5. **格式**：要求 JSON 输出，便于程序解析

### 3.4 各诊断节点如何使用此工具的输出

```
C×O：查看 first_divergence_step 的 divergence_operation_type 是否 ∈ {C1, C2, C3, C7}
C×L：查看 divergence_operation_type 是否 = C5
S-Select：查看是否第一步就选了绕远路（step 0 即方向偏移）
B×K：查看 first_divergence_step_index 是否 = 0（第一步就分叉）且步骤内容涉及公式/定理
```

---

## 4. 诊断节点 7 属性定义

### 4.1 直通路径（路径1）

#### D×O / A×O

| 属性 | 值 |
|------|-----|
| 环节标签 | D 或 A |
| 根源标签 | O |
| 进入条件 | `(学生层次 ∈ {L1,L2}) ∧ (题目位置 ≤ 5) ∧ (题目难度 ≤ 3)` |
| 诊断逻辑 | 纯规则：选项与正确答案相邻 → D×O；不相邻 且 同类题全对 → B×O；不相邻 且 同类题不全对/无历史 → A×O |
| 输出结构 | `{grid_label: "D×O"/"A×O"/"B×O", confidence: 0.85/0.65/0.65}` |
| 回溯条件 | 无（硬规则直接判定）。注：B×O 变体仅在此分支可达（选项不相邻 + 同类题全对），标准倒退路径中 B×O 不可达（见 4.5 节） |
| 置信度判定 | D×O: C_base=0.85, A×O: C_base=0.65, B×O: C_base=0.65（见第5节完整计算） |

### 4.2 强信号路径（路径2）

#### B×K（强信号直通）

| 属性 | 值 |
|------|-----|
| 环节标签 | B |
| 根源标签 | K |
| 进入条件 | `knowledge_point_history[kp].wrong ≥ 3 且 wrong == total`（同知识点≥3次全错） |
| 诊断逻辑 | 纯规则：查 State.knowledge_point_history |
| 输出结构 | `{grid_label: "B×K", confidence: C_base(0.75) + 证据加权}` |
| 回溯条件 | 无（强信号直接判定） |
| 置信度判定 | C_base=0.75 + 历史高频匹配 W_e=+0.10（必然触发） |

### 4.3 预检路径

#### CHOICE_EMPTY

| 属性 | 值 |
|------|-----|
| 环节标签 | 无（跳过诊断） |
| 根源标签 | 无 |
| 进入条件 | 学生未选择任何选项 |
| 诊断逻辑 | 纯规则：题目位置 > 80% → 时间不足；否则 → 疑似知识空白 |
| 输出结构 | 见下方 |
| 回溯条件 | 无 |
| 置信度判定 | 硬编码：0（时间不足）或 0.5（疑似知识空白） |

```python
# 时间不足
{"grid_label": "时间不足", "confidence": 0, "needs_confirmation": false}

# 疑似知识空白
{"grid_label": "B×K", "confidence": 0.5, "needs_confirmation": true,
 "note": "未作答-疑似知识空白"}
```

### 4.4 标准诊断路径（路径3）— C 阶段

#### C×O（✅ Phase 1 深度实现）

| 属性 | 值 |
|------|-----|
| 环节标签 | C |
| 根源标签 | O |
| 进入条件 | 路径3 + 反推工具输出 paths[0].divergence_operation_type ∈ {C1, C2, C3, C7} |
| 诊断逻辑 | **混合**：规则筛候选（操作类型匹配）→ LLM 确认（判定分叉点是否属于变形/计算/求解/排除操作） |
| 输出结构 | `{grid_label: "C×O", divergence_operation_type: "C2", divergence_step_index: 2, explanation: "..."}` |
| 回溯条件 | LLM 判定不属于 C×O（操作类型误判） → 进入 C×L 判定 |
| 置信度判定 | C_base=0.80 + plausibility 加权 |

**LLM 确认 prompt 要点**：
- 给出反推工具的分叉点信息和操作类型
- 要求 LLM 判定：这个分叉是否确实是操作层面的失误（而非逻辑遗漏或策略方向）
- 输出：`{confirmed: bool, confidence_adjustment: float, reasoning: str}`

#### C×L（✅ Phase 1 深度实现）

| 属性 | 值 |
|------|-----|
| 环节标签 | C |
| 根源标签 | L |
| 进入条件 | C×O 排除 + 反推工具输出 divergence_operation_type = C5（逻辑分支） |
| 诊断逻辑 | **混合**：规则筛候选（C5 匹配）→ LLM 确认（判定是否漏了某分支） |
| 输出结构 | `{grid_label: "C×L", missing_branch: "a=0 的情况", explanation: "..."}` |
| 回溯条件 | LLM 判定不属于 C×L → 进入 S-Select 判定 |
| 置信度判定 | C_base=0.75 + plausibility 加权 |

#### S-Select（⚠️ Phase 1 降级实现）

| 属性 | 值 |
|------|-----|
| 环节标签 | B/C（不可区分） |
| 根源标签 | S |
| 进入条件 | C×O、C×L 均排除。满足以下任一：① `divergence_operation_type ∈ {C4, C6}`（按归并规则直接触发）；② 反推工具显示第一步方向偏移或多条路径中存在明显更优路径 |
| 诊断逻辑 | **降级**：规则判定方向偏移，不调用额外 LLM，直接输出低置信度标签 |
| 输出结构 | 见下方 |
| 回溯条件 | 不回溯（降级标签直接输出） |
| 置信度判定 | C_base=0.65，不加额外证据 |

```python
{
    "grid_label": "S-Select",
    "confidence": 0.65,
    "s_select_hints": {
        "b_weight": 0.0,  # Phase 1 不区分
        "c_weight": 0.0,
        "note": "Phase 1 降级标签，等数据积累后区分 B×S/C×S"
    }
}
```

### 4.5 标准诊断路径（路径3）— B 阶段

#### B×K（✅ Phase 1 深度实现）

| 属性 | 值 |
|------|-----|
| 环节标签 | B |
| 根源标签 | K |
| 进入条件 | C 阶段全部排除 + 进入 B 阶段 |
| 诊断逻辑 | **规则为主**：检查 3 个信号。信号1：分叉点在第一步(index=0)。信号2：第一步公式不匹配。信号3：同类题反复错(history)。信号1+2 → 疑似 B×K。信号1+2+3 → 确诊 B×K |
| 输出结构 | `{grid_label: "B×K", signal_match: [1,2,3], depth: "记忆模糊"/"完全空白"/"理解偏差", explanation: "..."}` |
| 回溯条件 | 信号不足（只有信号1或只有信号2）→ 进入 B×L 判定 |
| 置信度判定 | C_base=0.75 + 信号数量加权。3信号全中 → 额外加 0.10 |

#### B×L（⚠️ Phase 1 降级实现）

| 属性 | 值 |
|------|-----|
| 环节标签 | B |
| 根源标签 | L |
| 进入条件 | B×K 排除（信号不足） |
| 诊断逻辑 | **降级**：B×L 和 B×K 单题不可区分（区分依赖跨题仲裁），Phase 1 标记"待跨题仲裁"，不深度诊断 |
| 输出结构 | `{grid_label: "B×L", "confidence": 0.70, "pending_arbitration": true, "note": "待跨题仲裁确认 B×L vs B×K"}` |
| 回溯条件 | 不回溯（降级标签直接输出）。标准倒退路径中 B×L → B×O 的回溯依赖跨题证据，为 Phase 3 能力 |
| 置信度判定 | C_base=0.70 |

#### B×O（⚠️ Phase 1 降级实现）

| 属性 | 值 |
|------|-----|
| 环节标签 | B |
| 根源标签 | O |
| 进入条件 | （Phase 1）仅通过 Rule 1 变体可达（见 4.1 节）：选项不相邻 + 同类题全对 → B×O。标准倒退路径中 B×L → B×O 的回溯依赖跨题证据，为 Phase 3 能力 |
| 诊断逻辑 | **降级**：在 direct_DO_AO 节点内部，Rule 1 触发 + 选项不相邻时，额外检查 `knowledge_point_history`。若该知识点下 `total > 0 ∧ wrong == 0`（同类题全对），则记忆库可确认正确，将 A×O 改判为 B×O。无历史数据时默认 A×O |
| 输出结构 | 见梳理流程.md 3.4 节的诊断输出结构 |
| 回溯条件 | 不回溯（降级标签直接输出） |
| 置信度判定 | C_base=0.65, pending_arbitration=true |

### 4.6 诊断兜底

#### "未确定"

| 属性 | 值 |
|------|-----|
| 环节标签 | 无 |
| 根源标签 | 无 |
| 进入条件 | C 阶段 + B 阶段全部排除（D/A 已被 Rule 1 截走） |
| 诊断逻辑 | 无诊断，直接输出兜底结果 |
| 输出结构 | `{grid_label: "未确定", confidence: 0, needs_confirmation: true, diagnostic_trail: [...]}` |
| 回溯条件 | 无（已是最终出口） |
| 置信度判定 | 硬编码 0 |

> **排除声明**：`"未确定"` 和 `"时间不足"` 均不进入学生的错因概率表（`error_distribution`），不污染画像数据。

---

## 5. 置信度计算

### 5.1 公式

```
C = C_base + ΣW_e - ΣW_c + W_level

其中：
- C_base = 该格子的单题基础分
- ΣW_e = 所有支持性证据权重之和（上限 4 条）
- ΣW_c = 所有反驳性证据权重之和（上限 3 条）
- W_level = 层级与题位调整项
结果 clamp 到 [0, 0.99]
```

### 5.2 C_base — 各格子基础分

| grid_label | C_base | 说明 |
|------------|--------|------|
| D×O | 0.85 | 有物理证据可能，基础分最高 |
| C×O | 0.80 | 分叉锚定在纸上 |
| C×L | 0.75 | 分支遗漏可检测 |
| B×K | 0.75 | 3 个信号可判定 |
| B×L | 0.70 | 条件判断可反推 |
| S-Select | 0.65 | 策略判定始终带不确定性 |
| B×O | 0.65 | 永远是临时标签，缺物理证据 |
| A×O | 0.65 | 缺物理证据 |
| 未确定 | 0 | 不进入公式 |

### 5.3 W_e — 支持性证据（正向加分）

| 证据 | W_e | 触发条件 | 数据来源 |
|------|-----|---------|---------|
| 强逻辑陷阱 | +0.10 | 学生选的选项 trap_type="强逻辑陷阱" | State.trap_analysis |
| 错误路径高可信 | +0.10 | 反推工具 plausibility_score ≥ 0.8 | State.reverse_path_result |
| 学生历史高频匹配 | +0.10 | 该 grid_label 在学生历史中排 No.1 或 No.2 | State.error_distribution |
| 学生历史中频匹配 | +0.05 | 该 grid_label 历史概率 ≥ 5%，但不是前 2 | State.error_distribution |

- 每题最多 N_e ≤ 4（防止单项证据堆叠过高）

### 5.4 W_c — 反驳性证据（负向扣分）

| 证据 | W_c | 触发条件 | 数据来源 |
|------|-----|---------|---------|
| 同类题做对 1 道 | -0.10 | 同知识点题群中有 1 道做对 | State.knowledge_point_history |
| 层级反常（高分犯低级） | -0.15 | L1/L2 被诊为 B×K 或 C×O | State.student.level |
| 层级反常（低分犯高级） | -0.15 | L5-L7 被诊为 B×L 或 C×L | State.student.level |
| 层级严重不符 | -0.30 | L5-L7 做难题（难度 > 3），诊断不是 B×K | State.student.level + question.difficulty |

- 每题最多 N_c ≤ 3

### 5.5 W_level — 层级与题位调整

| 场景 | W_level |
|------|---------|
| L1/L2 + 简单题（难度 ≤ 3） | +0.05（信号更干净） |
| L5-L7 + 中等题 | -0.05（噪音偏多） |
| 其他 | 0 |

### 5.6 计算流程

```
1. 诊断节点确定 grid_label → 查 C_base
2. 预加载的 trapAnalysis → 学生选的选项是否"强逻辑陷阱" → W_e 判定
3. 反推错误路径工具 plausibility_score → W_e 判定
4. State.error_distribution → 历史 grid_label 排名 → W_e 判定
5. State.knowledge_point_history → 同类题做对情况 → W_c 判定
6. 学生层级 × grid_label × 题目难度 → W_c 层级反常判定
7. 学生层级 × 题目难度 → W_level
8. 代入公式 → clamp [0, 0.99] → 最终 C
```

### 5.7 三级判定

```
C ≥ 0.80 → 确诊：采信诊断格子，confidence_level="确诊"
0.50 ≤ C < 0.80 → 疑似：标记 needs_confirmation=true，confidence_level="疑似"
C < 0.50 → 存疑：放弃格子诊断，confidence_level="存疑"
```

### 5.8 计算示例

```
题：sin(α+β)=1，求 sinα 最大值
学生：L3 选了 A（正确答案 C），题目难度 6，位置 8

路径3 → 反推工具 → divergence_operation_type="C2" → C×O
C_base = 0.80

支持证据：
  强逻辑陷阱（A 项精确指向 C×O） → W_e=+0.10
  错误路径 plausibility=0.92 → W_e=+0.10

反驳证据：无 → 0

W_level：L3 + 难度 6 → 0

C = 0.80 + 0.10 + 0.10 - 0 + 0 = 1.00 → clamp(0.99)
→ 确诊 C×O
```

---

## 6. 集成接口

### 6.1 架构

```
NestJS 网关（TypeScript）              Python 引擎（LangGraph）
─────────────────────────              ─────────────────────────
· 试卷管理                              · 错因诊断（4×4 框架）
· 学生管理                              · 反推错误路径
· 评分（grading.processor.ts）         · 置信度计算
· API 网关                              · 人工交互决策
· MongoDB CRUD 共享                     · 结果写回 MongoDB
· OSS/BullMQ
```

### 6.2 NestJS → Python

```
POST http://python:8000/api/analyze
Content-Type: application/json
{
  "student_answer_id": "string",
  "exam_id": "string",
  "student_id": "string",
  "run_id": "string"        // 幂等键，同一批阅不重复分析
}
→ 202 { "run_id": "...", "status": "processing" }
```

### 6.3 人工交互

```
GET http://python:8000/api/runs/{run_id}/pending
  → 200 { "pending": QuestionResult[], "position": 0 }

POST http://python:8000/api/runs/{run_id}/confirm/{question_number}
  { "confirmed_grid_label": "C×O" }
  → 200 { "status": "confirmed" }
```

### 6.4 状态查询

```
GET http://python:8000/api/runs/{run_id}
  → 200 { "status": "done", "progress": 1.0, "results_count": 12 }
```

### 6.5 MongoDB 读取

| 集合 | 读取字段 | 用途 |
|------|---------|------|
| `StudentAnswer` | answers[].gradingResults, answers[].content, answers[].score | 评分结果、学生作答 |
| `Exam` | questions[], questions[].extension | 题目内容/标准答案/难度/知识点 |
| `Student` | levelInfo, profile | 学生层级/能力画像 |
| `QuestionSolution` | reasoning, answer, trapAnalysis | 正确解题路径 + 陷阱分析 |
| `StudentMistake` | grid_label, confidence, question_id | 历史诊断记录（error_distribution） |

### 6.6 MongoDB 写入

| 集合 | 写入操作 | 字段 |
|------|---------|------|
| `StudentMistake` | upsert per question | grid_label, confidence, confidence_level, diagnosis_detail, routing_path, needs_confirmation, pending_arbitration |
| `StudentKnowledgeProfile` | upsert per knowledgePoint | accuracyRate, gridLabelDistribution, stats |

### 6.7 学生层级默认值策略

- `Student.levelInfo` 为空时默认 **L4**
- `error_distribution` 为空时，置信度计算跳过历史证据项
- `knowledge_point_history` 为空时，Rule 2 不触发

### 6.8 NestJS 自动触发

评分完成 → 自动调用 Python 错因分析，全异步。

#### 触发时机

```
GradingProcessor.process() 完成最后一道题的评分后
  → studentAnswer.status === COMPLETED
  → POST /api/analyze (fire-and-forget)
```

#### 触发节点

| 条件 | 动作 |
|------|------|
| `allGraded === true`（整份答卷评分完成） | 调用 Python 分析 API，不阻塞评分流程 |
| 调用失败 | 记录日志，不影响评分结果；后续可手动重试 |

#### 幂等保证

- `run_id = student_answer_id`，同一答卷多次触发只分析一次
- Python 端通过 checkpointer 检测已存在的 run_id，跳过重复分析

#### NestJS 调用代码位置

1. **新建** `backend/src/modules/grading/python-analysis-client.service.ts` — HTTP 客户端
2. **修改** `backend/src/modules/grading/grading.processor.ts` — 第 284 行后插入触发调用

#### HTTP 调用接口

```
POST http://python-service:8000/api/analyze
{
  "student_answer_id": "<studentAnswer._id>",
  "exam_id": "<studentAnswer.examId>",
  "student_id": "<studentAnswer.studentId>",
  "run_id": "<studentAnswer._id>"     // 幂等键
}
→ 202 Accepted（异步处理，不等待结果）
```

---

## 7. 错误处理

| 场景 | 处理 |
|------|------|
| exam_id 不存在 | 返回 404，写入 errors_log |
| student_answer 未完成评分 | 返回 400，"answer not fully graded yet" |
| 反推工具 LLM 调用失败 | 重试 3 次（间隔 2s），3 次失败后该题走"未确定"兜底 |
| C/B 诊断 LLM 调用失败 | 重试 3 次，失败后该题走"未确定"兜底 |
| MongoDB 读取失败 | load_context 节点重试 3 次，失败后整批标记 error |
| MongoDB 写入失败 | save_results 节点重试 3 次，失败后写入 errors_log + status=error |
| trapAnalysis 缺失 | 置信度计算跳过"强逻辑陷阱"证据项，不影响诊断 |
| 反推工具返回空 paths | 该题走"未确定"兜底 |
| question_solution 缺失（reasoning 为 None，NestJS 未预计算） | 标准诊断路径检测到 `reasoning_text=None` 时，跳过反推工具，该题直接走"未确定"兜底 |
| SQLite checkpointer 损坏 | 清理 run_id 对应 checkpoint，从头重跑 |
| Send API 并发 | Phase 1 限制 max 5 并发（单份试卷通常 ≤ 15 错题） |

---

## 8. 验证标准

### 8.1 正确性

- 准备 10 道已知错因的模拟单选题（覆盖 C×O、C×L、B×K、D×O 各 2-3 道）
- 验收标准：≥ 80% 的 grid_label 与预期一致

### 8.2 置信度合理性

- 有明显陷阱特征的题 confidence ≥ 0.80
- 纯硬规则判定的 D×O confidence ≥ 0.85
- "未确定"的题 confidence = 0
- 首次使用（无历史数据）时，诊断不受影响，仅置信度略低

### 8.3 交互率

- 0.50-0.80 置信度区间正确触发 interrupt
- ≥ 0.80 不触发 interrupt
- < 0.50 正确标记"存疑"

### 8.4 性能

- 单份试卷 15 道错题的完整分析 < 90s（含并行）
- 单题最重路径（路径3 + C 阶段 LLM + B 阶段判定）< 15s

### 8.5 幂等

- 同一 run_id 请求 3 次只分析 1 次

### 8.6 降级验证

- 历史数据为空时，Rule 2 不触发，置信度仅用 C_base + W_level
- trapAnalysis 缺失时，诊断正常完成
- LLM 调用全部失败时，所有题走"未确定"兜底，不报错退出
