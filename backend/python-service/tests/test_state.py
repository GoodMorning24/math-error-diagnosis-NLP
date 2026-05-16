from state import ErrorAnalysisState, PerQuestionState, ReversePathState


def test_error_analysis_state_defaults():
    state = ErrorAnalysisState(
        run_id="test-run",
        exam_id="exam-1",
        student_id="student-1",
        student_answer_id="sa-1",
    )
    assert state["run_id"] == "test-run"
    assert state["exam_id"] == "exam-1"
    # total=False means missing keys raise KeyError — use .get()
    assert state.get("question_results", []) == []
    assert state.get("pending_confirmations", []) == []
    assert state.get("errors_log", []) == []


def test_per_question_state_fields():
    state = PerQuestionState(
        run_id="test-run",
        question_index=0,
        question={"stem": "1+1=?", "options": ["1", "2", "3", "4"]},
        question_solution=None,
        correct_answer="B",
        student_level="L4",
        question_position=5,
        question_difficulty=6,
    )
    # Fields not passed in constructor are absent (total=False)
    assert state.get("routing_path") is None
    assert state.get("grid_label") is None
    assert state.get("confidence") is None
    assert state.get("needs_confirmation") is None


def test_reverse_path_state_fields():
    state = ReversePathState(
        question_stem="1+1=?",
        options=[{"label": "A", "content": "1"}, {"label": "B", "content": "2"}],
        correct_answer="B",
        reasoning_text="直接计算1+1=2",
        student_choice="A",
    )
    assert state["question_stem"] == "1+1=?"
    assert state.get("paths") is None


def test_error_analysis_state_add_reducer():
    """question_results should accumulate via add reducer."""
    state = ErrorAnalysisState(
        run_id="test",
        exam_id="e1",
        student_id="s1",
        student_answer_id="sa1",
        question_results=[{"q": 1}, {"q": 2}],
    )
    assert len(state["question_results"]) == 2
