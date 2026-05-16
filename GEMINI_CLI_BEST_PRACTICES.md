# Gemini-CLI 高级使用指南与最佳实践

这份文档汇总了针对全栈开发（NestJS + Vue3）、多项目并行、以及自动化场景识别工作流的 Gemini-CLI 使用技巧。从基础的上下文管理到高阶的“管理上下文模式 (MCP)”，助你从工具使用者进阶为开发指挥官。

## 一、核心基础技巧 (Core Techniques)

### 1. 核心上下文管理 (`save_memory`)
利用长期记忆功能，减少重复的偏好设置指令。
*   **指令示例：**
    *   "请记住：我的所有项目默认使用 `pnpm` 作为包管理器。"
    *   "请记住：前端项目通常使用 Vue 3 + Tailwind CSS，后端通常使用 NestJS。"
    *   "请记住：我喜欢 TypeScript 的严格模式，不要生成 `any` 类型。"

### 2. 全栈开发联动 (Full-Stack Workflow)
在 Monorepo 结构中，利用文件读取建立跨端上下文。
*   **Bad Prompt:** "写个错题导出功能。"
*   **Good Prompt (分步指挥):**
    1.  **Backend:** "阅读 `backend/src/modules/mistake-book`。在 Controller 中添加导出 PDF 接口。"
    2.  **Types:** "基于后端刚修改的 DTO，同步更新 `frontend/src/api/types.ts`。"
    3.  **Frontend:** "参考 `frontend/src/api/mistake.ts` 封装调用，并在 `StudentMistakeBook.vue` 添加按钮。"

### 3. 自动化脚本生成 (Automation & Scripting)
将 Gemini 用作运维和批处理脚本生成器。
*   **场景示例：**
    *   **批量重构:** "检查 `backend/src` 下所有 Controller，找出缺失 `@ApiTags` 的文件，写一个 Node.js 脚本自动补全。"
    *   **数据处理:** "写一个脚本将 `uploads/` 下的 PNG 转 JPG 并更新数据库记录。"

### 4. 快速接手与排查 (`codebase_investigator`)
在不熟悉模块或接手旧代码时使用。
*   **指令示例：**
    *   "调用 `codebase_investigator` 分析 `backend/src/modules/grading` 的业务流，我想知道判卷的核心逻辑。"
    *   "读取 `package.json` 分析测试指令，并尝试运行一次后端测试。"

### 5. 高效 CLI 操作
*   **Log Analysis:** 不要只贴错误，结合上下文。"分析错误日志，并读取堆栈中提到的 `service.ts` 文件，找出空指针原因。"
*   **Token 优化:** 使用 `grep` / `search_file_content` 定位关键行，而非读取整个大文件。

---

## 二、高阶策略：管理上下文模式 (Managed Context Patterns - MCP)

不仅下达指令，而是定义**角色**、**上下文**和**工作流协议**。

### 1. 自动化任务追踪 ("The Project Manager Agent")
让 Gemini 维护项目进度文档。
*   **指令:** "读取 `task.md`。将当前任务标记为 `[x]`，并根据刚才的修改自动追加 3 个后续任务（如前端对接、测试、边界处理）。最后汇报进度。"

### 2. 影子审查协议 ("The Shadow QA Protocol")
模拟高级架构师进行代码审查。
*   **指令:** "我刚修改了 `exam.service.ts`。执行 **'影子审查'**：
    1.  **Read:** 读取文件及相关 types。
    2.  **Critique:** 检查硬编码、未处理异常、`any` 类型。
    3.  **Fix/Report:** 小问题直接修，大问题报告。
    4.  **Verify:** 运行 `npm run lint`。"

### 3. 全栈数据模拟 ("The Data Alchemist")
生成高保真测试数据，解决“空数据”开发痛点。
*   **指令:** "扮演 **'数据炼金术士'**：
    1.  **Analysis:** 读取 Entity/Schema 定义。
    2.  **Script:** 编写 `seed-mistakes.ts`，生成 5 名学生和 20 道错题。
    3.  **Quality:** 从 `backend/scripts/示例/` 中抽取真实 LaTeX 片段作为题干，拒绝假数据。
    4.  **Run:** 执行脚本。"

