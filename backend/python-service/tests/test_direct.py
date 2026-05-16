import pytest
from nodes.direct import direct_DO_AO


class TestDirectDOAO:
    @pytest.mark.asyncio
    async def test_adjacent_options_yields_DO(self):
        """Student chose A, correct is B -> adjacent -> DxO"""
        state = {
            "question": {
                "options": [
                    {"label": "A", "content": "1"},
                    {"label": "B", "content": "2"},
                    {"label": "C", "content": "3"},
                    {"label": "D", "content": "4"},
                ]
            },
            "correct_answer": "B",
            "student_choice": "A",
            "student_level": "L1",
            "question_position": 3,
            "question_difficulty": 2,
        }
        result = await direct_DO_AO(state)
        assert result["grid_label"] == "D×O"
        assert result["confidence"] == 0.85

    @pytest.mark.asyncio
    async def test_non_adjacent_no_history_yields_AO(self):
        """Student chose A, correct is D -> not adjacent, no history -> AxO"""
        state = {
            "question": {
                "options": [
                    {"label": "A", "content": "1"},
                    {"label": "B", "content": "2"},
                    {"label": "C", "content": "3"},
                    {"label": "D", "content": "4"},
                ]
            },
            "correct_answer": "D",
            "student_choice": "A",
            "student_level": "L1",
            "question_position": 3,
            "question_difficulty": 2,
            "knowledge_point_history": None,
        }
        result = await direct_DO_AO(state)
        assert result["grid_label"] == "A×O"
        assert result["confidence"] == 0.65

    @pytest.mark.asyncio
    async def test_non_adjacent_same_kp_all_correct_yields_BO(self):
        """A->D, not adjacent, same-KP all correct -> BxO"""
        state = {
            "question": {
                "options": [
                    {"label": "A", "content": "1"},
                    {"label": "B", "content": "2"},
                    {"label": "C", "content": "3"},
                    {"label": "D", "content": "4"},
                ]
            },
            "correct_answer": "D",
            "student_choice": "A",
            "student_level": "L1",
            "question_position": 3,
            "question_difficulty": 2,
            "knowledge_point_history": {"三角函数": {"total": 3, "wrong": 0}},
        }
        result = await direct_DO_AO(state)
        assert result["grid_label"] == "B×O"
        assert result["confidence"] == 0.65
        assert result.get("pending_arbitration") is True

    @pytest.mark.asyncio
    async def test_non_adjacent_same_kp_some_wrong_yields_AO(self):
        """Same KP has some wrong -> still AxO (not all-correct trigger)"""
        state = {
            "question": {
                "options": [
                    {"label": "A", "content": "1"},
                    {"label": "B", "content": "2"},
                    {"label": "C", "content": "3"},
                    {"label": "D", "content": "4"},
                ]
            },
            "correct_answer": "D",
            "student_choice": "A",
            "student_level": "L1",
            "question_position": 3,
            "question_difficulty": 2,
            "knowledge_point_history": {"三角函数": {"total": 3, "wrong": 1}},
        }
        result = await direct_DO_AO(state)
        assert result["grid_label"] == "A×O"
