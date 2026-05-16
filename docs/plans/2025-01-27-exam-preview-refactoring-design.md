# ExamPreview.vue Refactoring Design

**Date:** 2025-01-27
**Status:** Approved
**Target:** Reduce ExamPreview.vue from ~3700 lines to ~500 lines

---

## Goals

1. **Componentize** - Split 3700+ line file into maintainable components
2. **Unify AI Model Handling** - BigModel uses same flow as deepseek/doubao
3. **Add Re-recognition** - Single question re-OCR functionality
4. **Add Analysis Dialogs** - Difficulty analysis and extension info

---

## Architecture

### Container-Component Pattern

```
ExamPreview.vue (Container)
    ├── Manages state & API calls
    ├── Coordinates component communication
    └── Delegates rendering to:

QuestionList.vue
    └── QuestionCard.vue (×N)

AIAnnotationPanel.vue
    ├── QuestionNavigator.vue
    └── AIResultCard.vue (×N)

DifficultyAnalysisDialog.vue
ExtensionInfoDialog.vue
```

### Data Flow

```
User Action → Component emit → Composable → API → State Update → Component Re-render
```

---

## Components

### 1. QuestionCard.vue

**Props:**
```typescript
interface QuestionCardProps {
  question: Question;
  questionNumber: number;
  isCurrent?: boolean;
}
```

**Emits:**
- `edit` - Open edit dialog
- `re-recognize` - Re-run OCR on this question
- `analyze-difficulty` - Open difficulty analysis
- `analyze-extension` - Open extension info
- `sync-to-bank` - Sync to question bank

**Key Features:**
- Display question content (MathRenderer)
- Show standard answer area
- Difficulty rating display
- Knowledge points tags
- Action buttons

### 2. AIAnnotationPanel.vue

**Props:**
```typescript
interface AIAnnotationPanelProps {
  examId: string;
  currentQuestion: Question | null;
  allQuestions: Question[];
  annotations: Record<number, QuestionAnnotation>;
  availableModels: AIModel[];
}
```

**Emits:**
- `close` - Close panel
- `select-question` - Navigate to question
- `solve-question` - Generate AI solution
- `apply-answer` - Set as standard answer
- `retry` - Retry failed generation
- `delete` - Delete solution

### 3. AIResultCard.vue

**Props:**
```typescript
interface AIResultCardProps {
  result: AIResult;
  standardAnswer?: string;
  isStreaming?: boolean;
  expanded?: boolean;
}
```

### 4. DifficultyAnalysisDialog.vue

**Data Structure:**
```typescript
interface DifficultyAnalysis {
  computationalComplexity: number;  // 1-5
  knowledgeIntersection: number;     // 1-5
  cognitiveLeap: number;             // 1-5
  stepLength: number;                // 1-5
  overallDifficulty: number;         // 1-5
  reasoning: string;
  analyzedAt: Date;
  provider: string;
}
```

### 5. ExtensionInfoDialog.vue

**Data Structure:**
```typescript
interface QuestionExtensionInfo {
  // Stored fields (stable)
  questionType: { mainType: string; subType: string };
  characteristics: { conditions: string[]; questions: string[] };
  solutionTemplate: { mainline: string; coreTechnique: string };
  knowledgePoints: { core: string[]; combination: string };
  coreTechniques: string[];
  commonPitfalls: string[];
  abilities: string[];
  thinkingMethods: string[];
  errorReasons: string[];

  // AI analysis fields (dynamic)
  aiAnalysis?: {
    questionEye: string;
    conditionTransform: string;
    similarObstacles: string[];
    analyzedAt: Date;
    provider: string;
  };
}
```

---

## AI Model Unification

### Model Registry

**File:** `utils/model-registry.ts`

```typescript
const AI_MODEL_REGISTRY: AIModel[] = [
  {
    id: 'deepseek',
    name: 'DeepSeek-V3',
    provider: 'deepseek',
    streamEndpoint: '/api/exams/solve-question-stream',
    outputFormat: 'text',
  },
  {
    id: 'doubao',
    name: '豆包',
    provider: 'doubao',
    streamEndpoint: '/api/exams/solve-question-stream',
    outputFormat: 'text',
  },
  {
    id: 'bigmodel',
    name: '智能体',
    provider: 'bigmodel',
    streamEndpoint: '/api/exams/solve-question-stream',
    outputFormat: 'structured',
  },
];
```