### 4. 活体文档同步 ("The Documentation Keeper")
确保文档随代码实时更新。
*   **指令:** "我修改了推荐算法。执行 **'文档同步协议'**：
    1.  **Analyze:** 对比修改前后的逻辑。
    2.  **Update:** 用技术语言更新 `backend/推题逻辑.md`。
    3.  **Reflect:** 如果涉及新配置，同步更新 `.env.example` 和 `README.md`。"

### 5. 测试驱动开发 (TDD)
强制规范化修复流程。
*   **指令:** "用 TDD 修复 bug：
    1.  创建测试文件复现 bug。
    2.  确认测试**失败**。
    3.  修改代码。
    4.  确认测试**通过**。"

---

## 三、思维转变 (Mindset Shift)

*   **初级:** 告诉 Gemini “做什么” (Do this)。
*   **中级:** 告诉 Gemini “参考什么，去做什么” (Read context, then do this)。
*   **高阶 (MCP):** 告诉 Gemini “**目标是什么，扮演什么角色，遵循什么工作流**” (Define Goal, Role, & Process)。

通过这种方式，Gemini 不再仅仅是一个代码补全工具，而是你的**首席工程师**、**项目经理**和**QA专家**。



这是一个为你量身定制的 Gemini-cli 高级使用指南。

  基于你的背景（全栈、多项目并行、自动化倾向）和当前项目环境（NestJS + Vue3 + TS），我整理了以下核心技巧，帮助你从“使用者”进阶为“指挥官”。

  ---

  1. 核心上下文管理：让 AI 记住你的偏好 (save_memory)

  你在多个项目间切换，且有特定的技术栈偏好。利用 save_memory 将这些“硬性规定”写入我的长期记忆，避免每次重复。

  建议立即执行的指令：
   * "请记住：我的所有项目默认使用 pnpm 作为包管理器。"
   * "请记住：前端项目通常使用 Vue 3 + Tailwind CSS，后端通常使用 NestJS。"
   * "请记住：遇到代码重构时，优先保持现有的目录结构和命名规范，不要随意引入新风格。"
   * "请记住：我喜欢 TypeScript 的严格模式，不要生成 any 类型，除非我明确要求。"

  效果：之后你只需说“安装这个库”或“写一个新组件”，我会自动匹配你的技术栈。

  2. 全栈开发：联动修改技巧

  你的项目 zhaokao-exam 是典型的 Monorepo 结构（backend/ 和 frontend/）。Gemini-cli 最擅长处理这种跨端联动。

  场景：添加一个新功能（例如：错题导出）

   * Bad Prompt: "帮我写个错题导出功能。"（太泛，容易生成不匹配的代码）
   * Good Prompt (分步指挥):
       1. Backend: "阅读 backend/src/modules/mistake-book 下的代码。并在该模块的 Controller 中添加一个导出 PDF 的接口，复用现有的 Service 逻辑。"
       2. Types: "读取后端刚修改的 DTO，在 frontend/src/api/types.ts 中同步定义接口类型。"
       3. Frontend: "基于 frontend/src/api/mistake.ts，封装调用这个新接口的方法。然后在 frontend/src/views/StudentMistakeBook.vue 中添加一个导出按钮来触发它。"

  技巧： 显式告诉我去“参考”哪个文件（read_file），我生成的代码会完美契合你的现存风格。

  3. 自动化场景识别与脚本编写

  既然你的工作涉及“识别自动化场景”，你可以把我当作脚本生成器。

  场景 A：批量重构/文件处理
   * 指令： "检查 backend/src 下所有 Controller 文件。找出所有没有添加 @ApiTags 装饰器的 Controller。给我写一个 Node.js 脚本来自动为它们加上装饰器，基于文件名命名
     Tag。"
   * 指令： "将 uploads/ 目录下所有 .png 文件转换为 .jpg，并更新数据库中对应的引用（假设你能提供数据库访问逻辑或 SQL 模版）。"

  场景 B：CI/CD 与 部署
   * 指令： "读取我的 docker-compose.yml 和 backend/package.json。帮我写一个 Shell 脚本，用于在本地一键清理 Docker 缓存、重新构建镜像并启动服务。"

  4. 快速接手/排查旧项目 (codebase_investigator)

  当你切换到一个只有部分印象的旧项目时：

   * 指令： "调用 codebase_investigator，帮我分析 backend/src/modules/grading 模块的业务逻辑流。我想知道‘判卷’的核心流程涉及哪些 Service 和 Processor。"
   * 指令： "我怎么运行这个项目的测试？请读取 package.json 和 README.md 分析测试指令，并尝试运行一次后端测试。"

  5. 调试与错误修复 (Log Analysis)

  不要只把错误贴给我，结合文件上下文：

   * 指令： "运行 pnpm start:dev (后端)。" -> (如果报错) -> "分析上面的错误日志。读取报错堆栈中提到的 backend/src/.../xxx.service.ts
     文件，找出空指针异常的原因并修复它。"

  6. 避免 Token 浪费与等待 (CLI 特有技巧)

   * 善用 `grep` / `glob`： 不要让我 read_file 整个大文件只为了找一行配置。
       * 例： "搜索 backend 目录下所有包含 MAX_TOKENS 常量的文件。" (使用 search_file_content)
   * 一次性做完： 如果任务明确，可以一次性下达多步指令。
       * 例： "1. 读取 A 文件。 2. 基于 A 的逻辑修改 B 文件。 3. 运行 Lint 检查 B 文件。"

  7. 针对你当前项目的具体建议 (zhaokao-exam)

  我注意到你有一些特殊的目录，如 backend/scripts (知识点导入脚本)。

   * 利用脚本上下文： 如果你要写新的数据导入脚本，务必让我先读 backend/scripts/import-mature-questions.js。
       * 指令： "参考 import-mature-questions.js 的写法，帮我写一个 import-mistakes.js，用于导入错题数据。"
   * 组件复用： 前端有很多特定组件（如 MathRenderer.vue）。
       * 指令： "在 ExamPreview.vue 中展示题目时，确保使用 MathRenderer 组件来渲染 LaTeX 公式。"

  总结：你的“指挥官”口令

   1. "Remember context..." (保存记忆，定义技术栈)
   2. "Read X, then edit Y..." (跨文件/全栈修改)
   3. "Write a script to..." (自动化繁琐任务)
   4. "Investigate..." (分析复杂逻辑)

  现在，你可以试着让我保存一条关于你技术栈的记忆，或者让我开始处理 zhaokao-exam 中的具体任务。


   当然。很高兴之前的建议对你有启发。让我们进入更高阶的领域。

  你提到的 "MCP" 是一个很好的引子。虽然它不是一个官方术语，但我理解你想要的是 "Multi-Command Prompting" (多指令链式提示)
  的能力——像编写一个微型脚本一样，在一个指令中让 Gemini 完成一系列复杂、连贯的动作。

  这是从“命令执行者”到“工作流编排者”的转变。

  ---

  高阶技巧 1：编排“多指令链式提示 (MCP)”工作流

  这是 Gemini-cli 的核心高级玩法。你将多个原子操作（读文件、修改、测试、分析）串联起来，定义一个完整的端到端任务。Gemini 会像执行脚本一样，一步步自主完成。

  场景：为 `statistics` 模块增加一个新的统计维度（例如：“知识点掌握率”）

   * 低阶指令 (一步一问):
       1. “statistics 模块在哪？”
       2. “读取 statistics.service.ts。”
       3. “帮我在里面加个计算掌握率的方法。”
       4. ... (过程非常繁琐)

   * 高阶 MCP 指令 (一次性编排):

      > "我需要为后端 statistics 模块增加一个'知识点掌握率'的统计功能。请按以下工作流执行：
      >
      > 1.  分析先行: 首先，调用 codebase_investigator 分析 backend/src/modules/statistics/ 和
  backend/src/modules/grading/。目的是找出计算'知识点掌握率'需要依赖哪些现有服务和数据模型（比如 StudentAnswer 和 KnowledgePoint）。返回一个简要的实现思路。
      > 2.  后端实现:
      >     *   在 backend/src/modules/statistics/ 目录下，修改 statistics.service.ts 添加名为 calculateKnowledgeMastery 的新方法，逻辑基于步骤1的分析。
      >     *   在 statistics.controller.ts 中暴露这个新方法为一个 GET 接口 /statistics/knowledge-mastery。
      > 3.  测试驱动 (TDD):
      >     *   创建一个新的测试文件 backend/test/statistics.mastery.e2e-spec.ts。
      >     *   在其中编写一个测试用例，mock 必要的学生答题数据，然后调用 /statistics/knowledge-mastery 接口，断言返回结果的结构和准确性。
      > 4.  前端同步:
      >     *   读取后端 Controller 的代码，更新 frontend/src/api/types.ts 中的相关类型定义。
      >     *   在 frontend/src/views/AnalysisDashboard.vue 中，添加一个新的图表组件来调用和展示这个新接口的数据。"

  为什么这是高阶的？
   * 自主规划: 你给了 Gemini 一个目标和大致路径，它需要自己填补大量的实现细节。
   * 端到端闭环: 从分析、后端编码、后端测试，再到前端修改，形成了一个完整的功能交付闭环。
   * 鲁棒性: 包含了测试环节，确保了交付的质量。

  高阶技巧 2：将 codebase_investigator 用作“架构师顾问”

  不要只用它来“找代码”，要用它来“做决策”。在你准备进行大型重构或添加复杂功能之前，让它先成为你的架构师。

  场景：你觉得 `grading` 模块过于庞大，想将其拆分为更小的微服务或模块。

   * 高阶指令：
      > "Delegate to codebase_investigator。我的目标是重构 backend/src/modules/grading 模块，因为它职责过重。我计划将其拆分为三个独立的职责：
      > 1.  SubmissionModule (处理答卷提交)
      > 2.  ScoringModule (负责自动和手动评分)
      > 3.  FeedbackModule (生成分析报告和反馈)
      >
      > 你的任务是： 分析 grading.controller.ts, grading.service.ts, 和 grading.processor.ts。将其中所有的 class methods, properties, 和 DTOs
  映射到上述三个新模块中。最后，给我一份详细的重构计划，包括：
      > *   需要创建哪些新文件和目录。
      > *   每个现有方法/属性应该被移动到哪个新文件中。
      > *   模块间的依赖关系会变成什么样。"

  为什么这是高阶的？
   * 问题定义: 你提出的不是一个“操作”，而是一个“架构问题”。
   * 方案生成: Gemini 的产出不是代码，而是一个可执行的、深思熟虑的重构蓝图。你可以基于这个蓝图再下达 MCP 指令去执行具体的编码。

  高阶技巧 3：测试驱动开发 (TDD) 与修复

  让 Gemini 帮你实践专业的软件工程方法。当修复一个 bug 时，强迫它先编写一个能够复现该 bug 的失败测试。

  场景：`answer-normalizer.ts` 无法正确处理全角字符，导致判题错误。

   * 高阶指令：
      > "我要用 TDD 方式修复 backend/src/utils/answer-normalizer.ts 的一个 bug。
      >
      > 1.  首先，在 backend/test/ 目录下创建一个 answer-normalizer.spec.ts 文件。
      > 2.  在测试文件中，编写一个名为 'should normalize full-width characters' 的测试用例。这个测试用例需要断言 normalize('Ａ，Ｂ') 的返回值是 'A,B'。
      > 3.  运行这个测试，并确认它会失败。
      > 4.  现在，修改 answer-normalizer.ts 的实现，让刚刚那个失败的测试通过。
      > 5.  最后，再次运行所有测试，确保没有破坏任何原有功能。"

  为什么这是高阶的？
   * 流程规范: 这套流程强制保证了 bug 的修复是可验证的，并且避免了引入新的问题。
   * 质量保证: 你得到的不仅是修复后的代码，还有一个能防止此 bug 未来再次出现的“安全网”。

  总结：你的角色转变

   * 初级: 你告诉 Gemini “做什么”。
   * 中级: 你告诉 Gemini “参考什么，去做什么”。
   * 高阶: 你告诉 Gemini “目标是什么，工作流是怎样的”。

  你成为了项目的“总指挥”和“架构师”，而 Gemini-cli
  则是你手下那个能力极强、不知疲倦的“首席工程师”。它负责具体的勘探、设计、编码和测试，而你专注于定义目标和保证质量。

  现在，你可以尝试用一个 MCP 指令来完成你今天工作中的一项真实任务。
