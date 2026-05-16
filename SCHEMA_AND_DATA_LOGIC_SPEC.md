# 数据库 Schema 与核心数据逻辑规范 (Technical Spec)

**相关项目**: 错题本系统重构 (Mistake Book Refactor)
**源 PRD 版本**: v1.0 - v5.0
**用途**: 后端开发、数据库建模、逻辑校对

---

## 1. 核心实体定义 (Database Schemas)

以下 Schema 定义基于 TypeScript/Mongoose 风格，实际开发时需转换为 NestJS `@Prop()` 装饰器格式。

### 1.1 学生错题实体 (StudentMistake)

**说明**: 这是错题本的核心聚合根，存储单道错题的全生命周期数据。

```typescript
// Collection: student_mistakes
interface StudentMistake {
  _id: ObjectId;
  studentId: ObjectId; // 索引字段
  
  // --- 来源与去重 ---
  questionId?: ObjectId; // 关联系统原子题库ID (系统题必填)
  sourceType: 'CAMERA_UPLOAD' | 'SYSTEM_EXAM';
  sourceReference: {
    examId?: ObjectId; // 来源试卷ID
    imageUrl?: String; // 原始图片 (如有)
    ocrText?: String;  // OCR 识别文本 (用于向量去重)
  };

  // --- 深度分析结果 (Deep Analysis) ---
  analysis: {
    // [Step 1] 错题分类
    errorCategory: 'OBJECTIVE_WRONG' | 'PROCESS_PARTIAL' | 'BLANK';
    
    // [Step 2] 题目静态属性
    difficultyLevel: Number; // 1-5
    knowledgePoints: [String]; // 知识点ID列表
    questionType: 'SINGLE' | 'MULTI' | 'FILL' | 'ESSAY';
    keyPoints: [String]; // 题眼/考点
    
    // [Step 3] 归因结论 (AI + 统计校对)
    initialCauses: [String]; // AI 初步推测 (e.g., ["CALCULATION_ERROR", "CONCEPT_CONFUSION"])
    verifiedCause: String;   // 最终确认的错因
    causeType: 'KNOWLEDGE' | 'NON_KNOWLEDGE' | 'UNCERTAIN'; // 知识性 vs 非知识性
    confidence: Number; // 0-1, 置信度
    isKnowledgeBased: Boolean; // 快捷字段，方便查询
  };

  // --- 自省与交互历史 (Reflection) ---
  reflectionLogs: Array<{
    version: Number;
    content: String; // 用户的自我归因/备注
    userConfirmed: Boolean; // 是否用户确认过
    createdAt: Date;
  }>;

  // --- 状态流转 (Lifecycle) ---
  status: 'OPEN' | 'ANALYZING' | 'EXPLAINED' | 'ATTEMPTED' | 'FIXED' | 'MASTERED' | 'RELAPSE';
  
  // --- 统计数据 ---
  errorCount: Number; // 总错误次数
  lastErrorAt: Date;  // 最近一次做错时间
  fixedAt?: Date;     // 最近一次做对时间
  masteryLevel: Number; // 0-100, 掌握度
}
```

### 1.2 学生知识画像 (StudentKnowledgeProfile)

**说明**: 用于加速“统计校对”逻辑，记录学生在特定知识点上的历史表现。

```typescript
// Collection: student_knowledge_profiles
interface StudentKnowledgeProfile {
  studentId: ObjectId;
  knowledgePointId: String; // 知识点ID
  
  stats: {
    totalAttempted: Number; // 总做题数
    correctCount: Number;   // 正确数
    errorCount: Number;     // 错误数
    accuracyRate: Number;   // 正确率 (0-1)
    
    // 错误类型分布 (用于判断惯性错误)
    errorTypeDistribution: {
      'CALCULATION': Number,
      'CONCEPT': Number,
      'LOGIC': Number
    };
    
    lastUpdated: Date;
  };
}
```

### 1.3 备考战略配置 (StudentStrategyProfile)

**说明**: 存储“目标管理”和“宏观计划”的核心配置。

```typescript
// Field in Student Entity or Separate Collection: student_strategies
interface StudentStrategyProfile {
  studentId: ObjectId;
  
  // --- 目标评估 (Assessment) ---
  target: {
    score: Number;      // 目标分数
    deadline: Date;     // 大考日期
    feasibilityScore: Number; // 可行性评分 (0-100)
    status: 'ACTIVE' | 'RISKY' | 'IMPOSSIBLE'; // 状态
    dailyStudyHours: Number; // 每日可用时间
  };

  // --- 宏观取舍 (Trade-off) ---
  knowledgeStrategies: Array<{
    knowledgePointId: String;
    priority: Number; // 基于 ROI 计算的优先级
    strategy: 'FOCUS' | 'MAINTAIN' | 'GIVE_UP'; // 重点攻克 | 保持手感 | 战略放弃
    estimatedScoreGain: Number; // 预期提分
  }>;
  
  lastStrategyUpdate: Date;
}
```

### 1.4 非智力干预记录 (StudentHabitIntervention)