### What's Removed

- `agentDialogVisible`
- `agentStreamContent`
- `agentThinking`
- `currentAgentQuestion`
- `openAgentDialog()`
- `startAgentSolve()`
- `stopAgent()`
- `applyAgentAnswer()`
- `parseAgentOutput()`

### What Replaces It

BigModel becomes a regular option in the model selector, using the same SSE streaming flow as deepseek/doubao.

---

## Composables

### useAIModel

**File:** `composables/useAIModel.ts`

```typescript
export const useAIModel = (examId: Ref<string>) => {
  const solveQuestion = async (
    question: Question,
    provider: string,
    onChunk: (chunk: string) => void,
    onComplete: (result: AIResult) => void,
    onError: (error: string) => void
  ): Promise<void> => {
    // Unified SSE streaming for all models
    const model = AI_MODEL_REGISTRY.find(m => m.provider === provider);
    // ... SSE implementation
  };

  return { solveQuestion };
};
```

### useQuestionRecognition

**File:** `composables/useQuestionRecognition.ts`

```typescript
export const useQuestionRecognition = (examId: Ref<string>) => {
  const reRecognizeQuestion = async (
    question: Question,
    questionIndex: number,
    allQuestions: Ref<Question[]>
  ): Promise<boolean> => {
    question.isRecognizing = true;

    const formData = new FormData();
    formData.append('files', question.sliceData.blob);
    formData.append('examId', examId.value);

    const res = await axios.post('/api/exams/recognize-slices', formData);

    // Preserve original image and coordinates
    allQuestions.value[questionIndex] = {
      ...res.data.questions[0],
      id: question.id,
      number: question.number,
      imageUrl: question.imageUrl,
      bboxPoints: question.bboxPoints,
      recognitionStatus: 'success',
    };

    return true;
  };

  return { reRecognizeQuestion };
};
```

### useQuestionAnalysis

**File:** `composables/useQuestionAnalysis.ts`

```typescript
export const useQuestionAnalysis = (examId: Ref<string>) => {
  const analyzeDifficulty = async (
    question: Question
  ): Promise<DifficultyAnalysis> => {
    const res = await axios.post(
      `/api/exams/${examId.value}/questions/${question.number}/difficulty`
    );
    return res.data;
  };

  const analyzeExtension = async (
    question: Question
  ): Promise<QuestionExtensionInfo> => {
    const res = await axios.post(
      `/api/exams/${examId.value}/questions/${question.number}/extension/ai-analyze`
    );
    return res.data;
  };

  return { analyzeDifficulty, analyzeExtension };
};
```

---

## Type Definitions

### types/ai.ts

```typescript
interface AIModel {
  id: string;
  name: string;
  provider: string;
  streamEndpoint: string;
  outputFormat: 'text' | 'structured';
}

interface AIResult {
  provider: string;
  success: boolean;
  answer?: string;
  reasoning?: string;
  error?: string;
  isStreaming?: boolean;
}

interface QuestionAnnotation {
  questionNumber: number;
  expanded: boolean;
  loading: boolean;
  singleModelLoading: boolean;
  retryingProviders: string[];
  results: AIResult[];
}
```

### types/extension.ts

```typescript
interface DifficultyAnalysis {
  computationalComplexity: number;
  knowledgeIntersection: number;
  cognitiveLeap: number;
  stepLength: number;
  overallDifficulty: number;
  reasoning: string;
  analyzedAt: Date;
  provider: string;
}

interface QuestionExtensionInfo {
  questionType: { mainType: string; subType: string };
  characteristics: { conditions: string[]; questions: string[] };
  solutionTemplate: { mainline: string; coreTechnique: string };
  knowledgePoints: { core: string[]; combination: string };
  coreTechniques: string[];
  commonPitfalls: string[];
  abilities: string[];
  thinkingMethods: string[];
  errorReasons: string[];
  aiAnalysis?: {
    questionEye: string;
    conditionTransform: string;
    similarObstacles: string[];
    analyzedAt: Date;
    provider: string;
  };
}
```

---

## File Structure

