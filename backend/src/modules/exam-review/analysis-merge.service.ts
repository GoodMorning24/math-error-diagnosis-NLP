import { Injectable, Logger } from '@nestjs/common';
import { LLMService } from '../llm/llm.service';
import { safeJsonParse } from '../../utils/safe-json-parser';
import {
  ReviewProviderAnalysis,
  ReviewAnalysisItem,
  MergedAnalysisItem,
} from '../../shared/types/exam-review';

/**
 * 分析合并服务
 * 并行调用多个 LLM 进行试卷分析，并合并结果以提高可靠性
 */
@Injectable()
export class AnalysisMergeService {
  private readonly logger = new Logger(AnalysisMergeService.name);

  // 分析配置：使用 deepseek 和 doubao 进行双模型分析
  private readonly ANALYSIS_PROVIDERS = [
    { provider: 'deepseek', model: 'deepseek-chat' },
    { provider: 'doubao', model: 'doubao-seed-1-8-251228' },
  ] as const;

  constructor(private llmService: LLMService) {}

  /**
   * 并行调用多个 LLM 进行分析
   * @param markdown 试卷内容的 Markdown 文本
   * @param subject 科目
   * @param examName 试卷名称
   * @returns 两个模型的分析结果
   */
  async parallelAnalyze(
    markdown: string,
    subject: string,
    examName: string,
  ): Promise<{
    model1Result: ReviewProviderAnalysis | null;
    model2Result: ReviewProviderAnalysis | null;
  }> {
    this.logger.log(`Starting parallel analysis for ${examName} (${subject})`);

    // 构建提示词
    const prompt = this.buildAnalysisPrompt(markdown, subject, examName);

    // 并行调用两个模型
    const promises = this.ANALYSIS_PROVIDERS.map(async (config) => {
      try {
        const startTime = Date.now();
        const result = await this.llmService.generate(config.provider, {
          model: config.model,
          prompt,
          systemPrompt: `你是一位资深的高考命题研究专家，对2025年全国新高考II卷有深入研究。
你擅长将模拟试卷与高考真题进行对比分析，能够精准指出：
1. 难度差异和得分影响
2. 题型结构的异同
3. 知识点考查的重合度
4. 命题风格的差异
5. 备考方向的建议

请开启深度思考模式，**确保每个分析维度都包含与2025年全国新高考II卷的对比**。
分析要有理有据，对比要具体明确。

请以 JSON 格式返回分析结果，格式如下：
{
  "analyses": [
    { "dimension": "维度名称（需包含'对比'字样）", "content": "分析内容（必须包含高考对比）", "order": 1 }
  ]
}`,
          jsonMode: true,
        });

        const duration = Date.now() - startTime;

        // 解析返回的 JSON
        const parsed = safeJsonParse<any>(result.content);
        const analyses = this.parseAnalysisItems(parsed);

        return {
          provider: config.provider,
          model: config.model,
          analyzedAt: new Date(),
          analyses,
          rawResponse: result,
          duration,
        } as ReviewProviderAnalysis;
      } catch (error) {
        this.logger.error(
          `${config.provider} analysis failed: ${error.message}`,
        );
        return null;
      }
    });

    const results = await Promise.all(promises);

    return {
      model1Result: results[0],
      model2Result: results[1],
    };
  }

