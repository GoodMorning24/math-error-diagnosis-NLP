# Python/LangGraph 错因分析引擎 — 设计规格

> 状态：已批准
> 日期：2026-05-01
> 关联设计需求：`zhaokao-exam-main设计需求.txt` Part 2（阅卷+错因分析）

---

## 目标

使用 LangGraph（Python）实现"阅卷+错因分析"核心推理引擎。评分逻辑保留在 NestJS，Python 只负责：**错题分类 → 错因归因 → 置信度计算 → 人工交互决策**，结果写回 MongoDB。

## 架构

```
NestJS 网关（TypeScript）          Python 引擎（LangGraph）
─────────────────────────         ─────────────────────────
· 试卷管理                          · 错题分类（12类）+
· 学生管理                           错因归因（E01-E08）
· 评分（grading.processor.ts）      · 选择题陷阱分析
· API 网关                          · 填空题4路径流水线
· MongoDB CRUD 共享                  · 解答题步骤对齐+影子计算
· OSS/BullMQ                        · 解答题断点+能力检测
                                    · 置信度计算+交互回路
                                    · 结果写回 MongoDB
```

通信方式：NestJS 评分完成后 POST Python `/analyze` 触发；Python 通过 pymongo 直写 `StudentMistake` + `StudentKnowledgeProfile` 两个集合。

---

## 枚举定义

### ErrorCategory（12类，含多选拆分和解答6子类）

```python
class ErrorCategory(str, Enum):
    CORRECT = "correct"
    CHOICE_WRONG = "choice_wrong"
    CHOICE_EMPTY = "choice_empty"
    MULTI_ALL_WRONG = "multi_all_wrong"
    MULTI_PARTIAL = "multi_partial"
    FILL_WRONG = "fill_wrong"
    FILL_EMPTY = "fill_empty"
    ESSAY_FULL_WRONG = "essay_full_wrong"
    ESSAY_RESULT_RIGHT = "essay_result_right"
    ESSAY_PARTIAL_RIGHT = "essay_partial_right"
    ESSAY_PARTIAL_WRONG = "essay_partial_wrong"
    ESSAY_PARTIAL_MIXED = "essay_partial_mixed"
    ESSAY_EMPTY = "essay_empty"
```

### CauseCode（8类错因）

```python
class CauseCode(str, Enum):
    E01 = "E01_核心知识盲区"
    E02 = "E02_概念理解偏差"
    E03 = "E03_审题与信息提取"
    E04 = "E04_隐性条件忽视"
    E05 = "E05_运算执行失误"
    E06 = "E06_解题策略不当"
    E07 = "E07_逻辑推理断裂"
    E08 = "E08_非智力因素蒙猜"
```

### GapType（断点特征5类）

```python
class GapType(str, Enum):
    GAP_K = "knowledge_retrieval"       # 知识调取
    GAP_T = "condition_translation"     # 条件转化
    GAP_C = "calculation_launch"        # 运算推进
    GAP_L = "structural_logic"          # 逻辑构造
    GAP_E = "ending_norms"              # 规范收尾
```

### FstType（实际错误5类）

```python
class FstType(str, Enum):
    FST_K = "memory_error"              # 公式背错
    FST_T = "translation_error"         # 条件转化错
    FST_C = "calculation_error"         # 纯数值计算错
    FST_L = "logic_strategy_error"      # 逻辑方向错
    FST_Irr = "irrelevant"              # 乱写无关
```

### ConfidenceLevel（置信度三级）

```python
class ConfidenceLevel(str, Enum):
    CERTAIN = "确诊"      # 80-99%
    PROBABLE = "疑似"      # 50-79%，需交互
    AMBIGUOUS = "存疑"     # 0-49%
```

---

## State 设计

### 主图 State: `ErrorAnalysisState`

```python
class ErrorAnalysisState(TypedDict):
    # ── 运行标识 ──────────────
    run_id: str
    analysis_status: Literal["idle","loading","classifying",
                              "analyzing","confirming","saving","done","error"]

    # ── 输入（MongoDB加载）─────
    exam_id: str
    student_id: str
    student_answer_id: str
    questions: List[Dict]
    student: Optional[Dict]
    student_answer: Optional[Dict]
    error_cause_table: Optional[Dict]
    level_rules: Optional[Dict]

    # ── 分类阶段 ─────────────
    wrong_indices: List[int]
    error_categories: Dict[int, ErrorCategory]

    # ── 并行分析 per-question ─
    question_index: int
    question: Optional[Dict]
    step_alignments: Optional[List[StepAlignment]]
    option_traps: Optional[List[OptionTrap]]
    missed_options_analysis: Optional[List[CauseCandidate]]
    gap_type: Optional[GapType]
    fst_type: Optional[FstType]
    first_error_index: Optional[int]
    corrected_value: Optional[str]
    shadow_recalc_passed: Optional[bool]
    ability_check: Optional[AbilityCheckResult]

    # ── 输出 ────────────────
    question_results: Annotated[List[QuestionResult], add]
    mistakes_to_save: Annotated[List[Dict], add]
    profile_updates: Annotated[List[Dict], add]

    # ── 人工交互 ────────────
    pending_confirmations: List[QuestionResult]
    confirmation_index: int

    # ── 追踪 ────────────────
    errors_log: Annotated[List[str], add]
```

