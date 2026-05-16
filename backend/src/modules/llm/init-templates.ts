/**
 * LLM Prompt Templates for Math Recommendation Workflow
 * 这些模板需要插入数据库才能使用
 */
import { PromptCategory } from './schemas/llm-prompt-template.schema';

interface PromptTemplateData {
  templateId: string;
  name: string;
  category: PromptCategory;
  isActive: boolean;
  template: string;
}

export const PROMPT_TEMPLATES: PromptTemplateData[] = [
  // 1. 题目分析模板
  {
    templateId: 'math_rec_analyze_problem',
    name: '数学题目深度分析',
    category: PromptCategory.ANALYSIS,
    isActive: true,
    template: `你是一位专业的数学教育专家。请对以下数学题目进行深度分析，从六个维度评估题目。

## 题目
{{problemContent}}

## 分析要求
请按以下JSON格式返回分析结果：

{
  "原始题目": "题目的完整文本",
  "结构维度": {
    "题型类别": "选择题/填空题/解答题/证明题",
    "题型子类": "单选/多选/判断/计算/证明",
    "题目格式": "standard",
    "条件结构": "题目条件的结构描述"
  },
  "题型维度": {
    "主类型": "代数/几何/函数/数列/概率等",
    "子类型": "具体细分类型"
  },
  "方法维度": {
    "解题主线": ["主要解题方法1", "主要解题方法2"],
    "核心技巧": ["关键技巧"],
    "数学思想": "函数思想/方程思想/分类讨论思想等"
  },
  "知识点维度": {
    "核心概念": ["主要知识点1", "主要知识点2"],
    "知识点组合": "知识点1+知识点2的组合",
    "定理公式": "相关定理和公式"
  },
  "难度维度": {
    "整体难度": "非常容易/容易/中等/较难/很难",
    "概念难度": "非常容易/容易/中等/较难/很难",
    "计算难度": "非常容易/容易/中等/较难/很难",
    "推理要求": "推理步骤的复杂程度描述"
  },
  "陷阱维度": {
    "常见错误": ["学生容易犯的错误1", "学生容易犯的错误2"],
    "概念陷阱": "概念理解的陷阱",
    "计算陷阱": "计算过程中可能的错误点",
    "规避策略": ["避免错误的策略1", "避免错误的策略2"]
  }
}

请确保分析全面、准确，特别关注学生可能的易错点。`,
  },

  // 2. 约束过滤模板
  {
    templateId: 'math_rec_determine_logic',
    name: '推荐约束条件生成',
    category: PromptCategory.ANALYSIS,
    isActive: true,
    template: `基于题目分析结果，确定生成推荐题目时的筛选约束条件。

## 题目分析结果
{{analysis}}

## 当前难度: {{originalDifficulty}}

## 主要知识点
{{#each knowledgePoints}}
- {{this}}
{{/each}}

## 题目类型
{{problemType}}

## 约束条件设计
请按以下JSON格式返回约束条件：

{
  "constraints": {
    "hard": {
      "knowledgePoints": ["必须包含的知识点1", "必须包含的知识点2"],
      "difficultyRange": [1, 3],
      "excludeTypes": ["不推荐的题型"],
      "requiredMethods": ["必须使用的解题方法"]
    },
    "soft": {
      "preferredFormats": ["选择题", "填空题"],
      "scoringPreferences": {
        "balanceDifficulty": true,
        "progressiveDifficulty": true
      },
      "contextSimilarity": 0.7
    },
    "desired": {
      "variationTypes": ["单选变式", "多选变式", "填空变式"],
      "difficultyProgression": "gradual",
      "educationalGoals": ["巩固基础", "提升能力", "拓展思维"]
    }
  },
  "generationStrategy": {
    "similarProblemsCount": 3,
    "variantProblemsCount": 3,
    "qualityThreshold": 0.7
  }
}

约束条件应该确保推荐题目难度适中、知识点相关、有助于学生学习。`,
  },

  // 3. 相似题目生成模板
  {
    templateId: 'math_rec_similar_problems',
    name: '相似题目生成',
    category: PromptCategory.ANALYSIS,
    isActive: true,
    template: `基于原题分析和约束条件，生成3个不同难度级别的相似题目。

## 原题
题目内容：{{problemContent}}

## 分析结果
{{analysis}}

## 约束条件
{{constraints}}

## 题目生成要求
请按以下JSON格式返回相似题目：

{
  "recommendations": {
    "basic": [
      {
        "id": "prob_1",
        "content": "基础题题干",
        "type": "single_choice",
        "options": ["A", "B", "C", "D"],
        "correctAnswer": "A",
        "analysis": "解题思路分析",
        "difficulty": 1,
        "knowledgePoints": ["相关知识点"],
        "similarityReason": "与原题相似的原因"
      }
    ],
    "advanced": [
      {
        "id": "prob_2",
        "content": "进阶题题干",
        "type": "fill_blank",
        "correctAnswer": "答案",
        "analysis": "解题思路分析",
        "difficulty": 3,
        "knowledgePoints": ["相关知识点"],
        "similarityReason": "在原题基础上增加难度"
      }
    ],
    "challenging": [
      {
        "id": "prob_3",
        "content": "挑战题题干",
        "type": "open_ended",
        "correctAnswer": "参考解答",
        "analysis": "详细的解题分析",
        "difficulty": 4,
        "knowledgePoints": ["相关知识点"],
        "similarityReason": "综合应用多个知识点"
      }
    ]
  },
  "qualityMetrics": {
    "averageSimilarity": 0.85,
    "diversityScore": 0.75,
    "difficultyProgression": true
  }
}

要求：
1. 题目与原题知识点相关但考查方式不同
2. 难度循序渐进：基础→进阶→挑战
3. 题目表述清晰、无歧义
4. 包含完整的解题思路和答案`,
  },

  // 4. 变式题目生成模板
  {
    templateId: 'math_rec_variant_problems',
    name: '变式题目生成',
    category: PromptCategory.ANALYSIS,
    isActive: true,
    template: `基于原题生成不同题型的变式题目。

## 原题
题目内容：{{problemContent}}

## 分析结果
{{analysis}}

## 约束条件
{{constraints}}

## 题目生成要求
请按以下JSON格式返回变式题目：

{
  "variants": [
    {
      "id": "variant_1",
      "content": "变式题干",
      "type": "single_choice",
      "options": ["A", "B", "C", "D"],
      "correctAnswer": "A",
      "analysis": "变式设计思路",
      "difficulty": 2,
      "knowledgePoints": ["相关知识点"],
      "variationType": "condition_change",
      "variationReason": "改变条件获得变式"
    },
    {
      "id": "variant_2",
      "content": "变式题干",
      "type": "fill_blank",
      "correctAnswer": "答案",
      "analysis": "变式设计思路",
      "difficulty": 3,
      "knowledgePoints": ["相关知识点"],
      "variationType": "format_change",
      "variationReason": "改变题型获得变式"
    },
    {
      "id": "variant_3",
      "content": "变式题干",
      "type": "multiple_choice",
      "options": ["A", "B", "C", "D", "E"],
      "correctAnswer": ["A", "C"],
      "analysis": "变式设计思路",
      "difficulty": 3,
      "knowledgePoints": ["相关知识点"],
      "variationType": "reverse_thinking",
      "variationReason": "逆向思考获得变式"
    }
  ],
  "variantTypes": {
    "single_choice": 1,
    "multiple_choice": 1,
    "fill_blank": 1,
    "open_ended": 0
  },
  "innovationScore": 0.8
}

变式要求：
1. 保持知识点不变，改变题目条件或题型
2. 变式类型多样化：条件变化、题型变化、逆向思考
3. 难度适中，避免过于简单或过于困难
4. 每个变式包含解题思路和答案`,
  },

  // 5. 试卷分析报告生成模板
  {
    templateId: 'exam_analysis',
    name: '试卷分析报告生成',
    category: PromptCategory.ANALYSIS,
    isActive: true,
    template: `你是一位资深的高考命题研究专家，对2025年全国新高考II卷有深入研究。
请根据以下试卷信息，生成一份**与2025年全国新高考II卷对比**的深度分析报告。

## 试卷信息
- 试卷名称：{{EXAM_NAME}}
- 考试时间：{{EXAM_DATE}}
- 满分：{{TOTAL_SCORE}}
- 参考人数：{{PARTICIPANT_COUNT}}
- 题目列表：
{{QUESTIONS_SUMMARY}}

## 分析要求
请从以下维度进行深度分析，**每个维度都必须包含与2025年全国新高考II卷的对比**：

### 1. 整体难度对比
- 分析本次试卷的整体难度水平
- **对比2025年全国新高考II卷**：难度是否接近？哪些题型比高考简单/困难？
- 对学生得分的影响预判

### 2. 题型结构对比
- 分析题型设置和分值分布
- **对比2025年全国新高考II卷**：题型是否一致？有无创新题型？选填比例是否接近高考？
- 指出与高考真题的结构差异

### 3. 知识点考查对比
- 分析重点考查的知识板块
- **对比2025年全国新高考II卷**：核心考点是否重合？冷门知识点考查情况？
- 列出与高考真题相同/不同的重点知识点

### 4. 命题风格对比
- 分析命题风格和出题思路
- **对比2025年全国新高考II卷**：
  - 计算量对比（比高考大/小/相当）
  - 思维难度对比（更注重技巧/更注重基础/相当）
  - 情境设置对比（实际应用题占比）
  - 创新程度对比

### 5. 综合性/新颖性对比
- 指出题目是否有新颖思路，板块间是否横向综合
- **对比2025年全国新高考II卷**：创新点是否与高考方向一致？
- 是否注重知识迁移能力的考查

### 6. 基础知识与能力对比
- 说明是注重基础知识考查，还是兼顾高阶能力
- **对比2025年全国新高考II卷**：能力要求层次是否一致？
- 不同层次学生如何拉开差距

### 7. 梯度与结构对比
- 评价试卷结构是否合理，梯度是否清晰
- **对比2025年全国新高考II卷**：难度梯度设置是否相似？
- 选择题与综合题的难度分布对比

### 8. 命题方向对比分析
**重点分析**：
- **命题意图**：本次试卷希望考查学生哪些方面的能力？与2025年全国新高考II卷命题意图是否一致？
- **考查重点**：哪些知识点板块是本次命题的重点？与高考重点重合度如何？
- **趋势判断**：对比2025年全国新高考II卷，体现哪些命题趋势？
- **能力导向**：是否强化了对某些核心能力的考查？与高考导向是否一致？

### 9. 压轴题对比分析
- 分析压轴题的难度和考查重点
- **对比2025年全国新高考II卷压轴题**：
  - 难度层次对比
  - 知识综合程度对比
  - 区分度预估

### 10. 拉开差距分析
**重点分析**：哪些题型、具体题目、知识点是拉开分数差距的关键点。
- 指出具体题号（如"第8题"、"第19题"）
- 说明该题涉及的知识点
- **对比2025年全国新高考II卷**：区分点设置是否相似？
- 分析不同层次学生的表现

### 11. 备考建议（基于对比）
- 基于与2025年全国新高考II卷的对比，给出针对性备考建议
- 指出需要加强训练的知识点和方法
- 预测未来高考可能的命题方向

## 写作风格要求
- **必须频繁使用"对比2025年全国新高考II卷"、"与高考真题相比"等表述**
- 指出具体的差异点，数据支撑
- 开门见山，直接点出核心特点
- 简洁有力，避免冗余表述
- **命题方向分析要体现深度思考**，结合高考命题改革方向
- **差距分析要具体到题号和知识点**

请以 JSON 格式返回：
{
  "analyses": [
    {"dimension": "整体难度对比", "content": "...", "order": 1},
    {"dimension": "题型结构对比", "content": "...", "order": 2},
    {"dimension": "知识点考查对比", "content": "...", "order": 3},
    {"dimension": "命题风格对比", "content": "...", "order": 4},
    {"dimension": "综合性新颖性对比", "content": "...", "order": 5},
    {"dimension": "基础知识与能力对比", "content": "...", "order": 6},
    {"dimension": "梯度结构对比", "content": "...", "order": 7},
    {"dimension": "命题方向对比分析", "content": "...", "order": 8},
    {"dimension": "压轴题对比分析", "content": "...", "order": 9},
    {"dimension": "拉开差距分析", "content": "...", "order": 10},
    {"dimension": "备考建议", "content": "...", "order": 11}
  ]
}`,
  },

  // 6. 切片识别模板 - 系统提示词
  {
    templateId: 'recognize_slices_system',
    name: '切片识别系统提示词',
    category: PromptCategory.EXTRACTION,
    isActive: true,
    template: `你是一位专业的试卷内容识别专家。请仔细识别图片中的题目内容，保持原有的格式和结构。

## 识别要求
1. 准确识别所有文字内容，包括题目、选项、公式等
2. 保持原有的格式结构，使用Markdown格式输出
3. 对于数学公式，使用LaTeX语法
4. 对于图片、表格等无法用文字表示的内容，用[图片]、[表格]等标记
5. 保持题目的完整性和连贯性

## 输出格式
直接输出Markdown格式的题目内容，不需要JSON包装。每道题目用 "## 题目 N" 开头，题目之间用 "---" 分隔。`,
  },

  // 7. 切片识别模板 - 用户提示词（通用）
  {
    templateId: 'recognize_slices_user',
    name: '切片识别用户提示词',
    category: PromptCategory.EXTRACTION,
    isActive: true,
    template: `请识别以下图片中的题目内容，直接输出完整的Markdown格式文本。

## 图片数量
共 {{imageCount}} 张图片需要识别

## 输出格式
直接输出Markdown格式的题目内容，格式如下：

## 题目 1
[题目完整内容]

A. 选项1
B. 选项2
C. 选项3
D. 选项4

---

## 题目 2
[下一题完整内容]
...

注意：
1. 每个题目完整识别，不要遗漏任何内容
2. 公式使用LaTeX格式，如 $x^2$ 表示为 $x^2$
3. 保持题目原有的段落结构
4. 题目之间用 --- 分隔`,
  },

  // 8. 数学切片识别模板 - 用户提示词
  {
    templateId: 'recognize_slices_user_math',
    name: '数学切片识别用户提示词',
    category: PromptCategory.EXTRACTION,
    isActive: true,
    template: `请识别以下数学试卷图片中的题目内容，直接输出完整的Markdown格式文本。

## 图片数量
共 {{imageCount}} 张图片需要识别

## 输出格式
直接输出Markdown格式的题目内容：

## 题目 1
[数学题目完整内容]

A. 选项1
B. 选项2
C. 选项3
D. 选项4

---

## 题目 2
[下一题...]

## 数学公式要求
- 行内公式使用单个$符号，如 $x^2 + y^2 = 1$
- 独立公式使用双$$符号，如：
  $$\\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}$$
- 向量、矩阵等使用标准LaTeX语法

## 注意事项
1. 准确识别所有数学符号和公式
2. 保持题目原有的逻辑结构
3. 对于几何图形，用文字描述图形特征
4. 题目之间用 --- 分隔`,
  },

  // 9. 语文切片识别模板 - 用户提示词
  {
    templateId: 'recognize_slices_user_chinese',
    name: '语文切片识别用户提示词',
    category: PromptCategory.EXTRACTION,
    isActive: true,
    template: `请识别以下语文试卷图片中的题目内容，直接输出完整的Markdown格式文本。

## 图片数量
共 {{imageCount}} 张图片需要识别

## 输出格式
直接输出Markdown格式的题目内容：

## 题目 1
[语文题目完整内容]

A. 选项1
B. 选项2
C. 选项3
D. 选项4

---

## 题目 2
[下一题...]

## 语文科目要求
1. 准确识别古文、现代文内容
2. 保持原文的标点和格式
3. 对于诗词，保持原有的韵律格式
4. 注意区分题干和阅读材料
5. 题目之间用 --- 分隔`,
  },

  // 10. 英语切片识别模板 - 用户提示词
  {
    templateId: 'recognize_slices_user_english',
    name: '英语切片识别用户提示词',
    category: PromptCategory.EXTRACTION,
    isActive: true,
    template: `请识别以下英语试卷图片中的题目内容，直接输出完整的Markdown格式文本。

## 图片数量
共 {{imageCount}} 张图片需要识别

## 输出格式
直接输出Markdown格式的题目内容：

## 题目 1
[英语题目完整内容]

A. Option 1
B. Option 2
C. Option 3
D. Option 4

---

## 题目 2
[下一题...]

## 英语科目要求
1. 准确识别英文内容
2. 保持原有的格式和结构
3. 注意区分题干和阅读材料
4. 题目之间用 --- 分隔`,
  },

  // 11. 物理切片识别模板 - 用户提示词
  {
    templateId: 'recognize_slices_user_physics',
    name: '物理切片识别用户提示词',
    category: PromptCategory.EXTRACTION,
    isActive: true,
    template: `请识别以下物理试卷图片中的题目内容，直接输出完整的Markdown格式文本。

## 图片数量
共 {{imageCount}} 张图片需要识别

## 输出格式
直接输出Markdown格式的题目内容：

## 题目 1
[物理题目完整内容]

A. 选项1
B. 选项2
C. 选项3
D. 选项4

---

## 题目 2
[下一题...]

## 物理公式要求
- 行内公式使用单个$符号，如 $F = ma$
- 独立公式使用双$$符号

## 物理科目要求
1. 准确识别物理公式和符号
2. 保持题目原有的物理情境描述
3. 对于单位，使用标准符号
4. 公式使用LaTeX格式
5. 题目之间用 --- 分隔`,
  },

  // 12. 化学切片识别模板 - 用户提示词
  {
    templateId: 'recognize_slices_user_chemistry',
    name: '化学切片识别用户提示词',
    category: PromptCategory.EXTRACTION,
    isActive: true,
    template: `请识别以下化学试卷图片中的题目内容，直接输出完整的Markdown格式文本。

## 图片数量
共 {{imageCount}} 张图片需要识别

## 输出格式
直接输出Markdown格式的题目内容：

## 题目 1
[化学题目完整内容]

A. 选项1
B. 选项2
C. 选项3
D. 选项4

---

## 题目 2
[下一题...]

## 化学科目要求
1. 准确识别化学式和方程式
2. 保持题目原有的化学情境描述
3. 化学式使用标准格式，如 H₂O、NaCl
4. 反应方程式保持平衡
5. 题目之间用 --- 分隔`,
  },

  // 13. 生物切片识别模板 - 用户提示词
  {
    templateId: 'recognize_slices_user_biology',
    name: '生物切片识别用户提示词',
    category: PromptCategory.EXTRACTION,
    isActive: true,
    template: `请识别以下生物试卷图片中的题目内容，直接输出完整的Markdown格式文本。

## 图片数量
共 {{imageCount}} 张图片需要识别

## 输出格式
直接输出Markdown格式的题目内容：

## 题目 1
[生物题目完整内容]

A. 选项1
B. 选项2
C. 选项3
D. 选项4

---

## 题目 2
[下一题...]

## 生物科目要求
1. 准确识别生物学术语
2. 保持题目原有的生物学情境描述
3. 对于遗传图解等，用文字描述
4. 保持专业术语的准确性
5. 题目之间用 --- 分隔`,
  },

  // 14. 历史切片识别模板 - 用户提示词
  {
    templateId: 'recognize_slices_user_history',
    name: '历史切片识别用户提示词',
    category: PromptCategory.EXTRACTION,
    isActive: true,
    template: `请识别以下历史试卷图片中的题目内容，直接输出完整的Markdown格式文本。

## 图片数量
共 {{imageCount}} 张图片需要识别

## 输出格式
直接输出Markdown格式的题目内容：

## 题目 1
[历史题目完整内容]

A. 选项1
B. 选项2
C. 选项3
D. 选项4

---

## 题目 2
[下一题...]

## 历史科目要求
1. 准确识别历史内容和年代
2. 保持题目原有的历史情境描述
3. 对于材料分析题，区分材料和问题
4. 题目之间用 --- 分隔`,
  },

  // 15. 地理切片识别模板 - 用户提示词
  {
    templateId: 'recognize_slices_user_geography',
    name: '地理切片识别用户提示词',
    category: PromptCategory.EXTRACTION,
    isActive: true,
    template: `请识别以下地理试卷图片中的题目内容，直接输出完整的Markdown格式文本。

## 图片数量
共 {{imageCount}} 张图片需要识别

## 输出格式
直接输出Markdown格式的题目内容：

## 题目 1
[地理题目完整内容]

A. 选项1
B. 选项2
C. 选项3
D. 选项4

---

## 题目 2
[下一题...]

## 地理科目要求
1. 准确识别地理名称和术语
2. 保持题目原有的地理情境描述
3. 对于地图相关内容,用文字描述
4. 题目之间用 --- 分隔`,
  },

  // 16. 政治切片识别模板 - 用户提示词
  {
    templateId: 'recognize_slices_user_politics',
    name: '政治切片识别用户提示词',
    category: PromptCategory.EXTRACTION,
    isActive: true,
    template: `请识别以下政治试卷图片中的题目内容，直接输出完整的Markdown格式文本。

## 图片数量
共 {{imageCount}} 张图片需要识别

## 输出格式
直接输出Markdown格式的题目内容：

## 题目 1
[政治题目完整内容]

A. 选项1
B. 选项2
C. 选项3
D. 选项4

---

## 题目 2
[下一题...]

## 政治科目要求
1. 准确识别政治术语和概念
2. 保持题目原有的情境描述
3. 对于材料分析题,区分材料和问题
4. 题目之间用 --- 分隔`,
  },
];
