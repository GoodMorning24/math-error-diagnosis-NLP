import pytest
from unittest.mock import AsyncMock
from nodes.reverse_path import call_reverse_path_llm, parse_reverse_path_response


class TestReversePathLLM:
    def test_parse_valid_response(self):
        response = """{
            "paths": [{
                "steps": ["读取条件", "应用公式", "计算错误"],
                "first_divergence_step_index": 2,
                "divergence_operation_type": "C2",
                "plausibility_score": 0.92
            }]
        }"""
        result = parse_reverse_path_response(response)
        assert len(result["paths"]) == 1
        assert result["paths"][0]["divergence_operation_type"] == "C2"
        assert result["paths"][0]["plausibility_score"] == 0.92

    def test_parse_empty_response_returns_empty_paths(self):
        result = parse_reverse_path_response("no json here")
        assert result == {"paths": []}

    @pytest.mark.asyncio
    async def test_call_reverse_path_llm_with_mock(self):
        mock_llm = AsyncMock()
        mock_llm.chat_completion.return_value = """{
            "paths": [{
                "steps": ["step1", "step2 wrong"],
                "first_divergence_step_index": 1,
                "divergence_operation_type": "C2",
                "plausibility_score": 0.88
            }]
        }"""

        state = {
            "question_stem": "若 sinx=0.5, x in [0,pi], 求 x",
            "options": [
                {"label": "A", "content": "pi/6"},
                {"label": "B", "content": "5pi/6"},
                {"label": "C", "content": "pi/6 or 5pi/6"},
                {"label": "D", "content": "pi/3"},
            ],
            "correct_answer": "C",
            "reasoning_text": "sinx=0.5在[0,pi]上有两个解：pi/6和5pi/6",
            "student_choice": "A",
        }

        result = await call_reverse_path_llm(state, mock_llm)
        assert result["paths"] is not None
        assert len(result["paths"]) == 1
        assert result["paths"][0]["divergence_operation_type"] == "C2"

    @pytest.mark.asyncio
    async def test_call_reverse_path_empty_reasoning_returns_empty(self):
        mock_llm = AsyncMock()
        state = {
            "question_stem": "test",
            "options": [{"label": "A", "content": "x"}],
            "correct_answer": "A",
            "reasoning_text": None,
            "student_choice": "B",
        }
        result = await call_reverse_path_llm(state, mock_llm)
        assert result == {"paths": [], "error": "reasoning_text is None or empty"}
        mock_llm.chat_completion.assert_not_called()
