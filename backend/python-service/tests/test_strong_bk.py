import pytest
from nodes.strong_bk import strong_BK


class TestStrongBK:
    @pytest.mark.asyncio
    async def test_strong_bk_outputs_bk_with_confidence(self):
        state = {
            "question": {"number": 8},
            "correct_answer": "C",
            "student_choice": "A",
            "student_level": "L5",
            "question_position": 8,
            "question_difficulty": 5,
            "knowledge_point_history": {"三角函数": {"total": 4, "wrong": 4}},
            "error_distribution": {"B×K": 0.4, "C×O": 0.2},
        }
        result = await strong_BK(state)
        assert result["grid_label"] == "B×K"
        assert result["confidence"] == 0.85  # C_base(0.75) + 历史高频(+0.10)
        assert result["routing_path"] == "strong_BK"
        assert result["diagnosis_detail"]["signal"] == "同知识点>=3次全错"

    @pytest.mark.asyncio
    async def test_strong_bk_no_history_distribution_defaults_confidence(self):
        state = {
            "question": {"number": 8},
            "correct_answer": "C",
            "student_choice": "A",
            "student_level": "L5",
            "question_position": 8,
            "question_difficulty": 5,
            "knowledge_point_history": {"三角函数": {"total": 4, "wrong": 4}},
            "error_distribution": None,
        }
        result = await strong_BK(state)
        assert result["grid_label"] == "B×K"
        assert result["confidence"] == 0.75  # C_base only