**说明**: 记录心态、习惯等非智力因素的干预任务和打卡情况。

```typescript
// Collection: student_habit_interventions
interface StudentHabitIntervention {
  studentId: ObjectId;
  
  type: 'STRATEGY' | 'PSYCHOLOGY'; // 策略调整 | 心态建设
  issueTag: 'BUBBLING_ERROR' | 'ANXIETY' | 'TIME_MANAGEMENT'; // 具体问题
  
  solution: {
    methodName: String; // e.g., "分段涂卡法"
    affirmationQuote?: String; // 对应的心理暗示语录
  };
  
  // --- 打卡记录 ---
  checkInLogs: Array<{
    date: Date; // 打卡日期 (YYYY-MM-DD)
    status: 'COMPLETED' | 'SKIPPED';
    duration?: Number; // 耗时 (秒)
  }>;
  
  evaluation: {
    status: 'IMPROVING' | 'STAGNANT'; // 改善中 | 停滞
    lastEvaluatedAt: Date;
    aiFeedback?: String; // "知心老师"的评语
  };
}
```

### 1.5 每日学习计划 (DailyStudyPlan)

**说明**: 微观计划表，聚合了错题、变式题和干预任务。

```typescript
// Collection: daily_study_plans
interface DailyStudyPlan {
  studentId: ObjectId;
  date: String; // YYYY-MM-DD
  
  // --- 题目队列 (由易到难排序) ---
  taskQueue: Array<{
    taskId: String; // UUID
    type: 'FIX_MISTAKE' | 'VARIANT_PRACTICE' | 'MEMORY_REVIEW';
    questionId: ObjectId; // 关联题目
    difficulty: Number;
    status: 'PENDING' | 'COMPLETED';
  }>;
  
  // --- 干预任务 ---
  habitTasks: Array<{
    interventionId: ObjectId;
    title: String; // "心态打卡：朗读今日语录"
    completed: Boolean;
  }>;
  
  completionRate: Number; // 0-1
}
```

---

## 2. 核心算法逻辑 (Algorithms)

### 2.1 智能去重逻辑 (Deduplication)

*   **场景 1：系统题入库**
    *   **Logic**: `hash(questionId)`
    *   如果 `student_mistakes` 中已存在相同 `questionId`：
        *   更新 `errorCount += 1`
        *   更新 `lastErrorAt = Now`
        *   如果当前状态为 `MASTERED`，强制重置为 `RELAPSE`。
*   **场景 2：图片题入库**
    *   **Logic**: 向量检索 (Vector Search)
    *   计算 `CosineSimilarity(Current_OCR_Vector, Existing_OCR_Vectors)`
    *   **阈值**：
        *   `> 0.95`: 判定为同一题，提示合并或自动更新。
        *   `0.85 - 0.95`: 判定为相似题（变式），提示用户确认。
        *   `< 0.85`: 判定为新题。

### 2.2 深度错因校对 (Statistical Verification)

用于区分 **知识性(K)** vs **非知识性(NK)** 错误。

1.  **输入**: 错题 $Q$ (Knowledge $K$, Type $T$, Difficulty $D$).
2.  **查询**: 获取学生历史数据 $Stats(K, T)$.
3.  **判定流程**:
    *   `IF Stats.accuracyRate > 0.80`:
        *   **结论**: NK (粗心/策略失误).
        *   **理由**: "平时这类题掌握很好，属意外失分。"
    *   `ELSE IF Stats.accuracyRate < 0.40`:
        *   **结论**: K (知识盲区).
        *   **理由**: "历史数据显示该板块长期薄弱。"
    *   `ELSE`:
        *   **结论**: UNCERTAIN (需用户确认).

### 2.3 目标可行性与 ROI 计算 (Strategy Engine)

1.  **学习成本计算 ($Cost_{learn}$)**:
    $$Cost_{learn} = \sum_{i \in WeakPoints} (Diff_i \times TimeFactor \times (1 - Mastery_i))$$
    *   *TimeFactor*: 修正系数，依据学生历史学习速度调整。

2.  **可用时间计算 ($Time_{avail}$)**:
    $$Time_{avail} = Days_{rem} \times DailyHours$$

3.  **博弈判定**:
    *   `IF Cost > Time`: 触发 **Trade-off** 逻辑。
        *   计算每个知识点的 **ROI**:
            $$ROI_i = \frac{ScoreGain_i \times Frequency_i}{Cost_i}$$
        *   **Action**: 按 ROI 倒序排列，标记 ROI 最低的 $N$ 个知识点为 `GIVE_UP`，直到 $NewCost \le Time$。

### 2.4 每日计划优先级排序 (Micro-Planning)

题目进入每日队列的评分公式：
$$Priority = (W_1 \times IsRelapse) + (W_2 \times DaysSinceLastReview) + (W_3 \times DifficultyMatch)$$

*   **原则**:
    *   `RELAPSE` (复发题) 优先级最高。
    *   符合艾宾浩斯曲线的时间点 (1, 2, 4, 7, 15天) 优先级显著提升。
    *   难度需符合“最近发展区” ($StudentAbility \pm 0.5$). 
```