  /**
   * 合并两个模型的分析结果
   * @param model1 第一个模型的分析结果
   * @param model2 第二个模型的分析结果
   * @returns 合并后的分析结果和置信度分数
   */
  mergeAnalyses(
    model1: ReviewProviderAnalysis | null,
    model2: ReviewProviderAnalysis | null,
  ): {
    mergedItems: MergedAnalysisItem[];
    confidenceScore: number;
  } {
    // 如果只有一个模型成功，使用该模型结果
    if (!model1 && !model2) {
      return {
        mergedItems: this.getDefaultMergedAnalysis(),
        confidenceScore: 0,
      };
    }

    if (!model1) {
      return {
        mergedItems: model2!.analyses.map((item) => ({
          type: 'unique' as const,
          order: item.order,
          dimension: item.dimension,
          content: item.content,
          confidence: 0.5,
          metadata: {
            mergeReason: '仅有一个模型返回结果',
          },
        })),
        confidenceScore: 0.5,
      };
    }

    if (!model2) {
      return {
        mergedItems: model1.analyses.map((item) => ({
          type: 'unique' as const,
          order: item.order,
          dimension: item.dimension,
          content: item.content,
          confidence: 0.5,
          metadata: {
            mergeReason: '仅有一个模型返回结果',
          },
        })),
        confidenceScore: 0.5,
      };
    }

    // 两个模型都成功，进行相似度计算和合并
    const similarityMatrix = this.computeSimilarityMatrix(
      model1.analyses,
      model2.analyses,
    );

    const mergedItems: MergedAnalysisItem[] = [];
    const usedIndices1 = new Set<number>();
    const usedIndices2 = new Set<number>();

    // 第一轮：处理高相似度的配对（共识）
    for (let i = 0; i < model1.analyses.length; i++) {
      if (usedIndices1.has(i)) continue;

      for (let j = 0; j < model2.analyses.length; j++) {
        if (usedIndices2.has(j)) continue;

        const similarity = similarityMatrix[i][j];
        if (similarity >= 0.7) {
          // 高相似度，认为是共识
          mergedItems.push({
            type: 'consensus',
            order: Math.min(model1.analyses[i].order, model2.analyses[j].order),
            dimension: model1.analyses[i].dimension,
            content: this.mergeContent(
              model1.analyses[i].content,
              model2.analyses[j].content,
            ),
            confidence: similarity,
            metadata: {
              similarityScore: similarity,
              mergeReason: '两个模型高度一致',
            },
          });
          usedIndices1.add(i);
          usedIndices2.add(j);
          break;
        }
      }
    }

    // 第二轮：处理中等相似度的配对（冲突）
    for (let i = 0; i < model1.analyses.length; i++) {
      if (usedIndices1.has(i)) continue;

      for (let j = 0; j < model2.analyses.length; j++) {
        if (usedIndices2.has(j)) continue;

        const similarity = similarityMatrix[i][j];
        if (similarity >= 0.3 && similarity < 0.7) {
          // 中等相似度，认为是部分冲突
          mergedItems.push({
            type: 'conflict',
            order: Math.min(model1.analyses[i].order, model2.analyses[j].order),
            dimension: model1.analyses[i].dimension,
            model1Content: model1.analyses[i].content,
            model2Content: model2.analyses[j].content,
            confidence: similarity,
            metadata: {
              similarityScore: similarity,
              mergeReason: '两个模型观点部分一致',
            },
          });
          usedIndices1.add(i);
          usedIndices2.add(j);
          break;
        }
      }
    }

    // 第三轮：处理未配对的项目（独特）
    for (let i = 0; i < model1.analyses.length; i++) {
      if (!usedIndices1.has(i)) {
        mergedItems.push({
          type: 'unique',
          order: model1.analyses[i].order,
          dimension: model1.analyses[i].dimension,
          content: model1.analyses[i].content,
          confidence: 0.4,
          metadata: {
            mergeReason: '仅模型1提供此维度',
          },
        });
      }
    }

    for (let j = 0; j < model2.analyses.length; j++) {
      if (!usedIndices2.has(j)) {
        mergedItems.push({
          type: 'unique',
          order: model2.analyses[j].order,
          dimension: model2.analyses[j].dimension,
          content: model2.analyses[j].content,
          confidence: 0.4,
          metadata: {
            mergeReason: '仅模型2提供此维度',
          },
        });
      }
    }

    // 按顺序排序
    mergedItems.sort((a, b) => a.order - b.order);

    // 计算整体置信度
    const confidenceScore = this.calculateConfidenceScore(mergedItems);

    return { mergedItems, confidenceScore };
  }

