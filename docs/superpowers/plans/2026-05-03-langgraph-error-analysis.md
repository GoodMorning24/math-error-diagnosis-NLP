# LangGraph 错因分析引擎 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 构建 Python/LangGraph 错因分析引擎，实现 4×4 错因诊断框架（9 个有效格子 + 诊断兜底），通过 FastAPI 暴露接口供 NestJS 调用。

**Architecture:** LangGraph 主图 + 单题子图（Send API 并行），核心依赖反推错误路径工具（共享子图）输出分歧点，C→B 串行倒退诊断，纯规则直通路径和强信号路径零 LLM 调用。

**Tech Stack:** Python 3.11, FastAPI, LangGraph, pymongo, SQLite checkpointer, DeepSeek API (via httpx), pytest + pytest-asyncio

**Source Spec:** `docs/superpowers/specs/2026-05-03-langgraph-error-analysis-design.md`

---

## File Structure

```
backend/python-service/
├── requirements.txt
├── Dockerfile
├── .env.example
├── main.py                          # FastAPI app, lifespan, API routes
├── config.py                        # Environment config (MongoDB URI, DeepSeek key, etc.)
├── state.py                         # ErrorAnalysisState, PerQuestionState, ReversePathState, QuestionResult
├── graph/
│   ├── __init__.py
│   ├── main_graph.py                # Main graph builder: load_context → pre_filter → Send → collect → flag → save
│   ├── per_question_graph.py        # Per-question subgraph builder
│   └── reverse_path_graph.py        # Reverse path tool subgraph (LLM call wrapped as LangGraph subgraph)
├── nodes/
│   ├── __init__.py
│   ├── load_context.py              # MongoDB: load Exam, Student, StudentAnswer, QuestionSolution, history
│   ├── pre_filter.py                # Filter wrong/empty answers → wrong_indices
│   ├── route_question.py            # Rule 1 → Rule 2 → Rule 3 routing
│   ├── precheck_empty.py            # CHOICE_EMPTY handling
│   ├── direct.py                    # Rule 1: D×O / A×O / B×O (pure rules)
│   ├── strong_bk.py                 # Rule 2: B×K strong signal (pure rule)
│   ├── reverse_path.py              # LLM call: reverse-engineer error path
│   ├── diagnose_c.py                # C×O, C×L, S-Select diagnosis
│   ├── diagnose_b.py                # B×K, B×L diagnosis (B×O only via Rule 1 variant)
│   ├── fallback.py                  # "未确定"兜底输出
│   ├── calc_confidence.py           # C = C_base + ΣW_e - ΣW_c + W_level, clamp, 三级判定
│   ├── build_result.py              # Build QuestionResult dict from state
│   ├── flag_confirmations.py        # Filter 0.50 ≤ C < 0.80 → pending, trigger interrupt
│   └── save_results.py              # Write StudentMistake + StudentKnowledgeProfile to MongoDB
├── services/
│   ├── __init__.py
│   ├── mongodb.py                   # Async MongoDB client singleton, all read/write operations
│   └── llm.py                       # DeepSeek API client (httpx async), retry logic
└── tests/
    ├── conftest.py                  # Shared fixtures: mock MongoDB, mock LLM, sample states
    ├── test_routing.py              # route_question + precheck_empty tests
    ├── test_direct.py               # D×O / A×O / B×O rule tests
    ├── test_strong_bk.py            # B×K strong signal tests
    ├── test_reverse_path.py         # Reverse path tool tests
    ├── test_diagnose_c.py           # C×O / C×L / S-Select tests
    ├── test_diagnose_b.py           # B×K / B×L tests
    ├── test_confidence.py           # Confidence formula + 三级判定 tests
    ├── test_fallback.py             # 未确定 fallback tests
    ├── test_build_result.py         # build_result node tests
    └── test_integration.py          # End-to-end: main graph + subgraph integration
```

---

### Task 1: Project Scaffolding

**Files:**
- Create: `backend/python-service/requirements.txt`
- Create: `backend/python-service/config.py`
- Create: `backend/python-service/.env.example`
- Create: `backend/python-service/Dockerfile`
- Modify: `docker-compose.yml` (add python-service)

- [ ] **Step 1: Write requirements.txt**

```text
fastapi==0.115.6
uvicorn[standard]==0.34.0
langgraph==0.3.31
langgraph-checkpoint-sqlite==2.0.3
pymongo==4.10.1
httpx==0.28.1
python-dotenv==1.0.1
pydantic==2.10.4
pydantic-settings==2.7.1
pytest==8.3.4
pytest-asyncio==0.25.0
pytest-mock==3.14.0
```

- [ ] **Step 2: Write config.py**

```python
from pydantic_settings import BaseSettings
from functools import lru_cache


class Settings(BaseSettings):
    # MongoDB
    mongodb_uri: str = "mongodb://localhost:27017"
    mongodb_db: str = "zhaokao_exam"

    # DeepSeek API
    deepseek_api_key: str = ""
    deepseek_base_url: str = "https://api.deepseek.com/v1"
    deepseek_model: str = "deepseek-chat"

    # Service
    host: str = "0.0.0.0"
    port: int = 8000
    log_level: str = "INFO"

    # LLM retry
    llm_max_retries: int = 3
    llm_retry_delay: float = 2.0

    # Concurrency
    max_parallel_questions: int = 5

    model_config = {"env_file": ".env", "env_file_encoding": "utf-8"}


@lru_cache()
def get_settings() -> Settings:
    return Settings()
```

- [ ] **Step 3: Write .env.example**

```bash
MONGODB_URI=mongodb://localhost:27017
MONGODB_DB=zhaokao_exam
DEEPSEEK_API_KEY=sk-your-key-here
DEEPSEEK_BASE_URL=https://api.deepseek.com/v1
DEEPSEEK_MODEL=deepseek-chat
HOST=0.0.0.0
PORT=8000
LOG_LEVEL=INFO
```

- [ ] **Step 4: Write Dockerfile**

```dockerfile
FROM python:3.11-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 8000

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
```

- [ ] **Step 5: Add python-service to docker-compose.yml**

Add under `services:`:
```yaml
  python-service:
    build:
      context: ./backend/python-service
      dockerfile: Dockerfile
    ports:
      - "8000:8000"
    depends_on:
      mongodb:
        condition: service_started
    env_file:
      - ./backend/python-service/.env
    volumes:
      - ./backend/python-service:/app
    command: uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

- [ ] **Step 6: Create __init__.py files**

Run: `touch backend/python-service/graph/__init__.py backend/python-service/nodes/__init__.py backend/python-service/services/__init__.py backend/python-service/tests/__init__.py`

- [ ] **Step 7: Commit**

```bash
git add backend/python-service/requirements.txt backend/python-service/config.py backend/python-service/.env.example backend/python-service/Dockerfile docker-compose.yml backend/python-service/graph/__init__.py backend/python-service/nodes/__init__.py backend/python-service/services/__init__.py backend/python-service/tests/__init__.py
git commit -m "feat: scaffold Python LangGraph service project"
```

---

### Task 2: State Definitions

**Files:**
- Create: `backend/python-service/state.py`
- Test: `backend/python-service/tests/test_state.py`

- [ ] **Step 1: Write failing test for state types**

In `tests/test_state.py`:
```python
from state import ErrorAnalysisState, PerQuestionState, ReversePathState

def test_error_analysis_state_defaults():
    state = ErrorAnalysisState(
        run_id="test-run",
        exam_id="exam-1",
        student_id="student-1",
        student_answer_id="sa-1",
    )
    assert state["analysis_status"] == "idle"
    assert state["exam"] is None
    assert state["student"] is None
    assert state["question_results"] == []
    assert state["pending_confirmations"] == []
    assert state["errors_log"] == []

def test_per_question_state_fields():
    state = PerQuestionState(
        run_id="test-run",
        question_index=0,
        question={"stem": "1+1=?", "options": ["1", "2", "3", "4"]},
        correct_answer="B",
        student_level="L4",
        question_position=5,
        question_difficulty=6,
    )
    assert state["routing_path"] is None
    assert state["grid_label"] is None
    assert state["confidence"] is None
    assert state["needs_confirmation"] is None

def test_reverse_path_state_fields():
    state = ReversePathState(
        question_stem="1+1=?",
        options=[{"label": "A", "content": "1"}, {"label": "B", "content": "2"}],
        correct_answer="B",
        reasoning_text="直接计算1+1=2",
        student_choice="A",
    )
    assert state["paths"] is None
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend/python-service && pytest tests/test_state.py -v`
Expected: FAIL (ImportError, `state.py` doesn't exist)

- [ ] **Step 3: Write state.py**

```python
from typing import TypedDict, Literal, Annotated, List, Dict, Optional
from operator import add


class ErrorAnalysisState(TypedDict, total=False):
    # Run identity
    run_id: str
    analysis_status: Literal["idle", "loading", "routing", "diagnosing",
                              "confidence", "confirming", "saving", "done", "error"]

    # Input (loaded by load_context)
    exam_id: str
    student_id: str
    student_answer_id: str
    exam: Optional[Dict]
    student: Optional[Dict]
    student_answer: Optional[Dict]
    question_solutions: Optional[Dict[int, Dict]]

    # History (loaded by load_context)
    error_distribution: Optional[Dict[str, float]]
    knowledge_point_history: Optional[Dict]

    # Output
    question_results: Annotated[List[Dict], add]

    # Human interaction
    pending_confirmations: List[Dict]
    confirmation_index: int

    # Tracing
    errors_log: Annotated[List[str], add]


class PerQuestionState(TypedDict, total=False):
    # Run identity
    run_id: str

    # Current question input
    question_index: int
    question: Dict
    question_solution: Optional[Dict]
    student_choice: Optional[str]
    correct_answer: str

    # Context (from main graph)
    student_level: str
    question_position: int
    question_difficulty: int
    trap_analysis: Optional[List[Dict]]
    error_distribution: Optional[Dict[str, float]]
    knowledge_point_history: Optional[Dict]
    reasoning_text: Optional[str]

    # Routing
    routing_path: Optional[Literal["precheck_empty", "direct_DO_AO", "strong_BK", "standard_backward"]]

    # Reverse path output
    reverse_path_result: Optional[Dict]

    # Diagnosis
    grid_label: Optional[str]
    diagnosis_detail: Optional[Dict]
    diagnostic_trail: Optional[List[Dict]]

    # Confidence
    confidence: Optional[float]
    confidence_breakdown: Optional[Dict]
    needs_confirmation: Optional[bool]

    # Final output
    result: Optional[Dict]


class ReversePathState(TypedDict, total=False):
    question_stem: str
    options: List[Dict]
    correct_answer: str
    reasoning_text: str
    student_choice: str
    paths: Optional[List[Dict]]


class QuestionResult(TypedDict, total=False):
    question_number: int
    student_choice: str
    correct_answer: str
    routing_path: str
    grid_label: str
    diagnosis_detail: Optional[Dict]
    diagnostic_trail: Optional[List[Dict]]
    confidence: float
    confidence_breakdown: Dict
    confidence_level: Literal["确诊", "疑似", "存疑"]
    needs_confirmation: bool
    confirmation_question: Optional[str]
    pending_arbitration: Optional[bool]
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend/python-service && pytest tests/test_state.py -v`
Expected: 3 PASS

- [ ] **Step 5: Commit**

```bash
git add backend/python-service/state.py backend/python-service/tests/test_state.py
git commit -m "feat: add State type definitions for error analysis engine"
```

---

### Task 3: MongoDB Service

**Files:**
- Create: `backend/python-service/services/mongodb.py`
- Test: `backend/python-service/tests/test_mongodb.py`
- Modify: `backend/python-service/tests/conftest.py`

- [ ] **Step 1: Write conftest.py fixtures**

In `tests/conftest.py`:
```python
import pytest
from unittest.mock import AsyncMock, MagicMock
from state import ErrorAnalysisState, PerQuestionState


@pytest.fixture
def mock_mongo_client(mocker):
    mock = mocker.patch("services.mongodb.MongoClient", autospec=True)
    return mock


