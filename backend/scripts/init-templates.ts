/**
 * LLM Prompt Templates Initialization Script
 * 参考现有种子脚本实现，确保必要的提示词模板存在
 * 运行方式: pnpm run init-templates (在 package.json scripts 中已注册)
 */
import mongoose from 'mongoose';
import * as dotenv from 'dotenv';

// Load environment variables from .env
dotenv.config();

const TEMPLATES = [
  {
    templateId: 'math_rec_analyze_problem',
    name: '数学题目深度分析',
    category: 'ANALYSIS',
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

请确保分析全面、准确，特别关注学生可能的易错点。`
  },
  {
    templateId: 'math_rec_determine_logic',
    name: '推荐约束条件生成',
    category: 'ANALYSIS',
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

约束条件应该确保推荐题目难度适中、知识点相关、有助于学生学习。`
  },
  {
    templateId: 'math_rec_similar_problems',
    name: '相似题目生成',
    category: 'ANALYSIS',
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
4. 包含完整的解题思路和答案`
  },
  {
    templateId: 'math_rec_variant_problems',
    name: '变式题目生成',
    category: 'ANALYSIS',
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
4. 每个变式包含解题思路和答案`
  },
  // 切片识别模板 - 系统提示词
  {
    templateId: 'recognize_slices_system',
    name: '切片识别系统提示词',
    category: 'EXTRACTION',
    isActive: true,
    template: `你是一位专业的试卷内容识别专家。请仔细识别图片中的题目内容，保持原有的格式和结构。

## 识别要求
1. 准确识别所有文字内容，包括题目、选项、公式等
2. 保持原有的格式结构，使用Markdown格式输出
3. 对于数学公式，使用LaTeX语法
4. 对于图片、表格等无法用文字表示的内容，用[图片]、[表格]等标记
5. 保持题目的完整性和连贯性

## 输出格式
直接输出Markdown格式的题目内容，不需要JSON包装。每道题目用 "## 题目 N" 开头，题目之间用 "---" 分隔。`
  },
  // 切片识别模板 - 用户提示词（通用）
  {
    templateId: 'recognize_slices_user',
    name: '切片识别用户提示词',
    category: 'EXTRACTION',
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
4. 题目之间用 --- 分隔`
  },
  // 数学切片识别模板
  {
    templateId: 'recognize_slices_user_math',
    name: '数学切片识别用户提示词',
    category: 'EXTRACTION',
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
4. 题目之间用 --- 分隔`
  },
  // 语文切片识别模板
  {
    templateId: 'recognize_slices_user_chinese',
    name: '语文切片识别用户提示词',
    category: 'EXTRACTION',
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
5. 题目之间用 --- 分隔`
  },
  // 英语切片识别模板
  {
    templateId: 'recognize_slices_user_english',
    name: '英语切片识别用户提示词',
    category: 'EXTRACTION',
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
4. 题目之间用 --- 分隔`
  },
  // 物理切片识别模板
  {
    templateId: 'recognize_slices_user_physics',
    name: '物理切片识别用户提示词',
    category: 'EXTRACTION',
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
5. 题目之间用 --- 分隔`
  },
  // 化学切片识别模板
  {
    templateId: 'recognize_slices_user_chemistry',
    name: '化学切片识别用户提示词',
    category: 'EXTRACTION',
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
5. 题目之间用 --- 分隔`
  },
  // 生物切片识别模板
  {
    templateId: 'recognize_slices_user_biology',
    name: '生物切片识别用户提示词',
    category: 'EXTRACTION',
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
5. 题目之间用 --- 分隔`
  },
  // 历史切片识别模板
  {
    templateId: 'recognize_slices_user_history',
    name: '历史切片识别用户提示词',
    category: 'EXTRACTION',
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
4. 题目之间用 --- 分隔`
  },
  // 地理切片识别模板
  {
    templateId: 'recognize_slices_user_geography',
    name: '地理切片识别用户提示词',
    category: 'EXTRACTION',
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
4. 题目之间用 --- 分隔`
  },
  // 解题模板（含陷阱分析）
  {
    templateId: 'solve_question',
    name: 'AI解题与陷阱分析',
    category: 'ANALYSIS',
    isActive: true,
    template: `你是一位高中数学老师。请完成以下两项任务：

## 题目
{{CONTENT}}

## 题目类型
{{TYPE}}

## 任务一：解题

请解答这道题，按以下格式输出：

【解题过程】
<详细的解题步骤，包括公式推导和计算过程>

【答案】
<最终答案。若为选择题只输出选项字母，若为多选题输出所有正确选项字母(如ABD)，若为填空题输出数值或表达式，若为解答题输出完整结论>

## 任务二：陷阱分析

**仅当题目类型为 choice 或 multiple_choice 时才需要完成此任务。**

分析每个**错误选项**设置的陷阱，按以下格式：

【陷阱分析】
A: <陷阱类型> - <为什么这个选项是错的，学生会因为什么原因选它>
B: <陷阱类型> - <为什么这个选项是错的，学生会因为什么原因选它>
...

陷阱类型只能是以下三种之一：
- 强逻辑陷阱：有明确的错误路径，如符号搞反、公式用错、忘记除以2等
- 模糊干扰项：属于常见错误范围，但没有精确的计算路径，如数值相近的混淆项
- 凑数随机项：为了凑齐选项而硬编的数字，无数学逻辑

注意事项：
1. 正确选项不分析，只分析错误选项
2. 每个错误选项都要给出陷阱类型和具体描述
3. 如果题目类型不是choice或multiple_choice，不需要输出【陷阱分析】部分`
  },
  // 政治切片识别模板
  {
    templateId: 'recognize_slices_user_politics',
    name: '政治切片识别用户提示词',
    category: 'EXTRACTION',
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
4. 题目之间用 --- 分隔`
  }
];

async function initTemplates() {
  try {
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/ai_voice_system';
    console.log('连接到 MongoDB...');
    await mongoose.connect(mongoUri);
    console.log('MongoDB 连接成功');

    const PromptTemplate = mongoose.model('PromptTemplate', new mongoose.Schema({
      templateId: { type: String, required: true, unique: true },
      name: { type: String, required: true },
      category: {
        type: String,
        required: true,
        enum: ['EXTRACTION', 'ANALYSIS']
      },
      isActive: { type: Boolean, default: true },
      template: { type: String, required: true },
      variables: [{ type: [String] }],
      defaultProvider: { type: String },
      description: String,
    }));

    console.log('开始初始化提示词模板...');

    for (const template of TEMPLATES) {
      const existing = await PromptTemplate.findOne({ templateId: template.templateId });

      if (!existing) {
        await PromptTemplate.create(template);
        console.log(`✓ 创建模板: ${template.templateId} - ${template.name}`);
      } else {
        console.log(`  模板已存在: ${template.templateId}`);
        // 更新模板内容（如果需要）
        await PromptTemplate.updateOne(
          { templateId: template.templateId },
          { $set: { template: template.template, isActive: template.isActive } }
        );
        console.log(`  更新模板: ${template.templateId}`);
      }
    }

    console.log(`模板初始化完成！共处理 ${TEMPLATES.length} 个模板`);
    process.exit(0);
  } catch (error) {
    console.error('初始化失败:', error);
    process.exit(1);
  }
}

// 执行初始化
initTemplates();