  /**
   * 计算两组分析项之间的相似度矩阵
   * @param items1 第一组分析项
   * @param items2 第二组分析项
   * @returns 相似度矩阵，matrix[i][j] 表示 items1[i] 和 items2[j] 的相似度
   */
  computeSimilarityMatrix(
    items1: ReviewAnalysisItem[],
    items2: ReviewAnalysisItem[],
  ): number[][] {
    const matrix: number[][] = [];

    for (let i = 0; i < items1.length; i++) {
      matrix[i] = [];
      for (let j = 0; j < items2.length; j++) {
        matrix[i][j] = this.calculateSimilarity(items1[i], items2[j]);
      }
    }

    return matrix;
  }

  /**
   * 计算两个分析项之间的相似度（使用 Jaccard 相似度）
   * @param item1 第一个分析项
   * @param item2 第二个分析项
   * @returns 相似度分数 [0, 1]
   */
  calculateSimilarity(
    item1: ReviewAnalysisItem,
    item2: ReviewAnalysisItem,
  ): number {
    // 维度名称的权重
    const dimensionWeight = 0.3;
    // 内容的权重
    const contentWeight = 0.7;

    // 计算维度名称的相似度
    const dimensionSimilarity = this.jaccardSimilarity(
      this.tokenize(item1.dimension),
      this.tokenize(item2.dimension),
    );

    // 计算内容的相似度
    const contentSimilarity = this.jaccardSimilarity(
      this.tokenize(item1.content),
      this.tokenize(item2.content),
    );

    return (
      dimensionWeight * dimensionSimilarity + contentWeight * contentSimilarity
    );
  }

  /**
   * 计算 Jaccard 相似度
   * @param set1 第一个词集
   * @param set2 第二个词集
   * @returns Jaccard 相似度系数
   */
  private jaccardSimilarity(set1: Set<string>, set2: Set<string>): number {
    const intersection = new Set(Array.from(set1).filter((x) => set2.has(x)));
    const union = new Set([...Array.from(set1), ...Array.from(set2)]);

    if (union.size === 0) return 0;
    return intersection.size / union.size;
  }

  /**
   * 将文本分词为词集
   * @param text 输入文本
   * @returns 词集
   */
  private tokenize(text: string): Set<string> {
    // 简单的分词：按非单词字符分割，过滤掉短词和停用词
    const stopwords = new Set([
      '的',
      '了',
      '在',
      '是',
      '我',
      '有',
      '和',
      '就',
      '不',
      '人',
      '都',
      '一',
      '一个',
      '上',
      '也',
      '很',
      '到',
      '说',
      '要',
      '去',
      '你',
      '会',
      '着',
      '没有',
      '看',
      '好',
      '自己',
      '这',
      'the',
      'a',
      'an',
      'and',
      'or',
      'but',
      'in',
      'on',
      'at',
      'to',
      'for',
      'of',
      'with',
      'by',
      'from',
    ]);

    const words = text
      .toLowerCase()
      .split(/[^a-zA-Z0-9\u4e00-\u9fa5]+/)
      .filter((word) => word.length >= 2 && !stopwords.has(word));

    return new Set(words);
  }

  /**
   * 合并两个内容
   * @param content1 第一个内容
   * @param content2 第二个内容
   * @returns 合并后的内容
   */
  private mergeContent(content1: string, content2: string): string {
    // 如果内容高度相似，选择更长的那个
    if (content1 === content2) {
      return content1;
    }

    // 简单策略：选择更长的内容，然后添加另一个内容的关键信息
    if (content1.length > content2.length) {
      return content1;
    } else {
      return content2;
    }
  }

  /**
   * 计算整体置信度分数
   * @param mergedItems 合并后的分析项
   * @returns 置信度分数 [0, 1]
   */
  calculateConfidenceScore(mergedItems: MergedAnalysisItem[]): number {
    if (mergedItems.length === 0) return 0;

    // 计算平均置信度
    const avgConfidence =
      mergedItems.reduce((sum, item) => sum + item.confidence, 0) /
      mergedItems.length;

    // 考虑共识项的比例
    const consensusCount = mergedItems.filter(
      (item) => item.type === 'consensus',
    ).length;
    const consensusRatio = consensusCount / mergedItems.length;

    // 综合置信度 = 平均置信度 * 0.6 + 共识比例 * 0.4
    return avgConfidence * 0.6 + consensusRatio * 0.4;
  }

