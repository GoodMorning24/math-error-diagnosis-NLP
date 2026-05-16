# Prompt 模板调用映射文档

本文档说明所有21个提示词模板的用途、前后端调用位置，便于统一核对和调试。

## 模板说明

| 类别 | templateId | 用途说明 | 前端页面 | 后端服务 |
|------|-----------|---------|---------|---------|
| 提取类 | `recognize_slices_system` | OCR识别系统提示，定义AI为高中数学老师的角色 | 无（内部调用） | `LLMService.execute()` |
| 提取类 | `recognize_slices_user` | 切片OCR识别用户提示，识别图片中的数学题目 | `ImageQuestionCreate.vue` | `ExamService.recognizeQuestionSlices()` |
| 提取类 | `re_recognize_question` | 重新识别单个题目切片（修正识别错误） | `ExamPreviewPage.vue` | `ExamService.reRecognizeQuestion()` |
| 提取类 | `parse_text_system` | 文本解析系统提示 | 无（内部调用） | `LLMService.execute()` |
| 提取类 | `parse_text_user` | 将试卷文本拆分为单个题目 | 无（内部调用） | `ExamService.parseTextWithLLM()` |
| 提取类 | `recognize_student_answers` | 识别整张答题卡的所有作答 | `StudentAnswerUpload.vue` | `GradingService` |
| 提取类 | `recognize_choice_group` | 识别选择题组的作答 | `StudentAnswerUpload.vue` | `GradingService` |
| 提取类 | `recognize_fill_group` | 识别填空题组的作答 | `StudentAnswerUpload.vue` | `GradingService` |
| 提取类 | `recognize_fill_in_blank` | 识别单道填空题的作答 | `StudentAnswerUpload.vue` | `GradingService` |
| 提取类 | `recognize_essay` | 识别解答题的作答 | `StudentAnswerUpload.vue` | `GradingService` |
| 提取类 | `recognize_essay_group` | 识别解答题组的作答 | `StudentAnswerUpload.vue` | `GradingService` |
| 提取类 | `recognize_score` | 识别老师手写的打分 | `StudentAnswerUpload.vue` | `GradingService` |
| 提取类 | `parse_word_atlas` | 解析Word文档中的知识梳理和题目 | `QuestionBank.vue` | `QuestionBankService` |
| 提取类 | `extract_atlas_summary` | 提取知识梳理部分 | `QuestionBank.vue` | `QuestionBankService` |
| 提取类 | `extract_atlas_questions` | 提取题目部分 | `QuestionBank.vue` | `QuestionBankService` |
| 提取类 | `stream_atlas_parser` | 流式解析Word文档 | `QuestionBank.vue` | `QuestionBankService` |
| 分析类 | `solve_question` | 生成标准答案和解析 | `ExamPreviewPage.vue`, `Grading.vue` | `ExamService.solveQuestionStream()`, `ExamService.solveQuestion()` |
| 分析类 | `batch_answer_questions` | 批量生成多道题目的答案 | `ExamManagement.vue` | `ExamService.batchAnswerQuestions()` |
| 分析类 | `grading_instruction` | 评分指导模板 | `Grading.vue` | `GradingService.gradeAnswer()` |
| 分析类 | `initial_profile_generation` | 生成学生初始能力画像 | `StudentStrategyDashboard.vue` | `StudentAnalysisService.generateProfile()` |
| 分析类 | `mistake_reasoning_chain` | 分析学生错误根本原因 | `StudentMistakeBook.vue` | `StudentAnalysisService.analyzeMistakeChain()` |

---

## 详细调用说明

### 1. 题目识别类（OCR相关）

#### recognize_slices_system / recognize_slices_user
- **作用**: 将试卷图片切片识别为结构化的题目数据
- **变量**: 无
- **调用位置**:
  - 前端: `ImageQuestionCreate.vue` - 手动切题功能
  - 后端: `ExamService.recognizeQuestionSlices()` → `LLMService.execute('recognize_slices_user', {})`
- **数据流**:
  ```
  前端上传图片切片 → ExamService → LLMService →
  getRenderedTemplate('recognize_slices_user') →
  LLM Provider (doubao) → 返回题目JSON
  ```

#### re_recognize_question
- **作用**: 重新识别单个题目（修正OCR错误）
- **变量**: 无
- **调用位置**:
  - 前端: `ExamPreviewPage.vue` - 点击"重新识别"按钮
  - 后端: `ExamService.reRecognizeQuestion()`
- **数据流**:
  ```
  前端点击重新识别 → ExamService.reRecognizeQuestion() →
  getRenderedTemplate('re_recognize_question') →
  LLM Provider (doubao) → 返回修正后的题目数据
  ```

### 2. 文本解析类

#### parse_text_system / parse_text_user
- **作用**: 将纯文本试卷内容拆分为结构化题目
- **变量**: `{{TEXT}}` - 试卷纯文本内容
- **调用位置**:
  - 后端: `ExamService.parseTextWithLLM()` - PDF/Word转文本后调用