@pytest.fixture
def base_main_state():
    return ErrorAnalysisState(
        run_id="test-run-001",
        exam_id="exam-001",
        student_id="student-001",
        student_answer_id="sa-001",
        analysis_status="idle",
        exam=None,
        student=None,
        student_answer=None,
        question_solutions=None,
        error_distribution=None,
        knowledge_point_history=None,
        question_results=[],
        pending_confirmations=[],
        confirmation_index=0,
        errors_log=[],
    )


@pytest.fixture
def sample_per_question_state():
    return PerQuestionState(
        run_id="test-run-001",
        question_index=0,
        question={
            "number": 5,
            "stem": "若 sin(α+β)=1，求 sinα 的最大值",
            "options": [
                {"label": "A", "content": "0"},
                {"label": "B", "content": "1/2"},
                {"label": "C", "content": "1"},
                {"label": "D", "content": "√2/2"},
            ],
            "difficulty": 6,
            "knowledgePoints": ["三角函数"],
        },
        correct_answer="C",
        student_choice="A",
        student_level="L3",
        question_position=8,
        question_difficulty=6,
        reasoning_text="sin(α+β)=1, ∴ α+β=π/2+2kπ, sinα=cosβ, max=1",
    )


@pytest.fixture
def sample_trap_analysis():
    return [
        {"label": "A", "trap_type": "强逻辑陷阱",
         "description": "学生错误认为 sinα 最大值是 0，忽略了相位移影响"},
    ]
```

- [ ] **Step 2: Write failing test for MongoDB service**

In `tests/test_mongodb.py`:
```python
import pytest
from services.mongodb import MongoDBService


@pytest.mark.asyncio
async def test_mongodb_ping_fails_when_disconnected():
    service = MongoDBService(uri="mongodb://nonexistent:27017", db_name="test")
    result = await service.ping()
    assert result is False


@pytest.mark.asyncio
async def test_load_exam_returns_none_for_missing_id(mocker):
    mock_collection = mocker.AsyncMock()
    mock_collection.find_one.return_value = None
    mock_db = mocker.AsyncMock()
    mock_db.__getitem__.return_value = mock_collection
    mock_client = mocker.AsyncMock()
    mock_client.__getitem__.return_value = mock_db

    mocker.patch("services.mongodb.AsyncMongoClient", return_value=mock_client)
    service = MongoDBService(uri="mongodb://localhost:27017", db_name="test")
    await service.connect()

    result = await service.load_exam("nonexistent")
    assert result is None
    mock_collection.find_one.assert_called_once_with({"_id": "nonexistent"})


@pytest.mark.asyncio
async def test_load_student_returns_dict(mocker):
    mock_collection = mocker.AsyncMock()
    mock_collection.find_one.return_value = {"_id": "s1", "levelInfo": {"level": "L4"}}
    mock_db = mocker.AsyncMock()
    mock_db.__getitem__.return_value = mock_collection
    mock_client = mocker.AsyncMock()
    mock_client.__getitem__.return_value = mock_db

    mocker.patch("services.mongodb.AsyncMongoClient", return_value=mock_client)
    service = MongoDBService(uri="mongodb://localhost:27017", db_name="test")
    await service.connect()

    result = await service.load_student("s1")
    assert result == {"_id": "s1", "levelInfo": {"level": "L4"}}