```
frontend/src/
├── components/
│   ├── exam-preview/
│   │   ├── ExamPreview.vue                    # Main container (~500 lines)
│   │   ├── QuestionList.vue                   # New (~150 lines)
│   │   ├── QuestionCard.vue                   # New (~200 lines)
│   │   ├── AIAnnotationPanel.vue              # New (~300 lines)
│   │   ├── AIResultCard.vue                   # New (~100 lines)
│   │   ├── DifficultyAnalysisDialog.vue       # New (~250 lines)
│   │   └── ExtensionInfoDialog.vue            # New (~300 lines)
│   └── shared/
│       └── QuestionNavigator.vue              # Extracted (~100 lines)
│
├── composables/
│   ├── useAIModel.ts                          # New (~150 lines)
│   ├── useQuestionRecognition.ts             # New (~80 lines)
│   └── useQuestionAnalysis.ts                # New (~100 lines)
│
├── types/
│   ├── ai.ts                                  # New (~50 lines)
│   └── extension.ts                           # New (~80 lines)
│
└── utils/
    └── model-registry.ts                      # New (~30 lines)
```

---

## Implementation Phases

### Phase 1: Foundation (Day 1-2)
- Create directory structure
- Define `types/ai.ts`, `types/extension.ts`
- Create `utils/model-registry.ts`

### Phase 2: Composables (Day 2-3)
- Implement `useAIModel` - unify all 3 models
- Implement `useQuestionRecognition` - single question re-recognize
- Implement `useQuestionAnalysis` - difficulty & extension

### Phase 3: Shared Components (Day 3-4)
- Extract `QuestionNavigator.vue`
- Create `AIResultCard.vue`
- Create `QuestionCard.vue` with re-recognize button

### Phase 4: Panel Components (Day 4-5)
- Create `AIAnnotationPanel.vue`
- Create `QuestionList.vue`

### Phase 5: Dialog Components (Day 5-6)
- Create `DifficultyAnalysisDialog.vue`
- Create `ExtensionInfoDialog.vue`

### Phase 6: Container Refactor (Day 6-7)
- Refactor `ExamPreview.vue` to use new components
- Remove Agent Dialog code completely
- Wire up all composables

### Phase 7: Testing & Cleanup (Day 7-8)
- Manual testing of all features
- TypeScript error fixes
- ESLint cleanup
- Delete old unused code

---

## API Endpoints

### Difficulty Analysis
```
POST /api/exams/:examId/questions/:questionNumber/difficulty
```

### Extension Info
```
GET /api/exams/:examId/questions/:questionNumber/extension
PUT /api/exams/:examId/questions/:questionNumber/extension
POST /api/exams/:examId/questions/:questionNumber/extension/ai-analyze
```

### Re-recognition
```
POST /api/exams/:examId/questions/:questionNumber/re-recognize
```

---

## Testing Checklist

### Functionality
- [ ] Can select deepseek, doubao, bigmodel models
- [ ] BigModel results display correctly in AIResultCard
- [ ] Single question re-recognize works
- [ ] Difficulty analysis dialog opens, analyzes, saves
- [ ] Extension info dialog opens, AI analyzes, saves
- [ ] Edit question still works
- [ ] Sync to bank still works

### Code Quality
- [ ] No TypeScript errors
- [ ] No ESLint warnings
- [ ] All components properly typed

### Backward Compatibility
- [ ] Existing API calls work
- [ ] Old data loads correctly
- [ ] All original features functional

---

## Risk Mitigation

| Risk | Mitigation |
|------|-----------|
| BigModel format changes | Multiple parsers, fallback handling |
| State management complexity | Composables centralize logic |
| Backend API incompatibility | Verify API support before frontend |
| Data migration issues | Backup DB, test migration scripts |

---

## Completion Criteria

**Must Have:**
- [ ] BigModel unified with deepseek/doubao flow
- [ ] All components independent and reusable
- [ ] Re-recognition functional
- [ ] Difficulty/extension dialogs functional
- [ ] No TypeScript errors
- [ ] All existing features work

**Should Have:**
- [ ] Code formatted (Prettier)
- [ ] ESLint passing
- [ ] Reasonable test coverage

**Nice to Have:**
- [ ] Unit tests for composables
- [ ] Component tests
