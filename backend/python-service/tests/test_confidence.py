import pytest
from nodes.calc_confidence import calc_confidence, apply_confidence_formula


class TestConfidenceFormula:
    def test_basic_formula_no_evidence(self):
        c = apply_confidence_formula(c_base=0.80, w_e_items=[], w_c_items=[], w_level=0)
        assert c == 0.80

    def test_with_supporting_evidence(self):
        c = apply_confidence_formula(
            c_base=0.80,
            w_e_items=[
                {"name": "强逻辑陷阱", "weight": 0.10},
                {"name": "plausibility>=0.8", "weight": 0.10},
            ],
            w_c_items=[],
            w_level=0,
        )
        assert c == 0.99  # 0.80+0.20=1.00 -> clamp(0.99)

    def test_clamp_to_099(self):
        c = apply_confidence_formula(
            c_base=0.85,
            w_e_items=[
                {"name": "强逻辑陷阱", "weight": 0.10},
                {"name": "plausibility>=0.8", "weight": 0.10},
                {"name": "历史高频", "weight": 0.10},
            ],
            w_c_items=[],
            w_level=0.05,
        )
        assert c == 0.99  # 0.85+0.30+0.05=1.20 -> clamp(0.99)

    def test_with_counter_evidence(self):
        c = apply_confidence_formula(
            c_base=0.80,
            w_e_items=[{"name": "plausibility>=0.8", "weight": 0.10}],
            w_c_items=[
                {"name": "同类题做对", "weight": 0.10},
                {"name": "层级反常", "weight": 0.15},
            ],
            w_level=0,
        )
        assert c == 0.65  # 0.80+0.10-0.10-0.15=0.65

    def test_clamp_to_zero(self):
        c = apply_confidence_formula(
            c_base=0.65,
            w_e_items=[],
            w_c_items=[
                {"name": "同类题做对", "weight": 0.10},
                {"name": "层级反常", "weight": 0.15},
                {"name": "层级严重不符", "weight": 0.30},
            ],
            w_level=-0.05,
        )
        assert c == 0.05  # 0.65-0.55-0.05=0.05


class TestCalcConfidenceNode:
    @pytest.mark.asyncio
    async def test_full_confidence_CO_with_evidence(self):
        state = {
            "grid_label": "C×O",
            "reverse_path_result": {
                "paths": [{"plausibility_score": 0.92}]
            },
            "trap_analysis": [{"label": "A", "trap_type": "强逻辑陷阱"}],
            "student_choice": "A",
            "error_distribution": {"C×O": 0.35, "B×K": 0.20},
            "student_level": "L3",
            "question_difficulty": 6,
            "knowledge_point_history": {"三角函数": {"total": 5, "wrong": 2}},
        }
        result = await calc_confidence(state)
        breakdown = result["confidence_breakdown"]
        assert breakdown["c_base"] == 0.80
        assert len(breakdown["w_e_items"]) >= 2  # trap + plausibility
        assert result["confidence"] >= 0.80
        assert result["confidence_level"] == "确诊"

    @pytest.mark.asyncio
    async def test_confidence_for_undetermined_is_zero(self):
        state = {
            "grid_label": "未确定",
            "student_level": "L4",
            "question_difficulty": 5,
        }
        result = await calc_confidence(state)
        assert result["confidence"] == 0
        assert result["confidence_level"] == "存疑"

    @pytest.mark.asyncio
    async def test_confidence_for_time_shortage_is_zero(self):
        state = {
            "grid_label": "时间不足",
            "student_level": "L4",
            "question_difficulty": 5,
        }
        result = await calc_confidence(state)
        assert result["confidence"] == 0
        assert result["needs_confirmation"] is False

    @pytest.mark.asyncio
    async def test_level_anomaly_counter_evidence(self):
        """L1 student diagnosed BxK -> -0.15 counter evidence"""
        state = {
            "grid_label": "B×K",
            "reverse_path_result": {"paths": [{"plausibility_score": 0.70}]},
            "trap_analysis": None,
            "student_choice": "A",
            "error_distribution": None,
            "student_level": "L1",
            "question_difficulty": 5,
            "knowledge_point_history": None,
        }
        result = await calc_confidence(state)
        breakdown = result["confidence_breakdown"]
        assert any(item["name"] == "层级反常（高分犯低级）" for item in breakdown["w_c_items"])
        assert result["confidence"] < 0.75
