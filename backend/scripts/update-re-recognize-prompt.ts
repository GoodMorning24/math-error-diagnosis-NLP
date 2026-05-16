import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { LLMConfigService } from '../src/modules/llm/llm-config.service';
import { PromptCategory } from '../src/modules/llm/schemas/llm-prompt-template.schema';

/**
 * Script to update the re_recognize_question prompt template in the database
 * Run with: npm run update-re-recognize-prompt
 */

const UPDATED_PROMPT = `
这是一道单独的题目切片。
请识别题目内容。

【LaTeX 公式格式要求 - 关键！】

在 JSON 字符串中输出 LaTeX 公式时，每个反斜杠必须写成两个反斜杠。

1. **核心规则**：
   - LaTeX 命令用反斜杠开头，如 \\frac、\\sin、\\le
   - 在 JSON 字符串中，反斜杠需要转义，所以每个反斜杠写成两个：\\\\frac、\\\\sin、\\\\le
   - 简单记忆：所有 LaTeX 命令前的 \\ 都要写成 \\\\
   - 不要使用 unicode 数学符号（如 ≤、≥、•），必须用 LaTeX

2. **正确示例对照**：

   常见命令          →  在 JSON 中写法
   ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   \\frac{a}{b}     →  \\\\frac{a}{b}
   \\{a_n\\}          →  \\\\{a_n\\\\}
   \\begin{cases}    →  \\\\begin{cases}
   \\end{cases}      →  \\\\end{cases}
   \\le              →  \\\\le
   \\ge              →  \\\\ge
   \\neq             →  \\\\neq
   \\times           →  \\\\times
   \\div             →  \\\\div
   \\pi              →  \\\\pi
   \\sin             →  \\\\sin
   \\cos             →  \\\\cos
   \\lim             →  \\\\lim
   \\to              →  \\\\to
   \\infty           →  \\\\infty

3. **常见错误**：
   ❌ 错误: "$\\\\\\\\\\\\{a_n\\\\\\\\\\\\}$" (四个反斜杠，过度转义)
   ❌ 错误: "$\\{a_n\\}$" (没有转义，JSON 解析会失败)
   ✅ 正确: "$\\\\{a_n\\\\}$" (两个反斜杠)

   ❌ 错误: "$\\\\\\\\\\\\begin{cases}...\\\\\\\\\\\\end{cases}$" (四个反斜杠)
   ✅ 正确: "$\\\\\\begin{cases}...\\\\\\end{cases}$" (两个反斜杠)

4. **完整题目示例**：

   示例 1 - 填空题：
   {
     "question": {
       "type": "fill",
       "content": "已知数列$\\\\{a_n\\\\}$满足$a_1=1$，$a_{n+1}=\\\\\\begin{cases}a_n+1, & n\\\\\\text{为奇数} \\\\\\\\2a_n+1, & n\\\\\\text{为偶数}\\\\\\end{cases}$，则$a_2=$______。（2分）",
       "maxScore": 5
     }
   }

   示例 2 - 选择题：
   {
     "question": {
       "type": "choice",
       "content": "计算：$\\\\\\lim_{x \\\\\\to 0} \\\\\\\\frac{\\\\\\sin x}{x} =$ (    )\\\\\\nA. 0\\\\\\nB. 1\\\\\\nC. -1\\\\\\nD. \\\\\\\\frac{1}{2}",
       "maxScore": 5
     }
   }

   示例 3 - 解答题：
   {
     "question": {
       "type": "essay",
       "content": "设函数$f(x)=\\\\\\\\frac{1}{3}x^3-\\\\\\\\frac{1}{2}x^2-2x$。（1）求$f(x)$的单调区间；（2）求$f(x)$的极值。（12分）",
       "maxScore": 12
     }
   }

【提取字段】
1. 类型 (type): choice, multiple_choice, fill, essay。
2. 内容 (content): 题目描述 + 选项（如有），选项用 \\\\n 分隔。
3. 分值 (maxScore): 默认5-15分。

⚠️ **重要提示**：
- 所有 LaTeX 命令前的反斜杠都写成两个反斜杠 \\\\
- 不要使用三个或四个反斜杠！
- 不要使用 unicode 数学符号（如 ≤、≥、•），必须用 LaTeX
- 请仅返回 JSON，不要包含 markdown 标记
`;

async function updatePrompt() {
  const app = await NestFactory.createApplicationContext(AppModule);
  const llmConfigService = app.get(LLMConfigService);

  try {
    // Check if template exists in database
    const existingTemplate = await llmConfigService.getTemplateById('re_recognize_question');

    if (existingTemplate) {
      console.log('Found existing template in database, updating...');
      await llmConfigService.updateTemplate((existingTemplate as any)._id.toString(), {
        template: UPDATED_PROMPT,
      });
      console.log('✅ Template updated successfully in database');
    } else {
      console.log('Template not found in database, creating new...');
      await llmConfigService.createTemplate({
        templateId: 're_recognize_question',
        name: '重新识别题目',
        category: PromptCategory.EXTRACTION,
        template: UPDATED_PROMPT,
        isActive: true,
        description: '重新识别题目（修复LaTeX转义问题）',
      });
      console.log('✅ Template created successfully in database');
    }

    // Verify the update
    const verified = await llmConfigService.getTemplateById('re_recognize_question');
    console.log('\n✅ Verification: Template content length:', verified.template.length);
    console.log('✅ First 200 chars:', verified.template.substring(0, 200) + '...');
  } catch (error) {
    console.error('❌ Error updating prompt:', error);
    process.exit(1);
  } finally {
    await app.close();
  }
}

updatePrompt();
