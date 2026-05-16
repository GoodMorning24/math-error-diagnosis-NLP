import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Model } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import {
  PromptTemplate,
  PromptTemplateDocument,
} from './schemas/llm-prompt-template.schema';
import {
  WorkflowContext,
  WorkflowDefinition,
  WorkflowStep,
} from './dto/recommendation.dto';
import { safeJsonParse } from '../../utils/safe-json-parser';

/**
 * Workflow Execution Service
 *
 * Orchestrates multi-step LLM workflows with:
 * - Dependency-based step execution (Kahn's algorithm for topological sort)
 * - Data passing between steps via outputKey pattern
 * - Template-based prompt rendering from MongoDB
 * - Error handling and partial output support
 */
@Injectable()
export class WorkflowExecutorService {
  private readonly logger = new Logger(WorkflowExecutorService.name);
  private readonly defaultProvider: string;
  private readonly defaultModel: string;

  constructor(
    @InjectModel(PromptTemplate.name)
    private promptTemplateModel: Model<PromptTemplateDocument>,
    private configService: ConfigService,
  ) {
    this.defaultProvider =
      this.configService.get<string>('MATH_REC_DEFAULT_PROVIDER') || 'doubao';
    this.defaultModel =
      this.configService.get<string>('MATH_REC_DEFAULT_MODEL') ||
      'doubao-seed-1-8-251228';
  }

  /**
   * Execute a complete workflow definition
   *
   * @param workflow - Workflow definition with steps
   * @param initialData - Initial input data
   * @param llmProvider - LLM provider to use for generate()
   * @returns Workflow context with all step outputs
   */
  async executeWorkflow(
    workflow: WorkflowDefinition,
    initialData: Record<string, any>,
    llmProvider: any,
  ): Promise<WorkflowContext> {
    const context: WorkflowContext = {
      data: { ...initialData },
      metadata: {
        startedAt: new Date(),
        completedSteps: [],
        errors: [],
      },
    };

    this.logger.log(
      `[Workflow] Starting workflow: ${workflow.name} (${workflow.intent})`,
    );
    this.logger.debug(
      `[Workflow] Initial data keys: ${Object.keys(initialData).join(', ')}`,
    );

    // Sort steps topologically based on dependencies
    const sortedSteps = this.topologicalSort(workflow.steps);

    this.logger.debug(
      `[Workflow] Execution order: ${sortedSteps.map((s) => s.step).join(' -> ')}`,
    );

    // Execute each step in order
    for (const stepDef of sortedSteps) {
      try {
        this.logger.log(`[Workflow] Executing step: ${stepDef.step}`);

        const result = await this.executeStep(stepDef, context, llmProvider);

        // Store result in context using outputKey path
        this.setNestedValue(context.data, stepDef.outputKey, result);

        context.metadata.completedSteps.push(stepDef.step);

        this.logger.debug(
          `[Workflow] Step ${stepDef.step} completed. Output stored at: ${stepDef.outputKey}`,
        );
      } catch (error) {
        const errorMsg = `[Workflow] Step ${stepDef.step} failed: ${error.message}`;
        this.logger.error(errorMsg);

        context.metadata.errors.push({
          step: stepDef.step,
          error: error.message,
          timestamp: new Date(),
        });

        // Continue execution for non-dependent steps
        // Note: In production, you might want to stop if a critical step fails
      }
    }

    const errorCount = context.metadata.errors.length;
    if (errorCount > 0) {
      this.logger.warn(
        `[Workflow] Completed with ${errorCount} errors. ${context.metadata.completedSteps.length}/${workflow.steps.length} steps successful.`,
      );
    } else {
      this.logger.log(
        `[Workflow] Completed successfully. All ${workflow.steps.length} steps executed.`,
      );
    }

    return context;
  }

  /**
   * Execute a single workflow step
   */
  private async executeStep(
    stepDef: WorkflowStep,
    context: WorkflowContext,
    llmProvider: any,
  ): Promise<any> {
    // Fetch prompt template from MongoDB
    const template = await this.promptTemplateModel.findOne({
      templateId: stepDef.prompt,
      isActive: true,
    });

    if (!template) {
      throw new NotFoundException(
        `Prompt template not found: ${stepDef.prompt}`,
      );
    }

    // Build input data map from context
    const inputData: Record<string, any> = {};
    for (const inputPath of stepDef.input) {
      const value = this.getNestedValue(context.data, inputPath);
      if (value === undefined) {
        this.logger.warn(
          `[Workflow] Input path not found in context: ${inputPath}`,
        );
      }
      inputData[inputPath.split('.').pop()] = value;
    }

    // Render prompt template with input data
    const renderedPrompt = this.renderTemplate(template.template, inputData);

    this.logger.debug(
      `[Workflow] Prompt rendered for ${stepDef.step}, length: ${renderedPrompt.length}`,
    );

    // Call LLM provider
    const model = stepDef.model || this.defaultModel;
    const response = await llmProvider.generate({
      prompt: renderedPrompt,
      systemPrompt: this.getSystemPrompt(stepDef.step),
      model,
      jsonMode: true,
      maxTokens: this.configService.get<number>('MATH_REC_MAX_TOKENS') || 8192,
    });

    // Parse JSON response
    const parsed = safeJsonParse<any>(response.content || '{}');

    if (!parsed) {
      throw new Error(
        `Failed to parse JSON response from step ${stepDef.step}`,
      );
    }

    return parsed;
  }

