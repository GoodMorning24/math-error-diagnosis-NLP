import pytest
from nodes.diagnose_c import diagnose_C_stage


class TestCODiagnosis:
    @pytest.mark.asyncio
    async def test_c2_operation_type_yields_CO(self):
        state = {
            "reverse_path_result": {
                "paths": [{
                    "steps": ['step1', 'step2', 'wrong'],
                    "first_divergence_step_index": 2,
                    "divergence_operation_type": "C2",
                    "plausibility_score": 0.92,
                }]
            },
            "diagnostic_trail": [],
        }
        result = await diagnose_C_stage(state)
        assert result["grid_label"] == "C×O"
        assert result["confidence"] >= 0.80


class TestCLDiagnosis:
    @pytest.mark.asyncio
    async def test_c5_operation_type_yields_CL(self):
        state = {
            "reverse_path_result": {
                "paths": [{
                    "steps": ['step1', 'step2', 'wrong'],
                    "first_divergence_step_index": 1,
                    "divergence_operation_type": "C5",
                    "plausibility_score": 0.85,
                }]
            },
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
                    "steps": ['step1', 'step2'],
                    "first_divergence_step_index": 0,
                    "divergence_operation_type": "C4",
                    "plausibility_score": 0.70,
                }]
            },
            "diagnostic_trail": [],
        }
        result = await diagnose_C_stage(state)
        assert result["grid_label"] == "S-Select"
        assert result["confidence"] == 0.65

    @pytest.mark.asyncio
    async def test_no_match_falls_to_B_stage(self):
        state = {
            "reverse_path_result": {
                "paths": [{
                    "steps": ['step1', 'unknown'],
                    "first_divergence_step_index": 0,
                    "divergence_operation_type": "UNKNOWN",
                    "plausibility_score": 0.50,
                }]
            },
            "diagnostic_trail": [],
        }
        result = await diagnose_C_stage(state)
        assert result.get("grid_label") is None
        assert len(result.get("diagnostic_trail", [])) > 0

    @pytest.mark.asyncio
    async def test_empty_paths_returns_trail(self):
        state = {
            "reverse_path_result": {"paths": []},
            "diagnostic_trail": [],
        }
        result = await diagnose_C_stage(state)
        assert result.get("grid_label") is None
        assert result["diagnostic_trail"][-1]["result"] == "no_paths"

    @pytest.mark.asyncio
    async def test_low_plausibility_c2_falls_to_SSelect(self):
        """C2 + plausibility<0.5 + step=0 -> S-Select (direction deviation)."""
        state = {
            "reverse_path_result": {
                "paths": [{
                    "steps": ['step0'],
                    "first_divergence_step_index": 0,
                    "divergence_operation_type": "C2",
                    "plausibility_score": 0.45,
                }]
            },
            "diagnostic_trail": [],
        }
        result = await diagnose_C_stage(state)
        assert result["grid_label"] == "S-Select"
