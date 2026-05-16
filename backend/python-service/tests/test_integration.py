import pytest
from unittest.mock import AsyncMock, MagicMock

# Work around langchain 1.x / langchain-core 0.3.x incompatibility
import langchain
if not hasattr(langchain, "debug"):
    langchain.debug = False


@pytest.mark.asyncio
async def test_full_flow_rule1_direct_DO():
    """Integration: L1 student, early easy question -> direct DxO, zero LLM calls."""
    from graph.main_graph import build_main_graph

    mock_mongo = AsyncMock()
    mock_mongo.load_exam.return_value = {
        "_id": "e1",
        "questions": [{
            "_id": "000000000000000000000001",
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
            "knowledgePoints": ["basic"],
        }],
    }
    mock_mongo.load_student.return_value = {"_id": "s1", "levelInfo": {"levelCode": "L1"}}
    mock_mongo.load_student_answer.return_value = {
        "_id": "sa1",
        "answers": [{"selectedOption": "A", "score": 0, "maxScore": 5}],
    }
    mock_mongo.load_question_solutions.return_value = {
        3: {"reasoning": "direct", "answer": "B", "trapAnalysis": []},
    }
    mock_mongo.load_error_distribution.return_value = {}
    mock_mongo.load_knowledge_point_history.return_value = {}

    mock_llm = AsyncMock()
    mock_llm.chat_completion.return_value = '{"paths":[]}'

    graph = build_main_graph(
        mongo_getter=lambda: mock_mongo,
        llm_getter=lambda: mock_llm,
    ).compile()

    state = {
        "run_id": "test-int-1",
        "exam_id": "e1",
        "student_id": "s1",
        "student_answer_id": "sa1",
        "analysis_status": "idle",
        "question_results": [],
        "pending_confirmations": [],
        "confirmation_index": 0,
        "errors_log": [],
    }

    config = {"configurable": {"thread_id": state["run_id"]}}
    result = await graph.ainvoke(state, config)
    assert result["analysis_status"] == "done"
    mock_llm.chat_completion.assert_not_called()


@pytest.mark.asyncio
async def test_no_wrong_questions_goes_save_empty():
    """No wrong answers -> skips diagnosis entirely."""
    from graph.main_graph import build_main_graph

    mock_mongo = AsyncMock()
    mock_mongo.load_exam.return_value = {
        "_id": "e1",
        "questions": [{
            "number": 1, "stem": "q", "options": [],
            "answer": "B", "difficulty": 5, "knowledgePoints": ["test"],
        }],
    }
    mock_mongo.load_student.return_value = {"_id": "s1", "levelInfo": {"level": "L4"}}
    mock_mongo.load_student_answer.return_value = {
        "_id": "sa1",
        "answers": [{"selectedOption": "B", "score": 5, "maxScore": 5}],
    }
    mock_mongo.load_question_solutions.return_value = {}
    mock_mongo.load_error_distribution.return_value = {}
    mock_mongo.load_knowledge_point_history.return_value = {}

    mock_llm = AsyncMock()

    graph = build_main_graph(
        mongo_getter=lambda: mock_mongo,
        llm_getter=lambda: mock_llm,
    ).compile()

    state = {
        "run_id": "test-int-2",
        "exam_id": "e1",
        "student_id": "s1",
        "student_answer_id": "sa1",
        "analysis_status": "idle",
        "question_results": [],
        "pending_confirmations": [],
        "confirmation_index": 0,
        "errors_log": [],
    }

    config = {"configurable": {"thread_id": state["run_id"]}}
    result = await graph.ainvoke(state, config)
    assert result["analysis_status"] == "done"
    mock_llm.chat_completion.assert_not_called()


@pytest.mark.asyncio
async def test_wrong_question_standard_path_produces_diagnosis():
    """A wrong question on standard path should produce a diagnosis result."""
    from graph.main_graph import build_main_graph

    mock_mongo = AsyncMock()
    mock_mongo.load_exam.return_value = {
        "_id": "e1",
        "questions": [{
            "_id": "000000000000000000000002",
            "number": 8,
            "stem": "complex math question",
            "options": [
                {"label": "A", "content": "x"},
                {"label": "B", "content": "y"},
                {"label": "C", "content": "z"},
                {"label": "D", "content": "w"},
            ],
            "answer": "C",
            "difficulty": 6,
            "knowledgePoints": ["trigonometry"],
        }],
    }
    mock_mongo.load_student.return_value = {"_id": "s1", "levelInfo": {"level": "L4"}}
    mock_mongo.load_student_answer.return_value = {
        "_id": "sa1",
        "answers": [{"selectedOption": "A", "score": 0, "maxScore": 5}],
    }
    mock_mongo.load_question_solutions.return_value = {
        8: {"reasoning": "step1, step2, step3", "answer": "C", "trapAnalysis": []},
    }
    mock_mongo.load_error_distribution.return_value = {}
    mock_mongo.load_knowledge_point_history.return_value = {}

    mock_llm = AsyncMock()
    mock_llm.chat_completion = AsyncMock(return_value="""{
        "paths": [{
            "steps": ["read condition", "apply formula", "calculation error"],
            "first_divergence_step_index": 2,
            "divergence_operation_type": "C2",
            "plausibility_score": 0.88
        }]
    }""")

    graph = build_main_graph(
        mongo_getter=lambda: mock_mongo,
        llm_getter=lambda: mock_llm,
    ).compile()

    state = {
        "run_id": "test-int-3",
        "exam_id": "e1",
        "student_id": "s1",
        "student_answer_id": "sa1",
        "analysis_status": "idle",
        "question_results": [],
        "pending_confirmations": [],
        "confirmation_index": 0,
        "errors_log": [],
    }

    config = {"configurable": {"thread_id": state["run_id"]}}
    result = await graph.ainvoke(state, config)
    assert result["analysis_status"] == "done"
    assert len(result["question_results"]) == 1
    r = result["question_results"][0]
    assert r["grid_label"] == "C×O"
    assert r["confidence_level"] == "确诊"
    mock_llm.chat_completion.assert_called_once()
