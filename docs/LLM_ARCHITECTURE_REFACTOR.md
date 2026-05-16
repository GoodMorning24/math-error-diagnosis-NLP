# LLM 架构重构与统一管理方案 (LLM Architecture Refactor & Management Plan)

## 1. 现状分析 (Current Status)

目前项目中的 LLM 使用分散在各个 Service 中，配置主要依赖静态文件 `backend/src/config/llm.config.ts` 和硬编码的字符串。

### 1.1 现有使用场景 (Current Scenarios)

| 场景 (Scene) | 当前调用位置 | 当前模型源 | 说明 |
| :--- | :--- | :--- | :--- |
| **试题解析 (Parsing)** | `ExamService`, `BatchTaskProcessor` | `LLM_CONFIG.parsing` (Doubao) | PDF/Word 转结构化题目数据 |
| **图片识别 (OCR)** | `GradingService`, `ExamService` | `LLM_CONFIG.recognition` (Doubao) | 识别手写答题卡、题目切片 |
| **智能解题 (Solver)** | `ExamService` | `LLM_CONFIG.answering` (List) | 生成标准答案、解析步骤 |
| **智能阅卷 (Grading)** | `GradingProcessor` | 任务参数 / Default (DeepSeek) | 对学生答案进行评分和点评 |
| **学生画像 (Profile)** | `StudentAnalysisService` | `PROMPTS` 模板 (DeepSeek) | 生成学生能力画像、层级判定 |
| **错因诊断 (Diagnosis)** | `AnalysisEngineService` | `PROMPTS` 模板 (DeepSeek) | 分析错题根本原因 (Reasoning Chain) |
| **知识点挖掘 (Knowledge)**| `KnowledgePointService` | 硬编码 ('deepseek') | 知识点关联分析 |

### 1.2 痛点 (Pain Points)
1.  **配置静态化**：更换模型需要修改代码并重启服务，无法在运行时动态调整。
2.  **缺乏统一路由**：`LLMService` 充当了透传层，但没有智能路由（例如：当 DeepSeek 挂了自动切其它模型）。
3.  **Prompt 管理分散**：部分 Prompt 在 `prompts.config.ts`，部分可能散落在代码中（虽然已开始重构）。
4.  **无成本/监控**：无法知道每个场景消耗了多少 Token，哪个模型性价比最高。

---

## 2. 重构目标 (Refactor Goals)

构建一个 **"模型-场景-路由" (Model-Scene-Router)** 三层架构，并提供配套的管理接口。

1.  **模型层 (Model Layer)**: 纳管所有供应商 (Provider) 和具体模型 (Model Version)。
2.  **场景层 (Scene Layer)**: 定义业务场景 (如 `OCR_SPEED`, `REASONING_MATH`)，业务代码只引用场景，不引用模型。
3.  **路由层 (Router Layer)**: 动态配置 "场景 -> 模型" 的映射关系，支持后备机制 (Fallback)。

---

## 3. 数据库设计 (Database Schema)

我们需要两个核心集合来替代 `llm.config.ts`。

### 3.1 模型注册表 (`LLMProviderConfig`)
管理所有可用的模型及其凭证。

```typescript
// backend/src/modules/system/schemas/llm-provider-config.schema.ts

export enum LLMProviderType {
  DEEPSEEK = 'deepseek',
  OPENAI = 'openai',
  DOUBAO = 'doubao',
  QWEN = 'qwen',
  GEMINI = 'gemini'
}

@Schema()
export class LLMProviderConfig {
  @Prop({ required: true, unique: true })
  name: string; // 显示名称，如 "DeepSeek V3 (Main)"

  @Prop({ required: true, enum: LLMProviderType })
  provider: string; // 供应商代码

  @Prop({ required: true })
  model: string; // 模型代码 (API参数)，如 "deepseek-chat"

  @Prop()
  apiKey: string; // (加密存储)

  @Prop()
  baseUrl?: string; // 可选，用于代理

  @Prop({ type: Object, default: {} })
  parameters: {
    temperature?: number;
    maxTokens?: number;
    topP?: number;
  };

  @Prop({ default: true })
  isActive: boolean;
  
  @Prop({ default: 0 })
  costPer1kInput: number; // 成本估算
  
  @Prop({ default: 0 })
  costPer1kOutput: number;
}
```

### 3.2 场景路由表 (`LLMSceneRoute`)
定义业务场景与模型的绑定关系。