  /**
   * Get system prompt based on step type
   */
  private getSystemPrompt(step: string): string {
    const systemPrompts: Record<string, string> = {
      math_rec_analyze_problem:
        '你是一位专业的中国高中数学教师。请建立"题目指纹"，从四个维度分析题目：' +
        '1)知识点维度（数学概念、定理公式、知识点组合）' +
        '2)方法维度（解题主线、核心技巧、数学思想、关键转换）' +
        '3)结构维度（条件结构、问题结构、题型特征）' +
        '4)难度维度（计算复杂度、思维跳跃性、步骤长度）。' +
        '还要分析易错点和解题框架（题型识别、方法联想、解题步骤）。' +
        '所有数学公式必须使用LaTeX格式（用$$包围或单个$包围）。',
      math_rec_determine_logic:
        '你是一位专业的中国高中数学教师和课程设计专家。基于题目指纹分析，设计"相似度导向"的推荐策略。' +
        '目标是通过练习"类似题目"帮助学生实现"解一题会一类"。' +
        '确定哪些维度需要保持相似（通常是方法和结构），哪些维度可以变化（如条件、结论、数据）。' +
        '设计巩固题（高度相似）、提高题（方法迁移）、拓展题（举一反三）三个梯度。' +
        '所有数学公式必须使用LaTeX格式。',
      math_rec_difficulty:
        '你是一位专业的中国高中数学教师和命题专家。设计"举一反三"训练题组：' +
        '1)巩固题：方法和结构高度相似，熟练解法套路' +
        '2)提高题：核心方法相同，条件或结论变化，培养方法迁移能力' +
        '3)拓展题：核心思想相同，背景或综合度创新，培养举一反三能力' +
        '每道题要说明与原题在四维度上的相似度关系。' +
        '所有数学公式必须使用LaTeX格式。',
      math_rec_types:
        '你是一位专业的中国高中数学教师和命题专家。设计不同题型的变式（填空、单选、多选、解答），' +
        '关键是在题型变化下保持知识点和方法的核心相似度。' +
        '填空题考查计算准确度，单选题考查概念辨析，多选题考查知识综合，解答题考查完整过程。' +
        '选择题要标注errorType（如概念混淆、计算失误、思路偏差）。' +
        '每道题要说明相似度（保持的维度和题型特有变化）。' +
        '所有数学公式必须使用LaTeX格式。',
    };

    return (
      systemPrompts[step] ||
      '你是一位专业的中国高中数学教师。请基于题目相似度四维度（知识点、方法、结构、难度）设计推荐题目，帮助学生实现"解一题会一类"。所有数学公式必须使用LaTeX格式。'
    );
  }

  /**
   * Render template with variable substitution
   */
  private renderTemplate(
    template: string,
    variables: Record<string, any>,
  ): string {
    let rendered = template;

    for (const [key, value] of Object.entries(variables)) {
      const placeholder = `{{${key}}}`;
      let replacement = value;

      // Handle objects/arrays - convert to JSON string
      if (typeof value === 'object') {
        replacement = JSON.stringify(value, null, 2);
      } else if (value === undefined || value === null) {
        replacement = '';
      } else {
        replacement = String(value);
      }

      rendered = rendered.replace(new RegExp(placeholder, 'g'), replacement);
    }

    return rendered;
  }

  /**
   * Topological sort using Kahn's algorithm
   */
  private topologicalSort(steps: WorkflowStep[]): WorkflowStep[] {
    // Build adjacency list and in-degree map
    const stepMap = new Map<string, WorkflowStep>();
    const inDegree = new Map<string, number>();
    const adjList = new Map<string, string[]>();

    // Initialize
    for (const step of steps) {
      stepMap.set(step.step, step);
      inDegree.set(step.step, 0);
      adjList.set(step.step, []);
    }

    // Build graph
    for (const step of steps) {
      if (step.dependsOn) {
        for (const dep of step.dependsOn) {
          adjList.get(dep)?.push(step.step);
          inDegree.set(step.step, (inDegree.get(step.step) || 0) + 1);
        }
      }
    }

    // Kahn's algorithm
    const sorted: WorkflowStep[] = [];
    const queue: string[] = [];

    // Find nodes with zero in-degree
    for (const [step, degree] of inDegree.entries()) {
      if (degree === 0) {
        queue.push(step);
      }
    }

    while (queue.length > 0) {
      const current = queue.shift()!;
      sorted.push(stepMap.get(current)!);

      // Reduce in-degree for neighbors
      for (const neighbor of adjList.get(current) || []) {
        inDegree.set(neighbor, inDegree.get(neighbor)! - 1);
        if (inDegree.get(neighbor) === 0) {
          queue.push(neighbor);
        }
      }
    }

    // Check for cycles
    if (sorted.length !== steps.length) {
      throw new Error('Workflow contains circular dependencies');
    }

    return sorted;
  }

  /**
   * Get nested value from object using dot notation
   */
  private getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((current, key) => {
      return current?.[key];
    }, obj);
  }

  /**
   * Set nested value in object using dot notation
   */
  private setNestedValue(obj: any, path: string, value: any): void {
    const keys = path.split('.');
    const lastKey = keys.pop()!;
    const target = keys.reduce((current, key) => {
      if (!current[key]) {
        current[key] = {};
      }
      return current[key];
    }, obj);

    target[lastKey] = value;
  }

  /**
   * Get prompt template by ID
   */
  async getPromptTemplate(templateId: string): Promise<PromptTemplate | null> {
    return this.promptTemplateModel.findOne({
      templateId,
      isActive: true,
    });
  }

  /**
   * List all active prompt templates
   */
  async listPromptTemplates(): Promise<PromptTemplate[]> {
    return this.promptTemplateModel.find({ isActive: true }).sort({
      category: 1,
      name: 1,
    });
  }
}