  /**
   * 构建分析提示词
   * @param markdown 试卷内容
   * @param subject 科目
   * @param examName 试卷名称
   * @returns 提示词
   */
  private buildAnalysisPrompt(
    markdown: string,
    subject: string,
    examName: string,
  ): string {
    return `你是一位资深的高考命题研究专家，对2025年全国新高考II卷有深入研究。请分析以下${subject}试卷《${examName}》的内容，并**重点与2025年全国新高考II卷进行对比分析**。

## 试卷内容
${markdown}

## 分析要求
请从以下维度进行深入分析，**每个维度都必须包含与2025年全国新高考II卷的对比**：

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

### 5. 解题方法对比
- 分析主要解题方法和技巧要求
- **对比2025年全国新高考II卷**：通性通法的考查是否一致？特殊技巧要求如何？
- 指出需要补充训练的解题方法

### 6. 压轴题对比分析
- 分析压轴题的难度和考查重点
- **对比2025年全国新高考II卷压轴题**：
  - 难度层次对比
  - 知识综合程度对比
  - 区分度预估

### 7. 备考建议（基于对比）
- 基于与2025年全国新高考II卷的对比，给出针对性备考建议
- 指出需要加强训练的知识点和方法
- 预测未来高考可能的命题方向

### 8. 拉开差距的关键点
- 指出具体哪些题目、哪些知识点是拉开分数差距的关键
- **对比2025年全国新高考II卷**：区分点设置是否相似？

## 写作风格要求
- **必须频繁使用"对比2025年全国新高考II卷"、"与高考真题相比"等表述**
- 指出具体的差异点，如"本题考查的XX知识点，在2025年全国新高考II卷中以YY形式出现"
- 简洁有力，数据支撑
- 给出明确的对比结论

## 输出格式
请返回 JSON 格式的分析结果：
{
  "analyses": [
    {
      "dimension": "维度名称（如：整体难度对比）",
      "content": "详细的分析内容，**必须包含与2025年全国新高考II卷的对比**，不少于150字",
      "order": 序号（从1开始）
    }
  ]
}`;
  }

  /**
   * 解析分析项
   * @param parsed LLM 返回的解析结果
   * @returns 分析项数组
   */
  private parseAnalysisItems(parsed: any): ReviewAnalysisItem[] {
    if (!parsed || !parsed.analyses || !Array.isArray(parsed.analyses)) {
      this.logger.warn('LLM returned invalid format, using default analysis');
      return this.getDefaultAnalysis();
    }

    return parsed.analyses.map((item: any, index: number) => ({
      dimension: item.dimension || `分析维度 ${index + 1}`,
      content: item.content || '暂无分析内容',
      order: item.order || index + 1,
    }));
  }

  /**
   * 获取默认分析内容
   * @returns 默认分析项数组
   */
  private getDefaultAnalysis(): ReviewAnalysisItem[] {
    return [
      {
        dimension: '整体难度',
        content: '试卷整体难度适中，既考查基础知识，也兼顾综合能力。',
        order: 1,
      },
      {
        dimension: '题型特点',
        content: '题型设置合理，各题型分布均衡，符合考试要求。',
        order: 2,
      },
      {
        dimension: '知识点考查',
        content: '覆盖了主要知识点，重点突出，难点集中。',
        order: 3,
      },
    ];
  }

  /**
   * 获取默认的合并分析结果
   * @returns 默认合并分析项数组
   */
  private getDefaultMergedAnalysis(): MergedAnalysisItem[] {
    return this.getDefaultAnalysis().map((item) => ({
      type: 'unique' as const,
      order: item.order,
      dimension: item.dimension,
      content: item.content,
      confidence: 0.3,
      metadata: {
        mergeReason: '使用默认分析内容',
      },
    }));
  }
}
