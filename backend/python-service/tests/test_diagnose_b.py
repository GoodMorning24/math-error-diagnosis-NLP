import pytest
from nodes.diagnose_b import diagnose_B_stage


class TestBKDiagnosis:
    @pytest.mark.asyncio
    async def test_three_signals_all_hit_yields_BK(self):
        state = {
            "reverse_path_result": {
                "paths": [{
                    "steps": ["公式错了"],
                    "first_divergence_step_index": 0,
                    "divergence_operation_type": "C2",
                    "plausibility_score": 0.65,
                }]
            },
            "knowledge_point_history": {"三角函数": {"total": 4, "wrong": 4}},
            "diagnostic_trail": [],
        }
        result = await diagnose_B_stage(state)
        assert result["grid_label"] == "B×K"
        assert result["diagnosis_detail"]["signal_match"] == [1, 2, 3]
        assert result["confidence"] == 0.85

    @pytest.mark.asyncio
    async def test_signal1_and_2_without_3_yields_BK_suspected(self):
        """Signal 1+2 -> BxK (suspected), Signal 3 confirms. Without 3 -> still BxK"""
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
            "diagnostic_trail": [],
        }
        result = await diagnose_B_stage(state)
        assert result["grid_label"] == "B×K"
        assert result["diagnosis_detail"]["signal_match"] == [1, 2]  # Only 1+2
        assert result["confidence"] == 0.75  # No signal3 bonus

    @pytest.mark.asyncio
    async def test_no_signal_yields_BL(self):
        """No signals at all -> BxL (catch-all)"""
        state = {
            "reverse_path_result": {
                "paths": [{
                    "steps": ["正确读条件", "正确代公式", "正确计算"],
                    "first_divergence_step_index": 2,
                    "divergence_operation_type": "C3",
                    "plausibility_score": 0.80,
                }]
            },
            "knowledge_point_history": {},
            "diagnostic_trail": [],
        }
        result = await diagnose_B_stage(state)
        assert result["grid_label"] == "B×L"

    @pytest.mark.asyncio
    async def test_signal1_but_not_formula_yields_BL(self):
        """Signal 1 only (first step divergence) but not formula-related -> BxL"""
        state = {
            "reverse_path_result": {
                "paths": [{
                    "steps": ["看错了数字"],  # Not formula-related
                    "first_divergence_step_index": 0,
                    "divergence_operation_type": "C2",
                    "plausibility_score": 0.60,
                }]
            },
            "knowledge_point_history": {"三角函数": {"total": 4, "wrong": 4}},
            "diagnostic_trail": [],
        }
        result = await diagnose_B_stage(state)
        assert result["grid_label"] == "B×L"