### Per-question 子图 State: `QuestionAnalysisState`

```python
class QuestionAnalysisState(TypedDict):
    question_index: int
    question: Dict[str, Any]

    # 步骤分析
    standard_steps: Optional[List[StandardStep]]
    student_steps: Optional[List[StudentStep]]
    step_alignments: Optional[List[StepAlignment]]

    # 选项陷阱
    option_traps: Optional[List[OptionTrap]]
    selected_options: Optional[List[str]]
    missed_options: Optional[List[str]]
    missed_options_analysis: Optional[List[CauseCandidate]]

    # 解答题断点/FST
    gap_type: Optional[GapType]
    fst_type: Optional[FstType]
    first_error_index: Optional[int]
    corrected_value: Optional[str]
    has_written_anything: Optional[bool]   # 空白题专用："解"/"证明"

    # 分析产出
    result: Optional[QuestionResult]
```

### 核心子结构

```python
class OptionTrap(TypedDict):
    label: str
    content: str
    trap_type: Literal["强逻辑陷阱","模糊干扰项","凑数随机项"]
    trap_description: str
    wa_weight: float                # +30/+10/0

class StandardStep(TypedDict):
    index: int
    content: str
    gap_type: Optional[GapType]

class StudentStep(TypedDict):
    index: int
    content: str
    fst_type: Optional[FstType]

class StepAlignment(TypedDict):
    standard_index: int
    student_index: Optional[int]
    match_result: Literal["match","partial_match","mismatch","missing"]
    mismatch_detail: Optional[str]

class CauseCandidate(TypedDict):
    cause_code: CauseCode
    probability: float
    reasoning: str
    source: str
    dimension_scores: Dict[str, float]

class ConfidenceBreakdown(TypedDict):
    base_score: float
    wa_or_wg: float
    wb_or_wl: float
    wc_or_wp: float
    raw_score: float
    clamped_score: float

class AbilityCheckResult(TypedDict):
    checkpoint_step: int
    knowledge_mastered: List[str]
    knowledge_missing: List[str]
    methods_mastered: List[str]
    methods_missing: List[str]
    is_full_capable: bool

class QuestionResult(TypedDict):
    question_number: int
    error_category: ErrorCategory
    candidates: List[CauseCandidate]
    final_cause: Optional[CauseCode]
    second_cause: Optional[CauseCode]
    confidence_breakdown: ConfidenceBreakdown
    confidence: float
    confidence_level: ConfidenceLevel
    step_alignments: Optional[List[StepAlignment]]
    first_error_index: Optional[int]
    gap_type: Optional[GapType]
    fst_type: Optional[FstType]
    corrected_value: Optional[str]
    shadow_recalc_passed: Optional[bool]
    ability_check: Optional[AbilityCheckResult]
    needs_confirmation: bool
    confirmation_question: Optional[str]
    confirmed_cause: Optional[CauseCode]
```

---

## 节点拓扑

### 主图

```
START
  │
  ▼
load_context          ← MongoDB: Exam + Student + StudentAnswer + 错因表
  │
  ▼
classify_errors       ← 规则：对比每题 score vs max_score, 映射 ErrorCategory
  │
  ├─ wrong_indices=[] ──▶ save_empty ──▶ END
  │
  ▼
Send API              ← 每个 wrong_index → analyze_question subgraph 并行执行
  │
  ▼
collect_results       ← add reducer 自动汇聚 QuestionResult[]
  │
  ▼
flag_confirmations    ← 筛选 confidence 50-79% → pending_confirmations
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

### 子图 per-question

```
analyze_question entry
  │
  ▼