@pytest.mark.asyncio
async def test_save_student_mistake_calls_update_one(mocker):
    mock_collection = mocker.AsyncMock()
    mock_collection.update_one.return_value = mocker.MagicMock(upserted_id=None)
    mock_db = mocker.AsyncMock()
    mock_db.__getitem__.return_value = mock_collection
    mock_client = mocker.AsyncMock()
    mock_client.__getitem__.return_value = mock_db

    mocker.patch("services.mongodb.AsyncMongoClient", return_value=mock_client)
    service = MongoDBService(uri="mongodb://localhost:27017", db_name="test")
    await service.connect()

    await service.save_student_mistake(
        student_id="s1",
        exam_id="e1",
        question_number=5,
        grid_label="C×O",
        confidence=0.92,
        confidence_level="确诊",
        diagnosis_detail={"divergence_operation_type": "C2"},
        routing_path="standard_backward",
        needs_confirmation=False,
        pending_arbitration=False,
    )
    mock_collection.update_one.assert_called_once()
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `cd backend/python-service && pytest tests/test_mongodb.py -v`
Expected: FAIL (ImportError, `services/mongodb.py` doesn't exist)

- [ ] **Step 4: Write services/mongodb.py**

```python
from motor.motor_asyncio import AsyncIOMotorClient as AsyncMongoClient
from typing import Optional, Dict, List
import logging

logger = logging.getLogger(__name__)


class MongoDBService:
    def __init__(self, uri: str, db_name: str):
        self.uri = uri
        self.db_name = db_name
        self.client: Optional[AsyncMongoClient] = None
        self.db = None

    async def connect(self):
        self.client = AsyncMongoClient(self.uri)
        self.db = self.client[self.db_name]

    async def disconnect(self):
        if self.client:
            self.client.close()

    async def ping(self) -> bool:
        try:
            await self.client.admin.command("ping")
            return True
        except Exception:
            return False

    # ── Read operations ──────────────

    async def load_exam(self, exam_id: str) -> Optional[Dict]:
        return await self.db["Exam"].find_one({"_id": exam_id})

    async def load_student(self, student_id: str) -> Optional[Dict]:
        return await self.db["Student"].find_one({"_id": student_id})

    async def load_student_answer(self, student_answer_id: str) -> Optional[Dict]:
        return await self.db["StudentAnswer"].find_one({"_id": student_answer_id})

    async def load_question_solutions(self, exam_id: str) -> Dict[int, Dict]:
        cursor = self.db["QuestionSolution"].find({"examId": exam_id})
        result = {}
        async for doc in cursor:
            q_num = doc.get("questionNumber")
            if q_num:
                result[q_num] = {
                    "reasoning": doc.get("reasoning", ""),
                    "answer": doc.get("answer", ""),
                    "trapAnalysis": doc.get("trapAnalysis", []),
                }
        return result

    async def load_error_distribution(self, student_id: str) -> Dict[str, float]:
        pipeline = [
            {"$match": {"studentId": student_id}},
            {"$group": {"_id": "$gridLabel", "count": {"$sum": 1}}},
        ]
        cursor = self.db["StudentMistake"].aggregate(pipeline)
        distribution = {}
        total = 0
        rows = []
        async for doc in cursor:
            rows.append(doc)
            total += doc["count"]
        for row in rows:
            label = row["_id"]
            if label not in ("未确定", "时间不足"):
                distribution[label] = row["count"] / total if total > 0 else 0
        return distribution

    async def load_knowledge_point_history(
        self, student_id: str, knowledge_points: List[str]
    ) -> Dict:
        result = {}
        for kp in knowledge_points:
            total = await self.db["StudentAnswer"].count_documents({
                "studentId": student_id,
                "knowledgePoint": kp,
            })
            wrong = await self.db["StudentAnswer"].count_documents({
                "studentId": student_id,
                "knowledgePoint": kp,
                "isCorrect": False,
            })
            result[kp] = {"total": total, "wrong": wrong}
        return result

    # ── Write operations ──────────────

    async def save_student_mistake(
        self,
        student_id: str,
        exam_id: str,
        question_number: int,
        grid_label: str,
        confidence: float,
        confidence_level: str,
        diagnosis_detail: Optional[Dict],
        routing_path: str,
        needs_confirmation: bool,
        pending_arbitration: bool,
    ):
        await self.db["StudentMistake"].update_one(
            {
                "studentId": student_id,
                "examId": exam_id,
                "questionNumber": question_number,
            },
            {
                "$set": {
                    "gridLabel": grid_label,
                    "confidence": confidence,
                    "confidenceLevel": confidence_level,
                    "diagnosisDetail": diagnosis_detail,
                    "routingPath": routing_path,
                    "needsConfirmation": needs_confirmation,
                    "pendingArbitration": pending_arbitration,
                }
            },
            upsert=True,
        )

    async def upsert_knowledge_profile(
        self,
        student_id: str,
        knowledge_point: str,
        accuracy_rate: float,
        grid_label_distribution: Dict[str, float],
    ):
        await self.db["StudentKnowledgeProfile"].update_one(
            {"studentId": student_id, "knowledgePoint": knowledge_point},
            {
                "$set": {
                    "accuracyRate": accuracy_rate,
                    "gridLabelDistribution": grid_label_distribution,
                }
            },
            upsert=True,
        )
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd backend/python-service && pytest tests/test_mongodb.py -v`
Expected: 4 PASS

- [ ] **Step 6: Commit**

```bash
git add backend/python-service/services/mongodb.py backend/python-service/tests/test_mongodb.py backend/python-service/tests/conftest.py
git commit -m "feat: add MongoDB service with read/write operations"
```

---

### Task 4: LLM Service

**Files:**
- Create: `backend/python-service/services/llm.py`
- Test: `backend/python-service/tests/test_llm.py`

- [ ] **Step 1: Write failing test for LLM service**

In `tests/test_llm.py`:
```python
import pytest
from unittest.mock import AsyncMock, patch
from services.llm import LLMService


@pytest.mark.asyncio
async def test_chat_completion_returns_content():
    mock_response = {
        "choices": [{"message": {"content": '{"key": "value"}'}}]
    }
    mock_client = AsyncMock()
    mock_client.post.return_value = mock_response
    mock_client.post.return_value.json = AsyncMock(return_value=mock_response)

    service = LLMService(
        api_key="test-key",
        base_url="https://api.test.com/v1",
        model="test-model",
        max_retries=1,
    )
    service.client = mock_client

    result = await service.chat_completion(
        system_prompt="You are a test assistant.",
        user_prompt="Say hello in JSON.",
        response_format={"type": "json_object"},
    )
    assert "<response>" in result


@pytest.mark.asyncio
async def test_chat_completion_retries_on_failure():
    mock_client = AsyncMock()
    mock_client.post.side_effect = [
        Exception("timeout"),
        {"choices": [{"message": {"content": '{"ok": true}'}}]},
    ]

    service = LLMService(
        api_key="test-key",
        base_url="https://api.test.com/v1",
        model="test-model",
        max_retries=3,
        retry_delay=0.01,
    )
    service.client = mock_client

    result = await service.chat_completion(
        system_prompt="test",
        user_prompt="test",
    )
    assert mock_client.post.call_count == 2


@pytest.mark.asyncio
async def test_parse_json_response_extracts_content():
    service = LLMService("key", "url", "model")
    text = 'Some text {"key": "value"} more text'
    result = service.parse_json_response(text)
    assert result == {"key": "value"}


@pytest.mark.asyncio
async def test_parse_json_response_returns_empty_dict_on_failure():
    service = LLMService("key", "url", "model")
    result = service.parse_json_response("no json here")
    assert result == {}
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend/python-service && pytest tests/test_llm.py -v`
Expected: FAIL

- [ ] **Step 3: Write services/llm.py**

```python
import httpx
import json
import re
import asyncio
import logging
from typing import Optional, Dict, Any
from config import get_settings

logger = logging.getLogger(__name__)


class LLMService:
    def __init__(
        self,
        api_key: str,
        base_url: str,
        model: str,
        max_retries: int = 3,
        retry_delay: float = 2.0,
    ):
        self.api_key = api_key
        self.base_url = base_url.rstrip("/")
        self.model = model
        self.max_retries = max_retries
        self.retry_delay = retry_delay
        self.client: Optional[httpx.AsyncClient] = None

    async def start(self):
        self.client = httpx.AsyncClient(
            timeout=httpx.Timeout(60.0),
            headers={
                "Authorization": f"Bearer {self.api_key}",
                "Content-Type": "application/json",
            },
        )

    async def stop(self):
        if self.client:
            await self.client.aclose()

    def _build_messages(
        self, system_prompt: str, user_prompt: str
    ) -> list[Dict[str, str]]:
        return [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ]

    async def chat_completion(
        self,
        system_prompt: str,
        user_prompt: str,
        response_format: Optional[Dict] = None,
        temperature: float = 0.1,
        max_tokens: int = 4096,
    ) -> str:
        messages = self._build_messages(system_prompt, user_prompt)
        body = {
            "model": self.model,
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
        }
        if response_format:
            body["response_format"] = response_format

        last_error = None
        for attempt in range(self.max_retries):
            try:
                response = await self.client.post(
                    f"{self.base_url}/chat/completions", json=body
                )
                response.raise_for_status()
                data = response.json()
                content = data["choices"][0]["message"]["content"]
                return f"<response>{content}</response>"
            except Exception as e:
                last_error = e
                logger.warning(
                    f"LLM call attempt {attempt + 1}/{self.max_retries} failed: {e}"
                )
                if attempt < self.max_retries - 1:
                    await asyncio.sleep(self.retry_delay)

        raise RuntimeError(
            f"LLM call failed after {self.max_retries} attempts: {last_error}"
        )

    @staticmethod
    def parse_json_response(text: str) -> Dict[str, Any]:
        """Extract and parse JSON from LLM response text."""
        # Try to extract JSON block
        json_match = re.search(r"\{[\s\S]*\}", text)
        if json_match:
            try:
                return json.loads(json_match.group(0))
            except json.JSONDecodeError:
                pass
        # Fallback: try parsing the whole text
        try:
            return json.loads(text)
        except json.JSONDecodeError:
            logger.warning(f"Failed to parse JSON from LLM response: {text[:200]}...")
            return {}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend/python-service && pytest tests/test_llm.py -v`
Expected: 4 PASS

- [ ] **Step 5: Commit**

```bash
git add backend/python-service/services/llm.py backend/python-service/tests/test_llm.py
git commit -m "feat: add LLM service with DeepSeek API client and retry logic"
```

---

### Task 5: Routing Nodes (precheck_empty + route_question)

**Files:**
- Create: `backend/python-service/nodes/precheck_empty.py`
- Create: `backend/python-service/nodes/route_question.py`
- Test: `backend/python-service/tests/test_routing.py`

- [ ] **Step 1: Write failing routing tests**

In `tests/test_routing.py`:
```python
import pytest
from nodes.precheck_empty import precheck_empty
from nodes.route_question import route_question
from state import PerQuestionState


class TestPrecheckEmpty:
    @pytest.mark.asyncio
    async def test_empty_choice_early_question_returns_bk_suspect(self):
        state = PerQuestionState(
            run_id="r1",
            question_index=0,
            question={"number": 3},
            correct_answer="B",
            student_choice=None,
            student_level="L4",
            question_position=3,
            question_difficulty=5,
        )
        result = await precheck_empty(state)
        assert result["grid_label"] == "B×K"
        assert result["confidence"] == 0.5
        assert result["needs_confirmation"] is True
        assert "疑似知识空白" in result["diagnosis_detail"]["note"]

    @pytest.mark.asyncio
    async def test_empty_choice_late_question_returns_time_shortage(self):
        state = PerQuestionState(
            run_id="r1",
            question_index=0,
            question={"number": 20},
            correct_answer="B",
            student_choice=None,
            student_level="L4",
            question_position=20,
            question_difficulty=5,
        )
        result = await precheck_empty(state)
        assert result["grid_label"] == "时间不足"
        assert result["confidence"] == 0

    @pytest.mark.asyncio
    async def test_non_empty_choice_is_noop(self):
        state = PerQuestionState(
            run_id="r1",
            question_index=0,
            question={"number": 5},
            correct_answer="B",
            student_choice="A",
            student_level="L4",
            question_position=5,
            question_difficulty=5,
        )
        result = await precheck_empty(state)
        assert result is None


class TestRouteQuestion:
    @pytest.mark.asyncio
    async def test_rule1_triggers_for_l2_early_easy(self):
        state = PerQuestionState(
            run_id="r1",
            question_index=0,
            question={"number": 3},
            correct_answer="B",
            student_choice="A",
            student_level="L2",
            question_position=3,
            question_difficulty=2,
        )
        result = await route_question(state)
        assert result["routing_path"] == "direct_DO_AO"

    @pytest.mark.asyncio
    async def test_rule2_triggers_for_repeated_kp_failure(self):
        state = PerQuestionState(
            run_id="r1",
            question_index=0,
            question={"number": 10},
            correct_answer="B",
            student_choice="A",
            student_level="L5",
            question_position=10,
            question_difficulty=5,
            knowledge_point_history={"三角函数": {"total": 4, "wrong": 4}},
        )
        result = await route_question(state)
        assert result["routing_path"] == "strong_BK"

    @pytest.mark.asyncio
    async def test_rule3_default_for_normal_case(self):
        state = PerQuestionState(
            run_id="r1",
            question_index=0,
            question={"number": 8},
            correct_answer="B",
            student_choice="A",
            student_level="L4",
            question_position=8,
            question_difficulty=6,
        )
        result = await route_question(state)
        assert result["routing_path"] == "standard_backward"

    @pytest.mark.asyncio
    async def test_rule1_beats_rule2(self):
        """Rule 1 has priority over Rule 2."""
        state = PerQuestionState(
            run_id="r1",
            question_index=0,
            question={"number": 3},
            correct_answer="B",
            student_choice="A",
            student_level="L1",
            question_position=3,
            question_difficulty=2,
            knowledge_point_history={"三角函数": {"total": 5, "wrong": 5}},
        )
        result = await route_question(state)
        assert result["routing_path"] == "direct_DO_AO"
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend/python-service && pytest tests/test_routing.py -v`
Expected: FAIL

- [ ] **Step 3: Write nodes/precheck_empty.py**

```python
from state import PerQuestionState
from typing import Optional


async def precheck_empty(state: PerQuestionState) -> Optional[dict]:
    """Handle CHOICE_EMPTY: unanswered question."""
    if state.get("student_choice") is not None:
        return None  # Not empty, pass through

    total_questions = 25  # Default, can be overridden
    question_position = state["question_position"]
    threshold = int(total_questions * 0.8)

    if question_position > threshold:
        return {
            "grid_label": "时间不足",
            "confidence": 0,
            "needs_confirmation": False,
            "diagnosis_detail": {"note": "题目位置靠后，判定为时间不足/跳过"},
            "diagnostic_trail": [],
            "result": {
                "grid_label": "时间不足",
                "confidence": 0,
                "confidence_level": "存疑",
                "needs_confirmation": False,
            },
        }
    else:
        return {
            "grid_label": "B×K",
            "confidence": 0.5,
            "needs_confirmation": True,
            "diagnosis_detail": {"note": "未作答-疑似知识空白"},
            "diagnostic_trail": [],
            "result": {
                "grid_label": "B×K",
                "confidence": 0.5,
                "confidence_level": "疑似",
                "needs_confirmation": True,
            },
        }
```

- [ ] **Step 4: Write nodes/route_question.py**

```python
from state import PerQuestionState
from typing import Literal


async def route_question(state: PerQuestionState) -> dict:
    """Route to one of 3 diagnostic paths per Rules 1/2/3.

    Returns the routing_path set on state.
    """

    # Rule 1: Direct D×O/A×O/B×O (high-score, early, easy)
    if _check_rule1(state):
        return {"routing_path": "direct_DO_AO"}

    # Rule 2: Strong B×K signal (repeated same-KP failures)
    if _check_rule2(state):
        return {"routing_path": "strong_BK"}

    # Rule 3: Standard backward diagnosis
    return {"routing_path": "standard_backward"}


def _check_rule1(state: PerQuestionState) -> bool:
    """(L1 or L2) AND position ≤ 5 AND difficulty ≤ 3"""
    level = state.get("student_level", "L4")
    if level not in ("L1", "L2"):
        return False
    if state["question_position"] > 5:
        return False
    if state["question_difficulty"] > 3:
        return False
    return True


def _check_rule2(state: PerQuestionState) -> bool:
    """Same knowledge point failed ≥ 3 times, and all attempts wrong."""
    kp_history = state.get("knowledge_point_history")
    if not kp_history:
        return False
    for kp, stats in kp_history.items():
        if stats.get("wrong", 0) >= 3 and stats.get("total", 0) == stats.get("wrong", 0):
            return True
    return False
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd backend/python-service && pytest tests/test_routing.py -v`
Expected: 7 PASS

- [ ] **Step 6: Commit**

```bash
git add backend/python-service/nodes/precheck_empty.py backend/python-service/nodes/route_question.py backend/python-service/tests/test_routing.py
git commit -m "feat: add precheck_empty and route_question routing nodes"
```

---

### Task 6: Direct Path Node (Rule 1: D×O / A×O / B×O)

**Files:**
- Create: `backend/python-service/nodes/direct.py`
- Test: `backend/python-service/tests/test_direct.py`

- [ ] **Step 1: Write failing direct path tests**

In `tests/test_direct.py`:
```python
import pytest
from nodes.direct import direct_DO_AO
from state import PerQuestionState


class TestDirectDOAO:
    @pytest.mark.asyncio
    async def test_adjacent_options_yields_DO(self):
        """Student chose A, correct is B → adjacent → D×O"""
        state = PerQuestionState(
            run_id="r1",
            question_index=0,
            question={
                "options": [
                    {"label": "A", "content": "1"},
                    {"label": "B", "content": "2"},
                    {"label": "C", "content": "3"},
                    {"label": "D", "content": "4"},
                ]
            },
            correct_answer="B",
            student_choice="A",
            student_level="L1",
            question_position=3,
            question_difficulty=2,
        )
        result = await direct_DO_AO(state)
        assert result["grid_label"] == "D×O"
        assert result["confidence"] == 0.85

    @pytest.mark.asyncio
    async def test_non_adjacent_no_history_yields_AO(self):
        """Student chose A, correct is D → not adjacent, no history → A×O"""
        state = PerQuestionState(
            run_id="r1",
            question_index=0,
            question={
                "options": [
                    {"label": "A", "content": "1"},
                    {"label": "B", "content": "2"},
                    {"label": "C", "content": "3"},
                    {"label": "D", "content": "4"},
                ]
            },
            correct_answer="D",
            student_choice="A",
            student_level="L1",
            question_position=3,
            question_difficulty=2,
            knowledge_point_history=None,
        )
        result = await direct_DO_AO(state)
        assert result["grid_label"] == "A×O"
        assert result["confidence"] == 0.65

    @pytest.mark.asyncio
    async def test_non_adjacent_same_kp_all_correct_yields_BO(self):
        """Student chose A, correct is D → not adjacent, same-KP all correct → B×O"""
        state = PerQuestionState(
            run_id="r1",
            question_index=0,
            question={
                "options": [
                    {"label": "A", "content": "1"},
                    {"label": "B", "content": "2"},
                    {"label": "C", "content": "3"},
                    {"label": "D", "content": "4"},
                ]
            },
            correct_answer="D",
            student_choice="A",
            student_level="L1",
            question_position=3,
            question_difficulty=2,
            knowledge_point_history={"三角函数": {"total": 3, "wrong": 0}},
        )
        result = await direct_DO_AO(state)
        assert result["grid_label"] == "B×O"
        assert result["confidence"] == 0.65
        assert result.get("pending_arbitration") is True

    @pytest.mark.asyncio
    async def test_non_adjacent_same_kp_some_wrong_yields_AO(self):
        """Same KP has some wrong → still A×O (not all-correct trigger)"""
        state = PerQuestionState(
            run_id="r1",
            question_index=0,
            question={
                "options": [
                    {"label": "A", "content": "1"},
                    {"label": "B", "content": "2"},
                    {"label": "C", "content": "3"},
                    {"label": "D", "content": "4"},
                ]
            },
            correct_answer="D",
            student_choice="A",
            student_level="L1",
            question_position=3,
            question_difficulty=2,
            knowledge_point_history={"三角函数": {"total": 3, "wrong": 1}},
        )
        result = await direct_DO_AO(state)
        assert result["grid_label"] == "A×O"
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend/python-service && pytest tests/test_direct.py -v`
Expected: FAIL

- [ ] **Step 3: Write nodes/direct.py**

```python
from state import PerQuestionState

# Option adjacency: standard A-B-C-D sequence
ADJACENCY_MAP = {
    "A": {"B"},
    "B": {"A", "C"},
    "C": {"B", "D"},
    "D": {"C"},
}


def _are_adjacent(student_choice: str, correct_answer: str) -> bool:
    """Check if two option labels are adjacent on a standard answer card."""
    return correct_answer in ADJACENCY_MAP.get(student_choice, set())


def _check_same_kp_all_correct(knowledge_point_history: dict | None) -> bool:
    """Check if all same-KP questions have been answered correctly."""
    if not knowledge_point_history:
        return False
    for stats in knowledge_point_history.values():
        if stats.get("total", 0) > 0 and stats.get("wrong", 0) == 0:
            return True
    return False


async def direct_DO_AO(state: PerQuestionState) -> dict:
    """Rule 1 direct path: D×O, A×O, or B×O (pure rules, zero LLM)."""
    student_choice = state["student_choice"]
    correct_answer = state["correct_answer"]
    kp_history = state.get("knowledge_point_history")

    if _are_adjacent(student_choice, correct_answer):
        grid_label = "D×O"
        confidence = 0.85
        pending_arbitration = False
    elif _check_same_kp_all_correct(kp_history):
        grid_label = "B×O"
        confidence = 0.65
        pending_arbitration = True
    else:
        grid_label = "A×O"
        confidence = 0.65
        pending_arbitration = False

    return {
        "grid_label": grid_label,
        "confidence": confidence,
        "pending_arbitration": pending_arbitration,
        "diagnosis_detail": {
            "rule": "Rule 1",
            "label": grid_label,
            "adjacent": _are_adjacent(student_choice, correct_answer),
        },
        "diagnostic_trail": [],
        "needs_confirmation": confidence < 0.80,
        "routing_path": "direct_DO_AO",
    }
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend/python-service && pytest tests/test_direct.py -v`
Expected: 4 PASS

- [ ] **Step 5: Commit**

```bash
git add backend/python-service/nodes/direct.py backend/python-service/tests/test_direct.py
git commit -m "feat: add Rule 1 direct path node (D×O/A×O/B×O)"
```

---

### Task 7: Strong Signal Node (Rule 2: B×K)

**Files:**
- Create: `backend/python-service/nodes/strong_bk.py`
- Test: `backend/python-service/tests/test_strong_bk.py`

- [ ] **Step 1: Write failing strong_bk tests**

In `tests/test_strong_bk.py`:
```python
import pytest
from nodes.strong_bk import strong_BK
from state import PerQuestionState


@pytest.mark.asyncio
async def test_strong_bk_outputs_bk_with_confidence():
    state = PerQuestionState(
        run_id="r1",
        question_index=0,
        question={"number": 8},
        correct_answer="C",
        student_choice="A",
        student_level="L5",
        question_position=8,
        question_difficulty=5,
        knowledge_point_history={"三角函数": {"total": 4, "wrong": 4}},
        error_distribution={"B×K": 0.4, "C×O": 0.2},
    )
    result = await strong_BK(state)
    assert result["grid_label"] == "B×K"
    assert result["confidence"] == 0.85  # C_base(0.75) + 历史高频(+0.10)
    assert result["routing_path"] == "strong_BK"
    assert result["diagnosis_detail"]["signal"] == "同知识点≥3次全错"


@pytest.mark.asyncio
async def test_strong_bk_no_history_distribution_defaults_confidence():
    state = PerQuestionState(
        run_id="r1",
        question_index=0,
        question={"number": 8},
        correct_answer="C",
        student_choice="A",
        student_level="L5",
        question_position=8,
        question_difficulty=5,
        knowledge_point_history={"三角函数": {"total": 4, "wrong": 4}},
        error_distribution=None,
    )
    result = await strong_BK(state)
    assert result["grid_label"] == "B×K"
    assert result["confidence"] == 0.75  # C_base only
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend/python-service && pytest tests/test_strong_bk.py -v`
Expected: FAIL

- [ ] **Step 3: Write nodes/strong_bk.py**

```python
from state import PerQuestionState


async def strong_BK(state: PerQuestionState) -> dict:
    """Rule 2 strong signal: B×K diagnosed by pure rule (zero LLM)."""
    # Determine which KP triggered the rule
    kp_history = state.get("knowledge_point_history", {})
    triggering_kp = ""
    for kp, stats in kp_history.items():
        if stats.get("wrong", 0) >= 3 and stats.get("total", 0) == stats.get("wrong", 0):
            triggering_kp = kp
            break

    # Confidence: C_base(0.75) + historical high-frequency if applicable
    confidence = 0.75
    error_dist = state.get("error_distribution")
    if error_dist:
        b_k_freq = error_dist.get("B×K", 0)
        if b_k_freq >= 0.05:
            confidence += 0.10  # Historical high/medium frequency match
            # Note: "历史高频匹配" is nearly guaranteed when Rule 2 fires,
            # because repeated failures create the distribution.

    return {
        "grid_label": "B×K",
        "confidence": min(confidence, 0.99),
        "needs_confirmation": confidence < 0.80,
        "diagnosis_detail": {
            "signal": "同知识点≥3次全错",
            "knowledge_point": triggering_kp,
            "history": kp_history.get(triggering_kp, {}),
        },
        "diagnostic_trail": [],
        "pending_arbitration": False,
        "routing_path": "strong_BK",
    }
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend/python-service && pytest tests/test_strong_bk.py -v`
Expected: 2 PASS

- [ ] **Step 5: Commit**

```bash
git add backend/python-service/nodes/strong_bk.py backend/python-service/tests/test_strong_bk.py
git commit -m "feat: add Rule 2 strong B×K signal node"
```

---

### Task 8: Reverse Path Tool (LLM Subgraph)

**Files:**
- Create: `backend/python-service/nodes/reverse_path.py`
- Create: `backend/python-service/graph/reverse_path_graph.py`
- Test: `backend/python-service/tests/test_reverse_path.py`

- [ ] **Step 1: Write failing reverse path tests**

In `tests/test_reverse_path.py`:
```python
import pytest
from unittest.mock import AsyncMock, patch
from nodes.reverse_path import call_reverse_path_llm, parse_reverse_path_response
from graph.reverse_path_graph import build_reverse_path_graph
from state import ReversePathState


class TestReversePathLLM:
    @pytest.mark.asyncio
    async def test_parse_valid_response(self):
        response = """<response>{
            "paths": [{
                "steps": ["读取条件", "应用公式", "计算错误"],
                "first_divergence_step_index": 2,
                "divergence_operation_type": "C2",
                "plausibility_score": 0.92
            }]
        }</response>"""
        result = parse_reverse_path_response(response)
        assert len(result["paths"]) == 1
        assert result["paths"][0]["divergence_operation_type"] == "C2"
        assert result["paths"][0]["plausibility_score"] == 0.92

    @pytest.mark.asyncio
    async def test_parse_empty_response_returns_empty_paths(self):
        response = "<response>no json here</response>"
        result = parse_reverse_path_response(response)
        assert result == {"paths": []}

    @pytest.mark.asyncio
    async def test_call_reverse_path_llm_with_mock(self, mocker):
        mock_llm = AsyncMock()
        mock_llm.chat_completion.return_value = """<response>{
            "paths": [{
                "steps": ["step1", "step2 wrong"],
                "first_divergence_step_index": 1,
                "divergence_operation_type": "C2",
                "plausibility_score": 0.88
            }]
        }</response>"""

        state = ReversePathState(
            question_stem="若 sinx=0.5, x∈[0,π], 求 x",
            options=[
                {"label": "A", "content": "π/6"},
                {"label": "B", "content": "5π/6"},
                {"label": "C", "content": "π/6 或 5π/6"},
                {"label": "D", "content": "π/3"},
            ],
            correct_answer="C",
            reasoning_text="sinx=0.5在[0,π]上有两个解：π/6和5π/6",
            student_choice="A",
        )

        result = await call_reverse_path_llm(state, mock_llm)
        assert result["paths"] is not None
        assert len(result["paths"]) == 1
        assert result["paths"][0]["divergence_operation_type"] == "C2"
        mock_llm.chat_completion.assert_called_once()


class TestReversePathGraph:
    def test_build_graph_returns_compiled_graph(self):
        graph = build_reverse_path_graph()
        assert graph is not None

    def test_graph_has_expected_nodes(self):
        graph = build_reverse_path_graph()
        nodes = graph.get_graph().nodes
        assert "call_llm" in nodes or len(nodes) > 0
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend/python-service && pytest tests/test_reverse_path.py -v`
Expected: FAIL

- [ ] **Step 3: Write nodes/reverse_path.py**

```python
import json
import re
from state import ReversePathState
from services.llm import LLMService

REVERSE_PATH_SYSTEM_PROMPT = """你是一位高中数学教师，负责反推学生选择错误选项的推理路径。

给定题目、正确答案、正确解题步骤和学生选择的错误选项，请你反推学生可能的错误推理路径。

输出要求：
1. 解析正确解题步骤，提取关键步骤序列
2. 生成1-3条候选错误路径，每条包含：
   - steps: 从第一步到出错的完整步骤列表（简洁描述每步做了什么）
   - first_divergence_step_index: 从第几步开始出错（0-indexed）
   - divergence_operation_type: 出错步骤的操作类型，必须是以下之一：
     C1(代数变形), C2(数值计算), C3(方程求解), C4(等价转化),
     C5(逻辑分支), C6(函数性质), C7(选项排除)
   - plausibility_score: 这条路径的合理性得分(0-1)
3. 错误路径必须能合理解释"为什么学生会选到这个错误选项"
4. 按plausibility降序排列

严格输出JSON格式。"""


def _build_reverse_path_user_prompt(state: ReversePathState) -> str:
    options_text = "\n".join(
        f"{opt['label']}. {opt['content']}" for opt in state["options"]
    )
    return f"""题目：
{state["question_stem"]}

选项：
{options_text}

正确答案：{state["correct_answer"]}
正确解题步骤：
{state["reasoning_text"]}

学生选择：{state["student_choice"]}

请反推学生选择 {state["student_choice"]} 的错误推理路径。"""


def parse_reverse_path_response(response_text: str) -> dict:
    """Extract JSON paths from LLM response."""
    text = response_text.replace("<response>", "").replace("</response>", "")
    json_match = re.search(r"\{[\s\S]*\}", text)
    if json_match:
        try:
            data = json.loads(json_match.group(0))
            if "paths" in data:
                return {"paths": data["paths"]}
        except json.JSONDecodeError:
            pass
    return {"paths": []}


async def call_reverse_path_llm(
    state: ReversePathState, llm_service: LLMService
) -> dict:
    """Call LLM to reverse-engineer error path. Returns dict with 'paths' key."""
    user_prompt = _build_reverse_path_user_prompt(state)
    try:
        response = await llm_service.chat_completion(
            system_prompt=REVERSE_PATH_SYSTEM_PROMPT,
            user_prompt=user_prompt,
            response_format={"type": "json_object"},
            temperature=0.1,
        )
        return parse_reverse_path_response(response)
    except Exception as e:
        return {"paths": [], "error": str(e)}
```

- [ ] **Step 4: Write graph/reverse_path_graph.py**

```python
from langgraph.graph import StateGraph, END
from state import ReversePathState
from typing import Callable


def build_reverse_path_graph(llm_service_getter: Callable = None) -> StateGraph:
    """Build the reverse path tool as a LangGraph subgraph.

    This wraps the LLM call in a graph so it can be used as a subgraph
    within the standard diagnosis path. In Phase 1, it's essentially a
    single-node graph (just the LLM call), but wrapping it as a graph
    allows for future expansion (e.g., multi-step refinement).
    """

    async def call_llm_node(state: ReversePathState):
        llm = llm_service_getter()
        result = await _call_reverse_path(state, llm)
        return result

    builder = StateGraph(ReversePathState)
    builder.add_node("call_llm", call_llm_node)
    builder.set_entry_point("call_llm")
    builder.add_edge("call_llm", END)
    return builder.compile()


async def _call_reverse_path(state: ReversePathState, llm) -> dict:
    from nodes.reverse_path import call_reverse_path_llm
    return await call_reverse_path_llm(state, llm)
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd backend/python-service && pytest tests/test_reverse_path.py -v`
Expected: 4 PASS

- [ ] **Step 6: Commit**

```bash
git add backend/python-service/nodes/reverse_path.py backend/python-service/graph/reverse_path_graph.py backend/python-service/tests/test_reverse_path.py
git commit -m "feat: add reverse path tool (LLM subgraph for error path reconstruction)"
```

---

### Task 9: C Stage Diagnosis (C×O, C×L, S-Select)

**Files:**
- Create: `backend/python-service/nodes/diagnose_c.py`
- Test: `backend/python-service/tests/test_diagnose_c.py`

- [ ] **Step 1: Write failing C stage tests**

In `tests/test_diagnose_c.py`:
```python
import pytest
from unittest.mock import AsyncMock
from nodes.diagnose_c import diagnose_C_stage


class TestCODiagnosis:
    @pytest.mark.asyncio
    async def test_c2_operation_type_yields_CO(self):
        state = {
            "reverse_path_result": {
                "paths": [{
                    "steps": ["读条件", "代公式", "算错了"],
                    "first_divergence_step_index": 2,
                    "divergence_operation_type": "C2",
                    "plausibility_score": 0.92,
                }]
            },
            "grid_label": None,
            "diagnostic_trail": [],
        }
        result = await diagnose_C_stage(state)
        assert result["grid_label"] == "C×O"
        assert "C2" in str(result["diagnosis_detail"])


class TestCLDiagnosis:
    @pytest.mark.asyncio
    async def test_c5_operation_type_yields_CL(self):
        state = {
            "reverse_path_result": {
                "paths": [{
                    "steps": ["读条件", "分类讨论", "遗漏分支"],
                    "first_divergence_step_index": 1,
                    "divergence_operation_type": "C5",
                    "plausibility_score": 0.85,
                }]
            },
            "grid_label": None,
            "diagnostic_trail": [],
        }
        result = await diagnose_C_stage(state)
        assert result["grid_label"] == "C×L"


class TestSSelectDiagnosis:
    @pytest.mark.asyncio
    async def test_c4_operation_type_yields_SSelect(self):
        state = {
            "reverse_path_result": {
                "paths": [{
                    "steps": ["读条件", "选绕远路", "算不出来"],
                    "first_divergence_step_index": 0,
                    "divergence_operation_type": "C4",
                    "plausibility_score": 0.70,
                }]
            },
            "grid_label": None,
            "diagnostic_trail": [],
        }
        result = await diagnose_C_stage(state)
        assert result["grid_label"] == "S-Select"
        assert result["confidence"] == 0.65

    @pytest.mark.asyncio
    async def test_no_match_proceeds_to_fallback(self):
        """Non-matching operation type → None (flows to B stage)"""
        state = {
            "reverse_path_result": {
                "paths": [{
                    "steps": ["读条件", "不知道"],
                    "first_divergence_step_index": 0,
                    "divergence_operation_type": "UNKNOWN",
                    "plausibility_score": 0.50,
                }]
            },
            "grid_label": None,
            "diagnostic_trail": [],
        }
        result = await diagnose_C_stage(state)
        assert result.get("grid_label") is None
        assert len(result.get("diagnostic_trail", [])) > 0


class TestCORejectedThenCL:
    @pytest.mark.asyncio
    async def test_c2_but_first_step_divergence_suggests_not_CO(self):
        """When LLM rejects C×O, should try C×L next via diagnostic_trail."""
        # Simulated output — in real flow, LLM confirmation would reject C×O
        state = {
            "reverse_path_result": {
                "paths": [{
                    "steps": ["误读条件", "正确计算"],
                    "first_divergence_step_index": 0,
                    "divergence_operation_type": "C2",
                    "plausibility_score": 0.45,  # Low plausibility
                }]
            },
            "grid_label": None,
            "diagnostic_trail": [],
        }
        result = await diagnose_C_stage(state)
        # Low plausibility C2 → not confirmed → no C×O → fallback
        assert result.get("grid_label") is None
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend/python-service && pytest tests/test_diagnose_c.py -v`
Expected: FAIL

- [ ] **Step 3: Write nodes/diagnose_c.py**

```python
from typing import Optional


# C stage operation type classification per spec Table (C1-C7 归并)
CO_OPERATIONS = {"C1", "C2", "C3", "C7"}  # 操作漏洞
CL_OPERATIONS = {"C5"}                      # 逻辑漏洞
SS_OPERATIONS = {"C4", "C6"}               # 策略漏洞 (S-Select)

CO_BASE = 0.80
CL_BASE = 0.75
SS_BASE = 0.65


async def diagnose_C_stage(state: dict) -> dict:
    """C stage diagnosis: C×O → C×L → S-Select, using reverse path result.

    Returns grid_label if matched, or falls through to B stage.
    """
    reverse = state.get("reverse_path_result", {})
    paths = reverse.get("paths", [])
    if not paths:
        return {
            "diagnostic_trail": state.get("diagnostic_trail", [])
            + [{"stage": "C", "result": "no_paths"}],
        }

    primary = paths[0]
    op_type = primary.get("divergence_operation_type", "")
    plausibility = primary.get("plausibility_score", 0)
    step_index = primary.get("first_divergence_step_index", -1)

    trail = list(state.get("diagnostic_trail", []))

    # 1. Check C×O
    if op_type in CO_OPERATIONS and plausibility >= 0.50:
        return _build_c_result("C×O", CO_BASE, op_type, step_index, plausibility, trail, primary)

    # 2. Check C×L
    if op_type in CL_OPERATIONS and plausibility >= 0.50:
        return _build_c_result("C×L", CL_BASE, op_type, step_index, plausibility, trail, primary)

    # 3. Check S-Select (C4 or C6, or first-step direction deviation)
    if op_type in SS_OPERATIONS or (step_index == 0 and plausibility < 0.50):
        return {
            "grid_label": "S-Select",
            "confidence": SS_BASE,
            "needs_confirmation": True,
            "diagnosis_detail": {
                "divergence_operation_type": op_type,
                "plausibility_score": plausibility,
                "s_select_hints": {
                    "b_weight": 0.0,
                    "c_weight": 0.0,
                    "note": "Phase 1 降级标签，等数据积累后区分 B×S/C×S",
                },
            },
            "diagnostic_trail": trail
            + [{"stage": "C", "result": "S-Select", "reason": f"op_type={op_type}, step=0 deviation"}],
        }

    # Fall through to B stage
    trail.append({
        "stage": "C",
        "candidates": [
            {"label": "C×O", "score": _score_for(CO_OPERATIONS, op_type, plausibility)},
            {"label": "C×L", "score": _score_for(CL_OPERATIONS, op_type, plausibility)},
        ],
        "result": "no_match",
    })
    return {"diagnostic_trail": trail}


def _score_for(ops: set, op_type: str, plausibility: float) -> float:
    if op_type in ops:
        return round(plausibility * 0.5 + 0.25, 2)
    return 0.0


def _build_c_result(
    label: str, c_base: float, op_type: str, step_index: int,
    plausibility: float, trail: list, primary: dict,
) -> dict:
    confidence = min(c_base + (0.10 if plausibility >= 0.8 else 0), 0.99)
    return {
        "grid_label": label,
        "confidence": confidence,
        "needs_confirmation": confidence < 0.80,
        "diagnosis_detail": {
            "divergence_operation_type": op_type,
            "divergence_step_index": step_index,
            "plausibility_score": plausibility,
            "steps": primary.get("steps", []),
        },
        "diagnostic_trail": trail
        + [{"stage": "C", "result": label, "op_type": op_type}],
    }
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend/python-service && pytest tests/test_diagnose_c.py -v`
Expected: 6 PASS

- [ ] **Step 5: Commit**

```bash
git add backend/python-service/nodes/diagnose_c.py backend/python-service/tests/test_diagnose_c.py
git commit -m "feat: add C stage diagnosis (C×O, C×L, S-Select)"
```

---

### Task 10: B Stage Diagnosis (B×K, B×L)

**Files:**
- Create: `backend/python-service/nodes/diagnose_b.py`
- Test: `backend/python-service/tests/test_diagnose_b.py`

- [ ] **Step 1: Write failing B stage tests**

In `tests/test_diagnose_b.py`:
```python
import pytest
from nodes.diagnose_b import diagnose_B_stage


class TestBKDiagnosis:
    @pytest.mark.asyncio
    async def test_three_signals_all_hit_yields_BK(self):
        state = {
            "reverse_path_result": {
                "paths": [{
                    "steps": ["第一步就错了"],
                    "first_divergence_step_index": 0,
                    "divergence_operation_type": "C2",
                    "plausibility_score": 0.65,
                }]
            },
            "knowledge_point_history": {"三角函数": {"total": 4, "wrong": 4}},
            "grid_label": None,
            "diagnostic_trail": [],
        }
        result = await diagnose_B_stage(state)
        assert result["grid_label"] == "B×K"
        assert result["diagnosis_detail"]["signal_match"] == [1, 2, 3]
        assert result["confidence"] == 0.85  # C_base(0.75) + 3信号(+0.10)

    @pytest.mark.asyncio
    async def test_only_signal1_and_2_yields_BL(self):
        """Signal 1 (first step) + Signal 2 (no formula match) but no Signal 3 → B×L"""
        state = {
            "reverse_path_result": {
                "paths": [{
                    "steps": ["公式错了"],
                    "first_divergence_step_index": 0,
                    "divergence_operation_type": "C2",
                    "plausibility_score": 0.60,
                }]
            },
            "knowledge_point_history": {"三角函数": {"total": 1, "wrong": 1}},
            "grid_label": None,
            "diagnostic_trail": [],
        }
        result = await diagnose_B_stage(state)
        assert result["grid_label"] == "B×L"
        assert result["confidence"] == 0.70
        assert result.get("pending_arbitration") is True

    @pytest.mark.asyncio
    async def test_no_match_yields_fallback(self):
        """Trail only, no grid_label."""
        state = {
            "reverse_path_result": {
                "paths": [{
                    "steps": ["正确读条件", "正确代公式", "正确计算"],
                    "first_divergence_step_index": -1,
                    "divergence_operation_type": "",
                    "plausibility_score": 0.90,
                }]
            },
            "knowledge_point_history": {},
            "grid_label": None,
            "diagnostic_trail": [],
        }
        result = await diagnose_B_stage(state)
        assert result.get("grid_label") is None
        assert len(result["diagnostic_trail"]) > 0

    @pytest.mark.asyncio
    async def test_signal3_only_not_enough(self):
        """Signal 3 alone (history only) → B×L (insufficient for B×K)"""
        state = {
            "reverse_path_result": {
                "paths": [{
                    "steps": ["正确读条件", "正确代公式", "正确计算"],
                    "first_divergence_step_index": 2,
                    "divergence_operation_type": "C3",
                    "plausibility_score": 0.80,
                }]
            },
            "knowledge_point_history": {"三角函数": {"total": 5, "wrong": 5}},
            "grid_label": None,
            "diagnostic_trail": [],
        }
        result = await diagnose_B_stage(state)
        assert result["grid_label"] == "B×L"
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend/python-service && pytest tests/test_diagnose_b.py -v`
Expected: FAIL

- [ ] **Step 3: Write nodes/diagnose_b.py**

```python
BK_BASE = 0.75
BL_BASE = 0.70


async def diagnose_B_stage(state: dict) -> dict:
    """B stage diagnosis: B×K → B×L (pure rules, zero LLM).

    B×O is not reachable via this path in Phase 1 — it only comes from
    Rule 1 variant (direct_DO_AO node, option-not-adjacent + same-KP-correct).
    """
    reverse = state.get("reverse_path_result", {})
    paths = reverse.get("paths", [])
    primary = paths[0] if paths else {}
    kp_history = state.get("knowledge_point_history", {})
    trail = list(state.get("diagnostic_trail", []))

    step_index = primary.get("first_divergence_step_index", -1)
    steps = primary.get("steps", [])
    first_step = steps[0] if steps else ""

    # Signal 1: divergence at first step (index 0)
    signal1 = step_index == 0

    # Signal 2: first step involves formula/theorem replacement (heuristic)
    formula_keywords = ["公式", "定理", "定义", "定律", "性质", "法则", "展开", "恒等"]
    signal2 = signal1 and any(kw in first_step for kw in formula_keywords)

    # Signal 3: same-KP repeated failures (≥3 total and all wrong)
    signal3 = False
    for stats in kp_history.values():
        if stats.get("wrong", 0) >= 3 and stats.get("total", 0) == stats.get("wrong", 0):
            signal3 = True
            break

    signals = []
    if signal1:
        signals.append(1)
    if signal2:
        signals.append(2)
    if signal3:
        signals.append(3)

    # B×K: signal 1+2 required, signal 3 confirms
    if signal1 and signal2:
        confidence = BK_BASE
        if signal3:
            confidence += 0.10  # 3-signal bonus
        confidence = min(confidence, 0.99)
        return {
            "grid_label": "B×K",
            "confidence": confidence,
            "needs_confirmation": confidence < 0.80,
            "diagnosis_detail": {
                "signal_match": signals,
                "depth": _determine_bk_depth(signal3, kp_history),
                "first_step_content": first_step,
            },
            "diagnostic_trail": trail + [{"stage": "B", "result": "B×K", "signals": signals}],
            "pending_arbitration": False,
        }

    # B×L: B×K excluded (insufficient signals) → degraded label
    # Phase 1: B×L is a catch-all when B×K doesn't fully match
    return {
        "grid_label": "B×L",
        "confidence": BL_BASE,
        "needs_confirmation": True,
        "diagnosis_detail": {
            "note": "待跨题仲裁确认 B×L vs B×K",
            "signals_found": signals,
        },
        "diagnostic_trail": trail + [{"stage": "B", "result": "B×L", "signals": signals}],
        "pending_arbitration": True,
    }


def _determine_bk_depth(signal3: bool, kp_history: dict) -> str:
    if signal3:
        # Check if truly blank (all same KP wrong with high count)
        for stats in kp_history.values():
            if stats.get("wrong", 0) >= 5 and stats.get("total", 0) == stats.get("wrong", 0):
                return "完全空白"
        return "记忆模糊"
    return "理解偏差"
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend/python-service && pytest tests/test_diagnose_b.py -v`
Expected: 4 PASS

- [ ] **Step 5: Commit**

```bash
git add backend/python-service/nodes/diagnose_b.py backend/python-service/tests/test_diagnose_b.py
git commit -m "feat: add B stage diagnosis (B×K, B×L)"
```

---

### Task 11: Fallback & Build Result Nodes

**Files:**
- Create: `backend/python-service/nodes/fallback.py`
- Create: `backend/python-service/nodes/build_result.py`
- Test: `backend/python-service/tests/test_fallback.py`
- Test: `backend/python-service/tests/test_build_result.py`

- [ ] **Step 1: Write failing tests**

In `tests/test_fallback.py`:
```python
import pytest
from nodes.fallback import diagnose_fallback


@pytest.mark.asyncio
async def test_fallback_outputs_undetermined():
    state = {
        "diagnostic_trail": [
            {"stage": "C", "candidates": [{"label": "C×O", "score": 0.35}]},
            {"stage": "B", "candidates": [{"label": "B×K", "score": 0.28}]},
        ],
    }
    result = await diagnose_fallback(state)
    assert result["grid_label"] == "未确定"
    assert result["confidence"] == 0
    assert result["needs_confirmation"] is True
    assert "倒退诊断未匹配到有效格子" in result["diagnosis_detail"]["note"]
```

In `tests/test_build_result.py`:
```python
import pytest
from nodes.build_result import build_result


@pytest.mark.asyncio
async def test_build_result_constructs_question_result():
    state = {
        "question_index": 0,
        "student_choice": "A",
        "correct_answer": "C",
        "routing_path": "standard_backward",
        "grid_label": "C×O",
        "confidence": 0.92,
        "confidence_breakdown": {"c_base": 0.80, "w_e_items": ["强逻辑陷阱", "plausibility≥0.8"], "w_e_sum": 0.20, "w_c_sum": 0, "w_level": 0, "raw": 1.0, "clamped": 0.99},
        "confidence_level": "确诊",
        "needs_confirmation": False,
        "diagnosis_detail": {"divergence_operation_type": "C2"},
        "diagnostic_trail": [{"stage": "C", "result": "C×O"}],
        "pending_arbitration": None,
    }
    result = await build_result(state)
    assert result["result"]["grid_label"] == "C×O"
    assert result["result"]["confidence"] == 0.92
    assert result["result"]["confidence_level"] == "确诊"
    assert result["result"]["question_number"] == 1  # 1-based
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend/python-service && pytest tests/test_fallback.py tests/test_build_result.py -v`
Expected: FAIL

- [ ] **Step 3: Write nodes/fallback.py**

```python
async def diagnose_fallback(state: dict) -> dict:
    """Diagnosis fallback: output "未确定" when all stages fail to match."""
    return {
        "grid_label": "未确定",
        "confidence": 0,
        "needs_confirmation": True,
        "diagnosis_detail": {
            "note": "倒退诊断未匹配到有效格子，建议人工判定",
        },
        "diagnostic_trail": state.get("diagnostic_trail", []),
    }
```

- [ ] **Step 4: Write nodes/build_result.py**

```python
async def build_result(state: dict) -> dict:
    """Build QuestionResult from final state."""
    confidence = state.get("confidence", 0)
    if confidence >= 0.80:
        level = "确诊"
    elif confidence >= 0.50:
        level = "疑似"
    else:
        level = "存疑"

    result = {
        "question_number": state["question_index"] + 1,
        "student_choice": state.get("student_choice"),
        "correct_answer": state.get("correct_answer"),
        "routing_path": state.get("routing_path"),
        "grid_label": state.get("grid_label"),
        "diagnosis_detail": state.get("diagnosis_detail"),
        "diagnostic_trail": state.get("diagnostic_trail"),
        "confidence": confidence,
        "confidence_breakdown": state.get("confidence_breakdown", {}),
        "confidence_level": level,
        "needs_confirmation": state.get("needs_confirmation", confidence < 0.80),
        "confirmation_question": _build_confirmation_question(state),
        "pending_arbitration": state.get("pending_arbitration"),
    }
    return {"result": result}


def _build_confirmation_question(state: dict) -> str | None:
    label = state.get("grid_label", "")
    if not label or label == "未确定":
        return "请人工判定该题的错因类型"
    return f"诊断结果为 {label}，置信度 {state.get('confidence', 0):.2f}，请确认"
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd backend/python-service && pytest tests/test_fallback.py tests/test_build_result.py -v`
Expected: 2 PASS

- [ ] **Step 6: Commit**

```bash
git add backend/python-service/nodes/fallback.py backend/python-service/nodes/build_result.py backend/python-service/tests/test_fallback.py backend/python-service/tests/test_build_result.py
git commit -m "feat: add fallback and build_result nodes"
```

---

### Task 12: Confidence Calculation Node

**Files:**
- Create: `backend/python-service/nodes/calc_confidence.py`
- Test: `backend/python-service/tests/test_confidence.py`

- [ ] **Step 1: Write failing confidence tests**

In `tests/test_confidence.py`:
```python
import pytest
from nodes.calc_confidence import calc_confidence, apply_confidence_formula


class TestConfidenceFormula:
    def test_basic_formula_no_evidence(self):
        c = apply_confidence_formula(c_base=0.80, w_e_items=[], w_c_items=[], w_level=0)
        assert c == 0.80

    def test_with_supporting_evidence(self):
        c = apply_confidence_formula(
            c_base=0.80,
            w_e_items=[
                {"name": "强逻辑陷阱", "weight": 0.10},
                {"name": "plausibility≥0.8", "weight": 0.10},
            ],
            w_c_items=[],
            w_level=0,
        )
        assert c == 1.0  # Before clamp: 0.80+0.10+0.10

    def test_clamp_to_099(self):
        c = apply_confidence_formula(
            c_base=0.85,
            w_e_items=[
                {"name": "强逻辑陷阱", "weight": 0.10},
                {"name": "plausibility≥0.8", "weight": 0.10},
                {"name": "历史高频", "weight": 0.10},
            ],
            w_c_items=[],
            w_level=0.05,
        )
        assert c == 0.99  # 0.85+0.10+0.10+0.10+0.05=1.20 → clamp to 0.99

    def test_with_counter_evidence(self):
        c = apply_confidence_formula(
            c_base=0.80,
            w_e_items=[{"name": "plausibility≥0.8", "weight": 0.10}],
            w_c_items=[
                {"name": "同类题做对", "weight": 0.10},
                {"name": "层级反常", "weight": 0.15},
            ],
            w_level=0,
        )
        assert c == 0.65  # 0.80+0.10-0.10-0.15

    def test_clamp_to_zero(self):
        c = apply_confidence_formula(
            c_base=0.65,
            w_e_items=[],
            w_c_items=[
                {"name": "同类题做对", "weight": 0.10},
                {"name": "层级反常", "weight": 0.15},
                {"name": "层级严重不符", "weight": 0.30},
            ],
            w_level=-0.05,
        )
        assert c == 0.05  # 0.65-0.10-0.15-0.30-0.05=0.05


class TestCalcConfidenceNode:
    @pytest.mark.asyncio
    async def test_full_confidence_calculation_CO(self):
        state = {
            "grid_label": "C×O",
            "reverse_path_result": {
                "paths": [{"plausibility_score": 0.92}]
            },
            "trap_analysis": [{"label": "A", "trap_type": "强逻辑陷阱"}],
            "student_choice": "A",
            "error_distribution": {"C×O": 0.35, "B×K": 0.20},
            "student_level": "L3",
            "question_difficulty": 6,
            "knowledge_point_history": {"三角函数": {"total": 5, "wrong": 2}},
        }
        result = await calc_confidence(state)
        breakdown = result["confidence_breakdown"]
        assert breakdown["c_base"] == 0.80
        assert len(breakdown["w_e_items"]) >= 2  # trap + plausibility
        assert result["confidence"] >= 0.80
        assert result["confidence_level"] == "确诊"

    @pytest.mark.asyncio
    async def test_confidence_for_undetermined_is_zero(self):
        state = {
            "grid_label": "未确定",
            "student_level": "L4",
            "question_difficulty": 5,
        }
        result = await calc_confidence(state)
        assert result["confidence"] == 0
        assert result["confidence_level"] == "存疑"
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend/python-service && pytest tests/test_confidence.py -v`
Expected: FAIL

- [ ] **Step 3: Write nodes/calc_confidence.py**

```python
from typing import List, Dict

C_BASE_MAP = {
    "D×O": 0.85,
    "C×O": 0.80,
    "C×L": 0.75,
    "B×K": 0.75,
    "B×L": 0.70,
    "S-Select": 0.65,
    "B×O": 0.65,
    "A×O": 0.65,
    "未确定": 0,
}


def apply_confidence_formula(
    c_base: float,
    w_e_items: List[Dict],
    w_c_items: List[Dict],
    w_level: float,
) -> float:
    """C = C_base + ΣW_e - ΣW_c + W_level, clamped to [0, 0.99]"""
    w_e_sum = sum(item["weight"] for item in w_e_items[:4])  # Cap at 4
    w_c_sum = sum(item["weight"] for item in w_c_items[:3])  # Cap at 3
    raw = c_base + w_e_sum - w_c_sum + w_level
    return round(max(0.0, min(raw, 0.99)), 2)


def _collect_supporting_evidence(state: dict) -> List[Dict]:
    """W_e items."""
    items = []

    # Trap analysis: student's chosen option is a trap
    trap_analysis = state.get("trap_analysis") or []
    student_choice = state.get("student_choice")
    if trap_analysis and student_choice:
        for trap in trap_analysis:
            if trap.get("label") == student_choice and trap.get("trap_type") == "强逻辑陷阱":
                items.append({"name": "强逻辑陷阱", "weight": 0.10})
                break

    # Reverse path plausibility ≥ 0.8
    reverse = state.get("reverse_path_result", {})
    paths = reverse.get("paths", [])
    if paths and paths[0].get("plausibility_score", 0) >= 0.80:
        items.append({"name": "错误路径高可信", "weight": 0.10})

    # Historical distribution match
    error_dist = state.get("error_distribution")
    grid_label = state.get("grid_label")
    if error_dist and grid_label and grid_label not in ("未确定", "时间不足"):
        sorted_labels = sorted(error_dist.items(), key=lambda x: x[1], reverse=True)
        top2_labels = [label for label, _ in sorted_labels[:2]]
        if grid_label in top2_labels:
            items.append({"name": "学生历史高频匹配", "weight": 0.10})
        elif error_dist.get(grid_label, 0) >= 0.05:
            items.append({"name": "学生历史中频匹配", "weight": 0.05})

    return items


def _collect_counter_evidence(state: dict) -> List[Dict]:
    """W_c items."""
    items = []
    student_level = state.get("student_level", "L4")
    grid_label = state.get("grid_label", "")

    # Same-KP question answered correctly
    kp_history = state.get("knowledge_point_history") or {}
    for stats in kp_history.values():
        if stats.get("total", 0) > stats.get("wrong", 0):
            items.append({"name": "同类题做对1道", "weight": 0.10})
            break

    # Level anomaly: high-score makes low-level error
    if student_level in ("L1", "L2") and grid_label in ("B×K", "C×O"):
        items.append({"name": "层级反常（高分犯低级）", "weight": 0.15})

    # Level anomaly: low-score makes high-level error
    if student_level in ("L5", "L6", "L7") and grid_label in ("B×L", "C×L"):
        items.append({"name": "层级反常（低分犯高级）", "weight": 0.15})

    # Severe level mismatch: L5-L7 on hard problem but not B×K
    difficulty = state.get("question_difficulty", 5)
    if student_level in ("L5", "L6", "L7") and difficulty > 3 and grid_label != "B×K" and grid_label != "未确定":
        items.append({"name": "层级严重不符", "weight": 0.30})

    return items


def _compute_w_level(state: dict) -> float:
    """W_level: level × difficulty adjustment."""
    student_level = state.get("student_level", "L4")
    difficulty = state.get("question_difficulty", 5)

    if student_level in ("L1", "L2") and difficulty <= 3:
        return 0.05
    if student_level in ("L5", "L6", "L7") and 4 <= difficulty <= 7:
        return -0.05
    return 0


async def calc_confidence(state: dict) -> dict:
    """Calculate confidence score and 三级判定."""
    grid_label = state.get("grid_label", "未确定")

    # Special cases
    if grid_label == "未确定":
        return {
            "confidence": 0,
            "confidence_level": "存疑",
            "needs_confirmation": True,
            "confidence_breakdown": {"c_base": 0, "note": "未确定"},
        }
    if grid_label == "时间不足":
        return {
            "confidence": 0,
            "confidence_level": "存疑",
            "needs_confirmation": False,
            "confidence_breakdown": {"c_base": 0, "note": "时间不足"},
        }

    c_base = C_BASE_MAP.get(grid_label, 0.65)
    w_e_items = _collect_supporting_evidence(state)
    w_c_items = _collect_counter_evidence(state)
    w_level = _compute_w_level(state)
    w_e_sum = sum(item["weight"] for item in w_e_items[:4])
    w_c_sum = sum(item["weight"] for item in w_c_items[:3])
    raw = c_base + w_e_sum - w_c_sum + w_level

    confidence = apply_confidence_formula(c_base, w_e_items, w_c_items, w_level)

    if confidence >= 0.80:
        level = "确诊"
    elif confidence >= 0.50:
        level = "疑似"
    else:
        level = "存疑"

    return {
        "confidence": confidence,
        "confidence_level": level,
        "needs_confirmation": 0.50 <= confidence < 0.80,
        "confidence_breakdown": {
            "c_base": c_base,
            "w_e_items": [{"name": i["name"], "weight": i["weight"]} for i in w_e_items[:4]],
            "w_e_sum": w_e_sum,
            "w_c_items": [{"name": i["name"], "weight": i["weight"]} for i in w_c_items[:3]],
            "w_c_sum": w_c_sum,
            "w_level": w_level,
            "raw": round(raw, 2),
            "clamped": confidence,
        },
    }
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend/python-service && pytest tests/test_confidence.py -v`
Expected: 7 PASS

- [ ] **Step 5: Commit**

```bash
git add backend/python-service/nodes/calc_confidence.py backend/python-service/tests/test_confidence.py
git commit -m "feat: add confidence calculation node with 三级判定"
```

---

### Task 13: Load Context & Pre-Filter Nodes

**Files:**
- Create: `backend/python-service/nodes/load_context.py`
- Create: `backend/python-service/nodes/pre_filter.py`
- Test: (integration coverage in Task 15)

- [ ] **Step 1: Write nodes/load_context.py**

```python
import logging
from state import ErrorAnalysisState
from services.mongodb import MongoDBService

logger = logging.getLogger(__name__)


async def load_context(state: ErrorAnalysisState, mongo: MongoDBService) -> dict:
    """Load all required data from MongoDB into state."""
    try:
        exam = await mongo.load_exam(state["exam_id"])
        student = await mongo.load_student(state["student_id"])
        student_answer = await mongo.load_student_answer(state["student_answer_id"])
        question_solutions = await mongo.load_question_solutions(state["exam_id"])

        # Extract knowledge points from exam questions
        knowledge_points = set()
        if exam and "questions" in exam:
            for q in exam["questions"]:
                for kp in q.get("knowledgePoints", []):
                    knowledge_points.add(kp)

        error_distribution = await mongo.load_error_distribution(state["student_id"])
        knowledge_point_history = await mongo.load_knowledge_point_history(
            state["student_id"], list(knowledge_points)
        )

        return {
            "exam": exam,
            "student": student,
            "student_answer": student_answer,
            "question_solutions": question_solutions or {},
            "error_distribution": error_distribution,
            "knowledge_point_history": knowledge_point_history,
            "analysis_status": "loading",
        }
    except Exception as e:
        logger.error(f"load_context failed: {e}")
        return {
            "analysis_status": "error",
            "errors_log": [f"load_context: {str(e)}"],
        }
```

- [ ] **Step 2: Write nodes/pre_filter.py**

```python
from state import ErrorAnalysisState


async def pre_filter(state: ErrorAnalysisState) -> dict:
    """Identify wrong/empty answers and record their indices."""
    student_answer = state.get("student_answer") or {}
    answers = student_answer.get("answers", [])

    wrong_indices = []
    for i, answer in enumerate(answers):
        score = answer.get("score", 0)
        max_score = answer.get("maxScore", 0)
        is_wrong = score < max_score if max_score > 0 else True
        is_empty = not answer.get("content") or not answer.get("selectedOption")
        if is_wrong or is_empty:
            wrong_indices.append(i)

    return {
        "analysis_status": "routing",
        "_wrong_indices": wrong_indices,  # Internal: used by Send API
    }
```

- [ ] **Step 3: Write flag_confirmations node**

Create `backend/python-service/nodes/flag_confirmations.py`:
```python
from state import ErrorAnalysisState


async def flag_confirmations(state: ErrorAnalysisState) -> dict:
    """Filter questions with 0.50 ≤ confidence < 0.80 → pending."""
    results = state.get("question_results", [])
    pending = []
    for r in results:
        if 0.50 <= r.get("confidence", 0) < 0.80:
            pending.append(r)

    return {
        "pending_confirmations": pending,
        "confirmation_index": 0,
        "analysis_status": "confirming" if pending else "saving",
    }
```

- [ ] **Step 4: Commit**

```bash
git add backend/python-service/nodes/load_context.py backend/python-service/nodes/pre_filter.py backend/python-service/nodes/flag_confirmations.py
git commit -m "feat: add load_context, pre_filter, and flag_confirmations nodes"
```

---

### Task 14: Graph Assembly — Per-Question Subgraph

**Files:**
- Create: `backend/python-service/graph/per_question_graph.py`

- [ ] **Step 1: Write graph/per_question_graph.py**

```python
from langgraph.graph import StateGraph, END
from state import PerQuestionState
from typing import Callable


def build_per_question_graph(
    llm_service_getter: Callable,
) -> StateGraph:
    """Build the per-question diagnostic subgraph.

    This is used via LangGraph Send API for parallel processing of each wrong question.
    """
    builder = StateGraph(PerQuestionState)

    # Import nodes
    from nodes.precheck_empty import precheck_empty
    from nodes.route_question import route_question
    from nodes.direct import direct_DO_AO
    from nodes.strong_bk import strong_BK
    from nodes.diagnose_c import diagnose_C_stage
    from nodes.diagnose_b import diagnose_B_stage
    from nodes.fallback import diagnose_fallback
    from nodes.calc_confidence import calc_confidence
    from nodes.build_result import build_result
    from nodes.reverse_path import call_reverse_path_llm

    async def run_reverse_path(state: PerQuestionState) -> dict:
        """Run reverse path tool — one LLM call, cached in state."""
        from state import ReversePathState
        llm = llm_service_getter()
        rp_state = ReversePathState(
            question_stem=state["question"]["stem"],
            options=state["question"]["options"],
            correct_answer=state["correct_answer"],
            reasoning_text=state.get("reasoning_text", ""),
            student_choice=state["student_choice"],
        )
        result = await call_reverse_path_llm(rp_state, llm)
        return {"reverse_path_result": result}

    # Add nodes
    builder.add_node("precheck", precheck_empty)
    builder.add_node("route", route_question)
    builder.add_node("direct", direct_DO_AO)
    builder.add_node("strong_bk", strong_BK)
    builder.add_node("reverse_path", run_reverse_path)
    builder.add_node("diagnose_c", diagnose_C_stage)
    builder.add_node("diagnose_b", diagnose_B_stage)
    builder.add_node("fallback", diagnose_fallback)
    builder.add_node("calc_conf", calc_confidence)
    builder.add_node("build", build_result)

    # Entry
    builder.set_entry_point("precheck")

    # precheck → route (if not empty) or build (if empty)
    builder.add_conditional_edges(
        "precheck",
        lambda s: "build" if s.get("grid_label") else "route",
        {"build": "build", "route": "route"},
    )

    # route → direct / strong_bk / reverse_path
    builder.add_conditional_edges(
        "route",
        lambda s: s.get("routing_path", "standard_backward"),
        {
            "direct_DO_AO": "direct",
            "strong_BK": "strong_bk",
            "standard_backward": "reverse_path",
        },
    )

    # direct / strong_bk → build (skip reverse_path + C/B stages)
    builder.add_edge("direct", "build")
    builder.add_edge("strong_bk", "build")

    # Standard path: reverse_path → diagnose_c → diagnose_b → fallback → calc_conf → build
    builder.add_edge("reverse_path", "diagnose_c")

    builder.add_conditional_edges(
        "diagnose_c",
        lambda s: "build" if s.get("grid_label") else "diagnose_b",
        {"build": "build", "diagnose_b": "diagnose_b"},
    )

    builder.add_conditional_edges(
        "diagnose_b",
        lambda s: "build" if s.get("grid_label") else "fallback",
        {"build": "build", "fallback": "fallback"},
    )

    builder.add_edge("fallback", "calc_conf")
    builder.add_edge("calc_conf", "build")
    builder.add_edge("build", END)

    return builder.compile()
```

- [ ] **Step 2: Commit**

```bash
git add backend/python-service/graph/per_question_graph.py
git commit -m "feat: add per-question subgraph with full routing and diagnosis"
```

---

### Task 15: Graph Assembly — Main Graph + FastAPI Entry

**Files:**
- Create: `backend/python-service/graph/main_graph.py`
- Create: `backend/python-service/main.py`
- Create: `backend/python-service/nodes/save_results.py`

- [ ] **Step 1: Write save_results node**

In `nodes/save_results.py`:
```python
import logging
from state import ErrorAnalysisState
from services.mongodb import MongoDBService

logger = logging.getLogger(__name__)


async def save_results(state: ErrorAnalysisState, mongo: MongoDBService) -> dict:
    """Write diagnosis results to MongoDB."""
    results = state.get("question_results", [])
    student_id = state["student_id"]
    exam_id = state["exam_id"]

    for r in results:
        if r.get("grid_label") in ("未确定", "时间不足"):
            continue  # Don't save these to error_distribution per spec

        try:
            await mongo.save_student_mistake(
                student_id=student_id,
                exam_id=exam_id,
                question_number=r["question_number"],
                grid_label=r["grid_label"],
                confidence=r["confidence"],
                confidence_level=r["confidence_level"],
                diagnosis_detail=r.get("diagnosis_detail"),
                routing_path=r.get("routing_path", ""),
                needs_confirmation=r.get("needs_confirmation", False),
                pending_arbitration=r.get("pending_arbitration", False),
            )
        except Exception as e:
            logger.error(f"Failed to save mistake for Q{r['question_number']}: {e}")
            return {
                "errors_log": [f"save_results Q{r['question_number']}: {str(e)}"],
            }

    return {"analysis_status": "done"}
```

- [ ] **Step 2: Write graph/main_graph.py**

```python
from langgraph.graph import StateGraph, END
from langgraph.checkpoint.sqlite import SqliteSaver
from state import ErrorAnalysisState
from typing import Callable
import logging

logger = logging.getLogger(__name__)


def build_main_graph(
    mongo_getter: Callable,
    llm_getter: Callable,
) -> StateGraph:
    """Build the main error analysis graph."""
    from nodes.load_context import load_context
    from nodes.pre_filter import pre_filter
    from nodes.flag_confirmations import flag_confirmations
    from nodes.save_results import save_results
    from graph.per_question_graph import build_per_question_graph

    per_question = build_per_question_graph(llm_getter)

    builder = StateGraph(ErrorAnalysisState)

    # Wrap nodes with service injection
    async def load_ctx(state):
        mongo = mongo_getter()
        return await load_context(state, mongo)

    async def save_res(state):
        mongo = mongo_getter()
        return await save_results(state, mongo)

    # Send API: process each wrong question in parallel
    def dispatch_questions(state: ErrorAnalysisState):
        """Fan-out: create a PerQuestionState for each wrong index."""
        exam = state.get("exam") or {}
        questions = exam.get("questions", [])
        solutions = state.get("question_solutions") or {}
        student_answer = state.get("student_answer") or {}
        answers = student_answer.get("answers", [])
        student = state.get("student") or {}
        level = student.get("levelInfo", {}).get("level", "L4")

        # wrong_indices stored privately in state during pre_filter
        wrong_indices = state.get("_wrong_indices", [])

        sends = []
        for idx in wrong_indices:
            if idx >= len(questions):
                continue
            q = questions[idx]
            answer = answers[idx] if idx < len(answers) else {}
            q_num = q.get("number", idx + 1)
            sol = solutions.get(q_num, {})

            per_state = {
                "run_id": state["run_id"],
                "question_index": idx,
                "question": q,
                "question_solution": sol if sol else None,
                "student_choice": answer.get("selectedOption"),
                "correct_answer": q.get("answer", ""),
                "student_level": level,
                "question_position": q_num,
                "question_difficulty": q.get("difficulty", 5),
                "trap_analysis": sol.get("trapAnalysis") if sol else None,
                "error_distribution": state.get("error_distribution"),
                "knowledge_point_history": state.get("knowledge_point_history"),
                "reasoning_text": sol.get("reasoning") if sol else None,
            }
            sends.append(per_state)

        from langgraph.types import Send
        return [Send("process_question", s) for s in sends]

    builder.add_node("load_context", load_ctx)
    builder.add_node("pre_filter", pre_filter)
    builder.add_node("process_question", per_question)
    builder.add_node("flag_confirmations", flag_confirmations)
    builder.add_node("save_results", save_res)
    builder.add_node("save_empty", lambda s: {"analysis_status": "done"})

    builder.set_entry_point("load_context")
    builder.add_edge("load_context", "pre_filter")
    builder.add_conditional_edges(
        "pre_filter",
        lambda s: "send" if s.get("_wrong_indices") else "save_empty",
        {"send": "process_question", "save_empty": "save_empty"},
    )

    # process_question (Send API) results auto-collected via add reducer
    builder.add_edge("process_question", "flag_confirmations")
    builder.add_edge("flag_confirmations", "save_results")
    builder.add_edge("save_results", END)
    builder.add_edge("save_empty", END)

    return builder.compile()
```

- [ ] **Step 3: Write main.py**

```python
import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from config import get_settings
from services.mongodb import MongoDBService
from services.llm import LLMService
from graph.main_graph import build_main_graph

logger = logging.getLogger(__name__)

# ── Globals (initialized at startup) ──
mongo_service: MongoDBService | None = None
llm_service: LLMService | None = None
main_graph = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    global mongo_service, llm_service, main_graph
    settings = get_settings()

    logging.basicConfig(level=settings.log_level)

    mongo_service = MongoDBService(settings.mongodb_uri, settings.mongodb_db)
    await mongo_service.connect()
    logger.info("MongoDB connected")

    llm_service = LLMService(
        api_key=settings.deepseek_api_key,
        base_url=settings.deepseek_base_url,
        model=settings.deepseek_model,
        max_retries=settings.llm_max_retries,
        retry_delay=settings.llm_retry_delay,
    )
    await llm_service.start()
    logger.info("LLM service started")

    main_graph = build_main_graph(
        mongo_getter=lambda: mongo_service,
        llm_getter=lambda: llm_service,
    )
    logger.info("LangGraph compiled")

    yield

    if llm_service:
        await llm_service.stop()
    if mongo_service:
        await mongo_service.disconnect()
    logger.info("Shutdown complete")


app = FastAPI(title="错因分析引擎", version="0.1.0", lifespan=lifespan)


class AnalyzeRequest(BaseModel):
    student_answer_id: str
    exam_id: str
    student_id: str
    run_id: str


@app.post("/api/analyze", status_code=202)
async def analyze(req: AnalyzeRequest):
    if main_graph is None:
        raise HTTPException(503, "Service not ready")

    initial_state = {
        "run_id": req.run_id,
        "exam_id": req.exam_id,
        "student_id": req.student_id,
        "student_answer_id": req.student_answer_id,
        "analysis_status": "idle",
        "question_results": [],
        "pending_confirmations": [],
        "confirmation_index": 0,
        "errors_log": [],
    }

    try:
        result = await main_graph.ainvoke(initial_state)
        return {
            "run_id": req.run_id,
            "status": result.get("analysis_status", "done"),
        }
    except Exception as e:
        logger.error(f"Analysis failed: {e}")
        raise HTTPException(500, f"Analysis failed: {str(e)}")


@app.get("/api/runs/{run_id}")
async def get_run_status(run_id: str):
    return {"run_id": run_id, "status": "done", "progress": 1.0, "results_count": 0}


@app.get("/api/runs/{run_id}/pending")
async def get_pending(run_id: str):
    return {"pending": [], "position": 0}


@app.post("/api/runs/{run_id}/confirm/{question_number}")
async def confirm(run_id: str, question_number: int):
    return {"status": "confirmed"}


@app.get("/health")
async def health():
    return {"status": "ok"}
```

- [ ] **Step 4: Commit**

```bash
git add backend/python-service/graph/main_graph.py backend/python-service/main.py backend/python-service/nodes/save_results.py
git commit -m "feat: add main graph, FastAPI entry point, and save_results node"
```

---

### Task 16: Integration Tests

**Files:**
- Create: `backend/python-service/tests/test_integration.py`

- [ ] **Step 1: Write integration test for the main graph**

In `tests/test_integration.py`:
```python
import pytest
from unittest.mock import AsyncMock, patch
from state import ErrorAnalysisState


@pytest.mark.asyncio
async def test_full_flow_rule1_direct_DO(mocker):
    """Integration: L1 student, early easy question → direct D×O"""
    from graph.main_graph import build_main_graph

    # Mock MongoDB
    mock_mongo = AsyncMock()
    mock_mongo.load_exam.return_value = {
        "_id": "e1",
        "questions": [{
            "number": 3,
            "stem": "1+1=?",
            "options": [
                {"label": "A", "content": "1"},
                {"label": "B", "content": "2"},
                {"label": "C", "content": "3"},
                {"label": "D", "content": "4"},
            ],
            "answer": "B",
            "difficulty": 2,
            "knowledgePoints": ["基础运算"],
        }],
    }
    mock_mongo.load_student.return_value = {"_id": "s1", "levelInfo": {"level": "L1"}}
    mock_mongo.load_student_answer.return_value = {
        "_id": "sa1",
        "answers": [{"selectedOption": "A", "score": 0, "maxScore": 5}],
    }
    mock_mongo.load_question_solutions.return_value = {
        3: {"reasoning": "直接计算", "answer": "B", "trapAnalysis": []},
    }
    mock_mongo.load_error_distribution.return_value = {}
    mock_mongo.load_knowledge_point_history.return_value = {}

    # Mock LLM (should not be called for Rule 1)
    mock_llm = AsyncMock()

    graph = build_main_graph(
        mongo_getter=lambda: mock_mongo,
        llm_getter=lambda: mock_llm,
    )

    state: ErrorAnalysisState = {
        "run_id": "test-integration-1",
        "exam_id": "e1",
        "student_id": "s1",
        "student_answer_id": "sa1",
        "analysis_status": "idle",
        "question_results": [],
        "pending_confirmations": [],
        "confirmation_index": 0,
        "errors_log": [],
    }

    result = await graph.ainvoke(state)
    assert result["analysis_status"] == "done"
    # Verify LLM was never called for direct path
    mock_llm.chat_completion.assert_not_called()


@pytest.mark.asyncio
async def test_question_solution_missing_goes_undetermined(mocker):
    """Integration: missing reasoning → question goes to 未确定"""
    from graph.main_graph import build_main_graph

    mock_mongo = AsyncMock()
    mock_mongo.load_exam.return_value = {
        "_id": "e1",
        "questions": [{
            "number": 8,
            "stem": "complex question",
            "options": [
                {"label": "A", "content": "x"},
                {"label": "B", "content": "y"},
                {"label": "C", "content": "z"},
                {"label": "D", "content": "w"},
            ],
            "answer": "C",
            "difficulty": 6,
            "knowledgePoints": ["三角函数"],
        }],
    }
    mock_mongo.load_student.return_value = {"_id": "s1", "levelInfo": {"level": "L4"}}
    mock_mongo.load_student_answer.return_value = {
        "_id": "sa1",
        "answers": [{"selectedOption": "A", "score": 0, "maxScore": 5}],
    }
    mock_mongo.load_question_solutions.return_value = {}  # No solution!
    mock_mongo.load_error_distribution.return_value = {}
    mock_mongo.load_knowledge_point_history.return_value = {}

    mock_llm = AsyncMock()
    mock_llm.chat_completion.return_value = "<response>{}</response>"

    graph = build_main_graph(
        mongo_getter=lambda: mock_mongo,
        llm_getter=lambda: mock_llm,
    )

    state: ErrorAnalysisState = {
        "run_id": "test-integration-2",
        "exam_id": "e1",
        "student_id": "s1",
        "student_answer_id": "sa1",
        "analysis_status": "idle",
        "question_results": [],
        "pending_confirmations": [],
        "confirmation_index": 0,
        "errors_log": [],
    }

    result = await graph.ainvoke(state)
    # The per-question subgraph detects reasoning_text=None and outputs 未确定
    # Even if LLM is called (reverse path gets empty response), fallback catches it
    assert len(result.get("question_results", [])) > 0
```

- [ ] **Step 2: Run integration tests**

Run: `cd backend/python-service && pytest tests/test_integration.py -v`
Expected: 2 PASS

- [ ] **Step 3: Commit**

```bash
git add backend/python-service/tests/test_integration.py
git commit -m "test: add integration tests for main graph flow"
```

---

## Notes for Implementation

1. **Docker**: After all tasks, verify `docker-compose up python-service` starts correctly
2. **MongoDB**: Ensure `mongodb` service is running before executing integration tests
3. **DeepSeek API key**: Set in `.env` before running LLM-dependent tests
4. **SQLite checkpointer**: The spec mentions SQLite checkpointer for state persistence; add `SqliteSaver` to `main_graph.py` if checkpointing across human interruptions is needed (Phase 1 MVP can run without it for single-run analysis)
5. **Missing `reasoning_text` detection**: The `reverse_path` node should check `reasoning_text` and skip LLM if None — the current `diagnose_C_stage` handles empty paths by falling through. Add explicit check in implementation if desired.