- **数据流**:
  ```
  PDF/Word解析 → 提取文本 → parseTextWithLLM() →
  getRenderedTemplate('parse_text_user', {TEXT}) →
  LLM Provider (doubao) → 返回题目列表
  ```

### 3. 学生答案识别类

#### recognize_student_answers
- **作用**: 识别整张答题卡的所有作答
- **变量**: `{{COUNT}}`, `{{QUESTIONS_JSON}}`
- **调用位置**:
  - 前端: `StudentAnswerUpload.vue` - 上传答题卡图片
  - 后端: `GradingService` 批量识别入口
- **数据流**:
  ```
  上传答题卡图片 → GradingService →
  getRenderedTemplate('recognize_student_answers', {COUNT, QUESTIONS_JSON}) →
  LLM Provider (doubao) → 返回所有答案
  ```

#### recognize_choice_group / recognize_fill_group / recognize_essay_group
- **作用**: 按题型组识别学生答案
- **变量**: `{{QUESTION_NUMBERS}}` - 题号列表
- **调用位置**:
  - 前端: `StudentAnswerUpload.vue` - 按区域上传
  - 后端: `GradingService` 按题型处理
- **数据流**:
  ```
  选择区域上传 → GradingService →
  getRenderedTemplate('recognize_choice_group', {QUESTION_NUMBERS}) →
  返回选择题答案数组
  ```

### 4. 标准答案生成类

#### solve_question
- **作用**: 生成题目的标准答案和详细解析
- **变量**: `{{CONTENT}}` - 题目内容
- **调用位置**:
  - 前端:
    - `ExamPreviewPage.vue` - 点击"生成答案"按钮
    - `Grading.vue` - 评分前生成标准答案
  - 后端:
    - `ExamService.solveQuestionStream()` - 流式生成（前端实时显示）
    - `ExamService.solveQuestion()` - 批量生成（多个模型对比）
- **数据流**:
  ```
  前端请求生成答案 → ExamService.solveQuestionStream() →
  getRenderedTemplate('solve_question', {CONTENT}) →
  LLM Provider (deepseek/qwen/doubao) → 流式返回解析过程
  ```

#### batch_answer_questions
- **作用**: 批量生成多道题目的答案
- **变量**: `{{CONTENT}}`, `{{TYPE}}`
- **调用位置**:
  - 前端: `ExamManagement.vue` - 批量操作
  - 后端: `ExamService.batchAnswerQuestions()`
- **数据流**:
  ```
  选择多道题目 → ExamService.batchAnswerQuestions() →
  并行调用 getRenderedTemplate('batch_answer_questions') →
  LLM Provider → 返回答案数组
  ```

### 5. 评分类

#### grading_instruction
- **作用**: 评分指导模板，告诉AI如何打分
- **变量**: `{{QUESTION_CONTENT}}`, `{{STANDARD_ANSWER}}`, `{{MAX_SCORE}}`, `{{STUDENT_ANSWER}}`
- **调用位置**:
  - 前端: `Grading.vue` - 点击"开始评分"
  - 后端: `GradingService.gradeAnswer()`
- **数据流**:
  ```
  选择学生答案 → GradingService.gradeAnswer() →
  getRenderedTemplate('grading_instruction', {QUESTION_CONTENT, STANDARD_ANSWER, MAX_SCORE, STUDENT_ANSWER}) →
  LLM Provider (deepseek) → 返回分数和评语
  ```

### 6. 学生画像分析类

#### initial_profile_generation
- **作用**: 生成学生初始能力画像（层级、维度、强弱项）
- **变量**: `{{SCORE_DISTRIBUTION}}`, `{{MISTAKE_FREQUENCY}}`, `{{WEAK_KNOWLEDGE_POINTS}}`
- **调用位置**:
  - 前端: `StudentStrategyDashboard.vue` - 初始进入画像页
  - 后端: `StudentAnalysisService.generateProfile()`
- **数据流**:
  ```
  加载学生数据 → StudentAnalysisService.generateProfile() →
  getRenderedTemplate('initial_profile_generation', {SCORE_DISTRIBUTION, MISTAKE_FREQUENCY, WEAK_KNOWLEDGE_POINTS}) →
  LLM Provider (deepseek) → 返回学生画像JSON
  ```

#### mistake_reasoning_chain
- **作用**: 分析学生错误的根本原因（E01-E08分类）
- **变量**: `{{STUDENT_LEVEL}}`, `{{QUESTION_DIFFICULTY}}`, `{{QUESTION_CONTENT}}`, `{{STANDARD_ANSWER}}`, `{{STUDENT_ANSWER}}`
- **调用位置**:
  - 前端: `StudentMistakeBook.vue` - 查看错题详情
  - 后端: `StudentAnalysisService.analyzeMistakeChain()`
- **数据流**:
  ```
  点击错题 → StudentAnalysisService.analyzeMistakeChain() →
  getRenderedTemplate('mistake_reasoning_chain', {...}) →
  LLM Provider → 返回错因类型和置信度
  ```

### 7. 题库导入类