```typescript
// backend/src/modules/system/schemas/llm-scene-route.schema.ts

export enum LLMScene {
  OCR_HANDWRITING = 'ocr_handwriting', // 手写识别
  OCR_PRINT = 'ocr_print',             // 印刷体识别
  REASONING_STRONG = 'reasoning_strong', // 强推理 (解题、画像)
  REASONING_FAST = 'reasoning_fast',   // 快推理 (简单对话)
  PARSING_DOC = 'parsing_doc'          // 文档解析
}

@Schema()
export class LLMSceneRoute {
  @Prop({ required: true, unique: true, enum: LLMScene })
  scene: string;

  @Prop({ required: true })
  primaryProviderId: string; // 指向 LLMProviderConfig._id

  @Prop({ type: [String], default: [] })
  fallbackProviderIds: string[]; // 备选模型 ID 列表 (顺序优先)

  @Prop({ default: 10000 })
  timeoutMs: number; // 场景特定超时时间
  
  @Prop()
  systemPromptTemplateId?: string; // 默认绑定的系统提示词 ID
}
```

---

## 4. 后端重构方案 (Backend Refactor Plan)

### 4.1 新增 `SystemModule`
用于管理上述配置。
- `SystemController`: 提供 CRUD 接口给前端管理中心。
- `SystemService`: 负责读取配置，并提供缓存（Config 变更时刷新缓存）。

### 4.2 改造 `LLMService`
移除对 `LLM_CONFIG` 的依赖，改为依赖 `SystemService` (或 `ConfigService`)。

```typescript
// 伪代码示例
async execute(request: LLMRequest): Promise<any> {
    // 1. 确定场景 (request.scene 优先，否则根据 request.templateId 推断)
    const scene = request.scene || this.inferScene(request.templateId);
    
    // 2. 获取路由配置
    const route = await this.systemService.getLLMRoute(scene);
    
    // 3. 获取 Provider 实例
    const providerConfig = await this.systemService.getProviderConfig(route.primaryProviderId);
    
    // 4. 执行 (带 Fallback 逻辑)
    try {
        return await this.generateWithProvider(providerConfig, request);
    } catch (e) {
        if (route.fallbackProviderIds.length > 0) {
           // Try fallbacks...
        }
        throw e;
    }
}
```

### 4.3 迁移现有 Prompt
所有 Prompt 统一通过 `templateId` 管理，并在此次重构中明确每个 Template 归属的 `Scene`。

---

## 5. 前端管理中心设计 (Frontend Management Dashboard)

前端需要建立一个 **"AI 策略中心" (AI Strategy Center)**。

### 5.1 页面结构
1.  **模型池管理 (Model Pool)**
    *   列表展示：名称、供应商、状态、费率。
    *   操作：新增模型、编辑 API Key、连通性测试 (Ping)。
    *   *数据源*: `GET /api/system/llm-providers`

2.  **场景路由配置 (Scene Routing)**
    *   卡片式展示：
        *   **"手写识别 (OCR)"** -> 当前: Doubao Pro [下拉切换] -> 备选: DeepSeek-V [多选]
        *   **"难题攻克 (Reasoning)"** -> 当前: GPT-4o -> 备选: Claude 3.5
    *   操作：实时切换主模型，调整参数 (Temperature)。
    *   *数据源*: `GET /api/system/llm-routes`

3.  **Prompt 调试器 (Prompt Playground)**
    *   选择 Template ID (如 `MISTAKE_REASONING_CHAIN`)。
    *   自动填充 Mock 变量。
    *   选择临时模型运行，观察效果。
    *   保存优化后的 Prompt (如果将 Prompt 也存入数据库)。

### 5.2 交互流程
1.  用户在前端 "AI 策略中心" 将 "图片识别" 场景的主模型从 "Doubao" 切换为 "DeepSeek"。
2.  前端调用 `PATCH /api/system/llm-routes/ocr_handwriting` 更新 `primaryProviderId`。
3.  后端更新 DB，并发布事件清除 `LLMService` 的本地配置缓存。
4.  下一个 OCR 请求自动使用 DeepSeek。

---

## 6. 实施步骤 (Action Plan)

1.  **Phase 1: DB Schema & API (后端)**
    *   创建 `LLMProviderConfig` 和 `LLMSceneRoute` Schema。
    *   编写 Seed 脚本，将现有的 `llm.config.ts` 数据迁移入库。
    *   实现 `SystemController` 的 CRUD 接口。

2.  **Phase 2: Service Refactor (后端)**
    *   改造 `LLMService`，注入 `LLMSceneRoute` 模型。
    *   实现 `execute(scene)` 方法的动态路由逻辑。
    *   逐个替换各业务 Service 中的 `LLM_CONFIG` 调用。

3.  **Phase 3: Frontend Dashboard (前端)**
    *   开发 "AI 策略中心" 页面。
    *   对接后端管理接口。

---
**输出完毕。前端团队可直接参考第 5 节进行 UI 开发。**
