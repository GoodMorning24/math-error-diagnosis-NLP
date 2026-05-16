import pytest
from state import ErrorAnalysisState, PerQuestionState


@pytest.fixture
def base_main_state():
    return ErrorAnalysisState(
        run_id="test-run-001",
        exam_id="exam-001",
        student_id="student-001",
        student_answer_id="sa-001",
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
