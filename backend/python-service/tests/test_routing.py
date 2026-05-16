import pytest
from nodes.precheck_empty import precheck_empty
from nodes.route_question import route_question


class TestPrecheckEmpty:
    @pytest.mark.asyncio
    async def test_empty_choice_early_question_returns_bk_suspect(self):
        state = {
            "question": {"number": 3},
            "correct_answer": "B",
            "student_choice": None,
            "student_level": "L4",
            "question_position": 3,
            "question_difficulty": 5,
        }
        result = await precheck_empty(state)
        assert result is not None
        assert result["grid_label"] == "B×K"
        assert result["confidence"] == 0.5
        assert result["needs_confirmation"] is True

    @pytest.mark.asyncio
    async def test_empty_choice_late_question_returns_time_shortage(self):
        state = {
            "question": {"number": 22},
            "correct_answer": "B",
            "student_choice": None,
            "student_level": "L4",
            "question_position": 22,
            "question_difficulty": 5,
        }
        result = await precheck_empty(state)
        assert result["grid_label"] == "时间不足"
        assert result["confidence"] == 0

    @pytest.mark.asyncio
    async def test_non_empty_choice_is_noop(self):
        state = {
            "question": {"number": 5},
            "correct_answer": "B",
            "student_choice": "A",
            "student_level": "L4",
            "question_position": 5,
            "question_difficulty": 5,
        }
        result = await precheck_empty(state)
        assert result is None


class TestRouteQuestion:
    @pytest.mark.asyncio
    async def test_rule1_triggers_for_l2_early_easy(self):
        state = {
            "student_level": "L2",
            "question_position": 3,
            "question_difficulty": 2,
        }
        result = await route_question(state)
        assert result["routing_path"] == "direct_DO_AO"

    @pytest.mark.asyncio
    async def test_rule2_triggers_for_repeated_kp_failure(self):
        state = {
            "student_level": "L5",
            "question_position": 10,
            "question_difficulty": 5,
            "knowledge_point_history": {"三角函数": {"total": 4, "wrong": 4}},
        }
        result = await route_question(state)
        assert result["routing_path"] == "strong_BK"

    @pytest.mark.asyncio
    async def test_rule3_default_for_normal_case(self):
        state = {
            "student_level": "L4",
            "question_position": 8,
            "question_difficulty": 6,
        }
        result = await route_question(state)
        assert result["routing_path"] == "standard_backward"

    @pytest.mark.asyncio
    async def test_rule1_beats_rule2(self):
        """Rule 1 has priority over Rule 2."""
        state = {
            "student_level": "L1",
            "question_position": 3,
            "question_difficulty": 2,
            "knowledge_point_history": {"三角函数": {"total": 5, "wrong": 5}},
        }
        result = await route_question(state)
        assert result["routing_path"] == "direct_DO_AO"