#### parse_word_atlas / stream_atlas_parser
- **作用**: 解析Word文档中的知识梳理和题目
- **变量**: `{{TEXT}}` - Word文档文本内容
- **调用位置**:
  - 前端: `QuestionBank.vue` - 上传Word文档
  - 后端: `QuestionBankService.parseWordDocument()`
- **数据流**:
  ```
  上传Word文档 → QuestionBankService →
  getRenderedTemplate('parse_word_atlas', {TEXT}) →
  LLM Provider (doubao) → 返回知识点和题目
  ```

---

## 后端统一调用接口

所有模板现在通过 `LLMConfigService` 统一管理：

```typescript
// 旧方式（已废弃）
import { PROMPTS } from '../../config/prompts.config';
const prompt = PROMPTS.SOLVE_QUESTION.replace('{{CONTENT}}', content);

// 新方式（数据库驱动）
import { LLMConfigService } from '../llm/llm-config.service';
const prompt = await this.llmConfigService.getRenderedTemplate(
  'solve_question',
  { CONTENT: content }
);
```

### 调用位置映射

| 服务文件 | 方法 | 涉及模板 |
|---------|------|---------|
| `ExamService.ts` | `solveQuestionStream()` | `solve_question` |
| `ExamService.ts` | `solveQuestion()` | `solve_question` |
| `ExamService.ts` | `batchAnswerQuestions()` | `batch_answer_questions` |
| `ExamService.ts` | `recognizeQuestionSlices()` | `recognize_slices_user`, `recognize_slices_system` |
| `ExamService.ts` | `reRecognizeQuestion()` | `re_recognize_question` |
| `ExamService.ts` | `parseTextWithLLM()` | `parse_text_user`, `parse_text_system` |
| `GradingService.ts` | `gradeAnswer()` | `grading_instruction` |
| `GradingService.ts` | `recognizeStudentAnswers()` | `recognize_student_answers` |
| `GradingService.ts` | `recognizeChoiceGroup()` | `recognize_choice_group` |
| `GradingService.ts` | `recognizeFillGroup()` | `recognize_fill_group` |
| `GradingService.ts` | `recognizeEssayGroup()` | `recognize_essay_group` |
| `StudentAnalysisService.ts` | `generateProfile()` | `initial_profile_generation` |
| `StudentAnalysisService.ts` | `analyzeMistakeChain()` | `mistake_reasoning_chain` |
| `QuestionBankService.ts` | `parseWordDocument()` | `parse_word_atlas` |

---

## 调试建议

### 1. 查看模板内容
访问 Prompt Template Config 页面查看所有21个模板的内容和变量定义。

### 2. 测试模板渲染
在 Prompt Template Config 页面点击"预览"按钮，输入测试变量，查看渲染结果。

### 3. 查看后端日志
后端会记录模板调用日志：
```
[LLMConfigService] Cache initialized: 21 templates
[LLMService] Using template: solve_question with variables: { CONTENT: '...' }
```

### 4. API 验证
```bash
# 获取所有模板
curl http://localhost:3001/api/llm-config/templates

# 获取特定模板
curl http://localhost:3001/api/llm-config/templates/by-id/solve_question

# 预览模板渲染
curl -X POST http://localhost:3001/api/llm-config/templates/{id}/preview \
  -H "Content-Type: application/json" \
  -d '{"variables":{"CONTENT":"测试题目内容"}}'
```

---

## 变量命名规范

所有模板变量使用大写字母和下划线，格式：`{{VARIABLE_NAME}}`

| 变量 | 说明 | 示例值 |
|------|------|--------|
| `{{CONTENT}}` | 题目内容 | "已知函数f(x)=x²，求f(2)" |
| `{{TYPE}}` | 题型 | "choice", "fill", "essay" |
| `{{TEXT}}` | 文本内容 | 试卷纯文本 |
| `{{COUNT}}` | 题目数量 | 20 |
| `{{QUESTIONS_JSON}}` | 题目列表JSON | "[{\"number\":1,...}]" |
| `{{QUESTION_NUMBERS}}` | 题号列表 | "1,2,3,4,5" |
| `{{QUESTION_NUMBER}}` | 单个题号 | "17" |
| `{{QUESTION_CONTENT}}` | 题目内容 | 同CONTENT |
| `{{STANDARD_ANSWER}}` | 标准答案 | "A" 或 "√2" |
| `{{MAX_SCORE}}` | 满分 | 5, 10, 15 |
| `{{STUDENT_ANSWER}}` | 学生答案 | "B" 或 "2√2" |
| `{{STUDENT_LEVEL}}` | 学生层级 | "L1" ~ "L7" |
| `{{QUESTION_DIFFICULTY}}` | 题目难度 | "Easy", "Mid", "Hard" |
| `{{SCORE_DISTRIBUTION}}` | 得分率分布 | JSON字符串 |
| `{{MISTAKE_FREQUENCY}}` | 错题频率 | JSON字符串 |
| `{{WEAK_KNOWLEDGE_POINTS}}` | 薄弱知识点 | JSON字符串 |

---

## 更新记录

- 2026-01-26: 初始版本，记录21个模板的调用映射
