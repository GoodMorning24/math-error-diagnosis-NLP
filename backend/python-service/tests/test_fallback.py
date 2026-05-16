import pytest
from nodes.fallback import diagnose_fallback
from nodes.build_result import build_result


class TestFallback:
    @pytest.mark.asyncio
    async def test_fallback_outputs_undetermined(self):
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


class TestBuildResult:
    @pytest.mark.asyncio
    async def test_build_result_constructs_question_result(self):
        state = {
            "question_index": 0,
            "student_choice": "A",
            "correct_answer": "C",
            "routing_path": "standard_backward",
            "grid_label": "C×O",
            "confidence": 0.92,
            "confidence_breakdown": {
                "c_base": 0.80,
                "w_e_items": [{"name": "强逻辑陷阱", "weight": 0.10}],
                "w_e_sum": 0.20,
                "w_c_sum": 0,
                "w_level": 0,
                "raw": 1.0,
                "clamped": 0.99,
            },
            "needs_confirmation": False,
            "diagnosis_detail": {"divergence_operation_type": "C2"},
            "diagnostic_trail": [{"stage": "C", "result": "C×O"}],
        }
        result = await build_result(state)
        r = result["result"]
        assert r["grid_label"] == "C×O"
        assert r["confidence"] == 0.92
        assert r["confidence_level"] == "确诊"
        assert r["question_number"] == 1

    @pytest.mark.asyncio
    async def test_build_result_suspected_level(self):
        state = {
            "question_index": 5,
            "student_choice": "B",
            "correct_answer": "D",
            "routing_path": "standard_backward",
            "grid_label": "B×L",
            "confidence": 0.70,
            "needs_confirmation": True,
        }
        result = await build_result(state)
        r = result["result"]
        assert r["confidence_level"] == "疑似"
        assert r["question_number"] == 6
        assert r["pending_arbitration"] is None  # Not set