╔═══════════════════════════════════╗
║  按 ErrorCategory 路由           ║
╚═══════════════════════════════════╝
  │
  ├─ CORRECT ──▶ pass（返回空结果）
  │
  ├─ CHOICE_WRONG
  │      ──▶ analyze_traps ──▶ determine_cause
  │
  ├─ CHOICE_EMPTY
  │      ──▶ determine_cause（E08直出）
  │
  ├─ MULTI_ALL_WRONG / MULTI_PARTIAL
  │      ──▶ analyze_traps ──▶ analyze_missed_options ──▶ determine_cause
  │
  ├─ FILL_WRONG
  │      ──▶ fill_path ──▶ determine_cause ──▶ fill_validate_dual
  │
  ├─ FILL_EMPTY
  │      ──▶ lookup_table ──▶ determine_cause
  │
  ├─ ESSAY_FULL_WRONG / ESSAY_RESULT_RIGHT
  │      ──▶ extract_steps ──▶ align_steps ──▶ detect_first_error
  │            │
  │            ├─ 结果对（扣分≤2）──▶ analyze_correct_essay ──▶ determine_cause
  │            │
  │            └─ 结果错 ──▶ determine_cause（第一次归因）
  │                           ──▶ shadow_recalc
  │                           ──▶ detect_2nd_error
  │                           ──▶ ability_check
  │                           ──▶ essay_validate
  │
  ├─ ESSAY_PARTIAL_RIGHT
  │      ──▶ extract_steps ──▶ align_steps ──▶ detect_first_error
  │            ──▶ detect_gap ──▶ gap_cause ──▶ position_correction
  │            ──▶ determine_cause
  │
  ├─ ESSAY_PARTIAL_WRONG
  │      ──▶ extract_steps ──▶ align_steps ──▶ detect_first_error
  │            ──▶ fst_validate ──▶ detect_gap ──▶ gap_cause
  │            ──▶ determine_cause
  │
  ├─ ESSAY_PARTIAL_MIXED
  │      ──▶ extract_steps ──▶ align_steps ──▶ detect_first_error
  │            │
  │            ├─ 计算错误 ──▶ shadow_recalc ──┐
  │            │                              │
  │            └─ 非计算错误 ──▶ fst_validate ─┤
  │                                           │
  │            ┌──────────────────────────────┘
  │            ▼
  │         ability_check
  │            │
  │         detect_2nd_error
  │            │
  │         ╔══════════════╗
  │         ║ 需要断点分析? ║
  │         ╚═════╤════════╝
  │               │
  │         ├─ YES ──▶ detect_gap ──▶ gap_cause ──▶ position_correction
  │         │
  │         └─ NO ──▶ skip_gap
  │            │
  │         （汇合）
  │            │
  │         determine_cause
  │
  └─ ESSAY_EMPTY
         ──▶ pre_blank ──▶ determine_cause

              ┌──────────────────────────┘
              │ （所有题型在此汇聚到共享尾部）
              ▼
         ╔══════════════╗
         ║  按题型路由   ║
         ╚═════╤════════╝
               │
        ├─ choice/multi ──▶ calc_confidence_choice（S=50, WA+WB-WC）
        │
        ├─ fill/essay_full/essay_partial ──▶ calc_confidence_essay_fill（S=60, WG+WL+WP）
        │
        └─ essay_empty ──▶ calc_confidence_blank
               │
               ▼
        validate_cause（type-dependent，见下方执行策略表）
               │
               ▼
        build_result