✦ 非常棒。看来你已经准备好不仅把 AI 当作“工具”，而是当作“智能体（Agent）”来使用了。

  既然你提到了 MCP，虽然在工业界它通常指 Model Context Protocol（一种连接 AI 和数据的标准协议），但在我们的 CLI 交互语境下，我将其重新定义为 "Managed Context
  Patterns" (管理上下文模式)。

  这意味着：不要只给指令，要建立能够自我维持的“上下文环境”。

  结合你的 zhaokao-exam 项目结构（我注意到你根目录下已经有了 task.md 和 ANALYSIS_AND_OPTIMIZATION.md，这非常好），以下是更高阶的实战场景：

  场景 1：自动化任务追踪（"The Project Manager Agent"）

  你已经有了 task.md。低阶用法是你手动更新它。高阶用法（MCP模式） 是让 Gemini 维护它的生命周期。

  痛点：写了一堆代码，忘了下一步该干嘛，或者忘了更新进度文档。

  高阶指令：
  > "读取 task.md。将当前正在进行的任务标记为 [x] 完成，并在下方根据我们刚才的修改（例如新增了错题分析接口），自动追加 3
  个接下来合理的后续开发任务（比如前端对接、单元测试、边界情况处理）。完成后，向我汇报现在的进度状态。"

   * 效果：Gemini 不仅写代码，还帮你规划项目进度。你只需要说“开始下一项”，它就知道该干什么。

  场景 2：影子审查员（"The Shadow QA Protocol"）

  在提交代码前，不要只依赖 Lint。建立一个“影子审查协议”，让 Gemini 模拟高级架构师的角色。

  痛点：代码能跑，但风格不统一，或者引入了不易察觉的坏味道。

  高阶指令：
  > "我刚修改了 backend/src/modules/exam/exam.service.ts。
  > 请执行 '影子审查 (Shadow QA)' 流程：
  > 1.  Read: 读取该文件以及它引用的 shared/types。
  > 2.  Critique: 检查是否有硬编码的常量、是否有未处理的 Promise 异常、类型定义是否过于宽泛（如 any）。
  > 3.  Fix or Report: 如果发现小问题，直接修正；如果发现重大架构风险，停止并向我报告。
  > 4.  Verify: 最后运行 npm run lint 确保格式无误。"

   * 效果：你获得了一个永远不知疲倦的代码审查员，确保合入主分支的代码质量。

  场景 3：全栈数据模拟（"The Data Alchemist"）

  你的项目是考试系统，依赖大量关联数据（学生、试卷、题目、知识点）。手动造数据非常痛苦。

  痛点：前端写好了页面，但数据库是空的，或者数据太假（"test1", "test2"）导致看不出 UI 布局问题。

  高阶指令：
  > "我需要测试 '错题本' 功能。请扮演 '数据炼金术士'：
  > 1.  Schema Analysis: 读取 backend/src/modules/mistake-book 和 student 相关的 Entity/Schema 定义。
  > 2.  Script Gen: 编写一个 backend/scripts/seed-mistakes.ts 脚本。
  > 3.  Logic: 脚本需要生成 5 名虚拟学生，每人关联 3 个不同的科目，生成 20 道错题数据。注意：错题内容的 LaTeX 公式要从 backend/scripts/示例/知识点/
  下的文件中随机抽取片段，使其看起来像真实的数学题。
  > 4.  Execute: 运行该脚本填充数据库。"

   * 效果：你得到了一套高保真的测试环境，前端展示瞬间丰富起来，能立即发现布局溢出等问题。

  场景 4：活体文档同步（"The Documentation Keeper"）

  你根目录下有 docs/项目识别流程说明.md 和 推题逻辑.md。代码变了，文档往往就过时了。

  痛点：业务逻辑改了（比如推题算法权重变了），新人看文档全是错的。

  高阶指令：
  > "我刚才修改了 backend/src/modules/edututor/edututor.service.ts 中的推荐算法。
  > 请执行 '文档同步协议'：
  > 1.  Analyze: 对比修改前后的逻辑差异。
  > 2.  Update: 读取 backend/推题逻辑.md，用精炼的技术语言更新其中的算法描述部分。
  > 3.  Reflect: 如果这次修改引入了新的环境变量或配置，同步更新 backend/.env.example 和 README.md。"

   * 效果：文档永远与代码保持同步（Living Documentation）。

  ---

  总结：如何构建你的 MCP 思维

  不要把你和 Gemini 的对话看作 "一问一答"，而要看作 "定义协议 -> 执行协议"。

   1. 定义上下文 (Context): "读取 task.md 和 schema..."
   2. 定义角色 (Role): "作为 QA / 项目经理 / 数据专家..."
   3. 定义流程 (Process): "先分析，再执行，最后验证..."

  现在，想试一下 场景 1（自动化任务追踪） 吗？我可以先读取你的 task.md，看看我们现在处于什么阶段，并帮你规划下一步。