```

### validate_cause 执行策略

| 题型 | 执行 | 说明 |
|------|------|------|
| CHOICE_* / MULTI_* | ✅ 通用 | L1+L2选E05→E03, L5+难题→E08 |
| FILL_* | ✅ 通用 + fill_validate_dual | fill_validate_dual 在 determine_cause 之后 |
| ESSAY_FULL_* | ❌ 跳过 | essay_validate 已处理 |
| ESSAY_PARTIAL_* | ❌ 跳过 | fst_validate + position_correction 已处理 |
| ESSAY_EMPTY | ✅ 通用 | 空白题无需专用校验 |

### 关键设计决策

1. **`determine_cause` 下沉到各路径末尾**：每个类型专用路径在进入共享尾部前必须调用自身 `determine_cause`，确保 `candidates` 已填充。共享尾部不再包含 `determine_cause`
2. **共享尾部为 3 节点**：`calc_confidence → validate_cause → build_result`
3. **ESSAY_FULL 场景B 调用两次 determine_cause**：第一次在 shadow_recalc 前做首错归因（需要的），第二次在 detect_2nd_error 后做第二错点归因（最终覆盖 candidates）
4. **`missed_options_analysis: Optional[List[CauseCandidate]]`**：MULTI 专用，结构同 CauseCandidate，供 determine_cause 合并两个分析源
5. **场景A/C 共用一个 `analyze_correct_essay` 节点**：内部按扣分幅度走不同 prompt 分支
6. **blank_7step 拆为两个节点**：`pre_blank`（规则：层级+位置+第一步GAP+"解"/"证明"判定）和 `determine_cause`（LLM错因排序）

---

## LLM 调用估算

| 题型 | 最重路径 LLM 节点序列 | LLM调用数 |
|------|----------------------|----------|
| 选择题错 | analyze_traps → determine_cause | 2 |
| 多选题 | analyze_traps → analyze_missed → determine_cause | 3 |
| 填空题错 | fill_path(1次聚合prompt) → determine_cause → fill_validate_dual(1次) | 3 |
| 解答题完整（场景B） | extract_steps → align_steps(LLM辅助) → determine_cause(首错) → shadow_recalc → ability_check → determine_cause(第二错点) → essay_validate | 7 |
| 解答题完整（场景A/C） | extract_steps → align_steps → analyze_correct_essay → determine_cause | 3 |
| 解答题不完整混合 | extract_steps → align_steps → fst_validate/shadow_recalc → ability_check → determine_cause | 5 |
| 解答题不完整（单错） | extract_steps → align_steps → fst_validate → determine_cause | 3 |
| 解答题空白 | pre_blank → determine_cause | 1 |
| 填空空白 | lookup_table → determine_cause | 1 |

估算：单份试卷（22题，约15道错题混合题型）≈ **40-50 次 LLM 调用**
并行执行延迟 ≈ 最重单题耗时（7次串行LLM ≈ 15-20s）

---

## MongoDB 读写

### 读取集合

| 集合 | 读取字段 | 用途 |
|------|---------|------|
| `StudentAnswer` | answers[].gradingResults, answers[].content, answers[].score | 评分结果入口 |
| `Exam` | questions[], questions[].extension | 题目内容/标准答案/难度/知识点 |
| `Student` | levelInfo, profile, statistics | 学生层级/能力画像 |
| `error_cause_table` | （待定知识库集合名） | 通用错因概率表 |

### 写入集合

| 集合 | 写入操作 | 字段 |
|------|---------|------|
| `StudentMistake` | upsert per question | errorCategory, causes, confidence, gapAnalysis, abilityCheck |
| `StudentKnowledgeProfile` | upsert per knowledgePoint | accuracyRate, errorTypeDistribution, stats |

---

## 集成接口

### NestJS → Python

```
POST http://python:8000/api/analyze
Content-Type: application/json
{
  "student_answer_id": "string",
  "exam_id": "string",      // Python自行加载完整Exam+Student
  "student_id": "string",
  "run_id": "string"        // 幂等键，同一批阅不重复分析
}
→ 202 { "run_id": "...", "status": "processing" }
```

### 人工交互

```
GET http://python:8000/api/runs/{run_id}/pending
  → 200 { "pending": QuestionResult[], "position": 0 }
     // 前端展示确认问题，学生选择/输入

POST http://python:8000/api/runs/{run_id}/confirm/{question_number}
  { "confirmed_cause": "E03" }
  → 200 { "status": "confirmed" }
     // Python 恢复 graph 继续执行
```

### 状态查询

```
GET http://python:8000/api/runs/{run_id}
  → 200 { "status": "done", "progress": 1.0, "mistake_count": 12 }
```

---

## 错误处理

| 场景 | 处理 |
|------|------|
| exam_id 不存在 | 返回 404，写入 errors_log |
| student_answer 未完成评分 | 返回 400，"answer not fully graded yet" |
| LLM 调用超时 | 单题节点 retry 3次（LangGraph checkpoint），3次失败标记 error_category=UNKNOWN |
| MongoDB 写入失败 | 重试 3次，失败后写入 errors_log + status=error |
| 子图 OOM | Send API 并发限制 max 5，LangGraph checkpoint 恢复未完成的题 |
| checkpointer 状态损坏 | 清理 run_id 对应 checkpoint，从头重跑 |

---

## 验证标准

1. **正确性**：10道已知错因的模拟题，>80% 的 final_cause 与预期一致
2. **置信度合理性**：有明显陷阱特征的题 confidence>80%，纯空白题 confidence<49%
3. **交互率**：50-79% 置信度区间正确触发 interrupt，不跳过
4. **性能**：15道错题的完整分析流程 < 90s（含并行）
5. **幂等**：同一 run_id 请求 3 次只分析 1 次

---

## 不在此 scope

- Part 3 的 9大修正法则（跨试卷画像修正）—— Phase 2
- Part 4 的四象限错题分层 + ROI 改错规划 —— Phase 3
- Part 5 的改错题本生成 —— 继续由 NestJS print.service.ts 完成
- 评分逻辑（选择题规则匹配/填空题LLM比对/解答题按点给分）—— 保留在 NestJS
- 前端界面修改 —— 仅 `StudentMistakeBook.vue` 新增交互确认弹窗
