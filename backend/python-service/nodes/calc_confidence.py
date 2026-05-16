from typing import List, Dict

C_BASE_MAP = {
    "D×O": 0.85,
    "C×O": 0.80,
    "C×L": 0.75,
    "B×K": 0.75,
    "B×L": 0.70,
    "S-Select": 0.65,
    "B×O": 0.65,
    "A×O": 0.65,
    "未确定": 0,
}


def apply_confidence_formula(
    c_base: float,
    w_e_items: List[Dict],
    w_c_items: List[Dict],
    w_level: float,
) -> float:
    """C = C_base + sum(W_e) - sum(W_c) + W_level, clamped to [0, 0.99]"""
    w_e_sum = sum(item["weight"] for item in w_e_items[:4])
    w_c_sum = sum(item["weight"] for item in w_c_items[:3])
    raw = c_base + w_e_sum - w_c_sum + w_level
    return round(max(0.0, min(raw, 0.99)), 2)


def _collect_supporting_evidence(state: dict) -> List[Dict]:
    """Collect W_e (supporting evidence) items."""
    items = []

    # Trap: student's chosen option is a strong logic trap
    trap_analysis = state.get("trap_analysis") or []
    student_choice = state.get("student_choice")
    if trap_analysis and student_choice:
        for trap in trap_analysis:
            if trap.get("label") == student_choice and trap.get("trap_type") == "强逻辑陷阱":
                items.append({"name": "强逻辑陷阱", "weight": 0.10})
                break

    # Reverse path plausibility >= 0.8
    reverse = state.get("reverse_path_result", {})
    paths = reverse.get("paths", [])
    if paths and paths[0].get("plausibility_score", 0) >= 0.80:
        items.append({"name": "错误路径高可信", "weight": 0.10})

    # Historical distribution match
    error_dist = state.get("error_distribution")
    grid_label = state.get("grid_label")
    if error_dist and grid_label and grid_label not in ("未确定", "时间不足"):
        sorted_labels = sorted(error_dist.items(), key=lambda x: x[1], reverse=True)
        top2_labels = [label for label, _ in sorted_labels[:2]]
        if grid_label in top2_labels:
            items.append({"name": "学生历史高频匹配", "weight": 0.10})
        elif error_dist.get(grid_label, 0) >= 0.05:
            items.append({"name": "学生历史中频匹配", "weight": 0.05})

    return items


def _collect_counter_evidence(state: dict) -> List[Dict]:
    """Collect W_c (counter evidence) items."""
    items = []
    student_level = state.get("student_level", "L4")
    grid_label = state.get("grid_label", "")

    # Same-KP question answered correctly
    kp_history = state.get("knowledge_point_history") or {}
    for stats in kp_history.values():
        if stats.get("total", 0) > stats.get("wrong", 0):
            items.append({"name": "同类题做对1道", "weight": 0.10})
            break

    # Level anomaly: L1/L2 diagnosed as BxK or CxO
    if student_level in ("L1", "L2") and grid_label in ("B×K", "C×O"):
        items.append({"name": "层级反常（高分犯低级）", "weight": 0.15})

    # Level anomaly: L5-L7 diagnosed as BxL or CxL
    if student_level in ("L5", "L6", "L7") and grid_label in ("B×L", "C×L"):
        items.append({"name": "层级反常（低分犯高级）", "weight": 0.15})

    # Severe mismatch: L5-L7 on hard problem but not BxK
    difficulty = state.get("question_difficulty", 5)
    if (
        student_level in ("L5", "L6", "L7")
        and difficulty > 3
        and grid_label != "B×K"
        and grid_label != "未确定"
    ):
        items.append({"name": "层级严重不符", "weight": 0.30})

    return items


def _compute_w_level(state: dict) -> float:
    """W_level: level x difficulty adjustment."""
    student_level = state.get("student_level", "L4")
    difficulty = state.get("question_difficulty", 5)

    if student_level in ("L1", "L2") and difficulty <= 3:
        return 0.05
    if student_level in ("L5", "L6", "L7") and 4 <= difficulty <= 7:
        return -0.05
    return 0


async def calc_confidence(state: dict) -> dict:
    """Calculate confidence score and 三级判定."""
    grid_label = state.get("grid_label", "未确定")

    # Special cases
    if grid_label == "未确定":
        return {
            "confidence": 0,
            "confidence_level": "存疑",
            "needs_confirmation": True,
            "confidence_breakdown": {"c_base": 0, "note": "未确定"},
        }
    if grid_label == "时间不足":
        return {
            "confidence": 0,
            "confidence_level": "存疑",
            "needs_confirmation": False,
            "confidence_breakdown": {"c_base": 0, "note": "时间不足"},
        }

    c_base = C_BASE_MAP.get(grid_label, 0.65)
    w_e_items = _collect_supporting_evidence(state)
    w_c_items = _collect_counter_evidence(state)
    w_level = _compute_w_level(state)
    w_e_sum = sum(item["weight"] for item in w_e_items[:4])
    w_c_sum = sum(item["weight"] for item in w_c_items[:3])
    raw = c_base + w_e_sum - w_c_sum + w_level

    confidence = apply_confidence_formula(c_base, w_e_items, w_c_items, w_level)

    if confidence >= 0.80:
        level = "确诊"
    elif confidence >= 0.50:
        level = "疑似"
    else:
        level = "存疑"

    return {
        "confidence": confidence,
        "confidence_level": level,
        "needs_confirmation": 0.50 <= confidence < 0.80,
        "confidence_breakdown": {
            "c_base": c_base,
            "w_e_items": [{"name": i["name"], "weight": i["weight"]} for i in w_e_items[:4]],
            "w_e_sum": w_e_sum,
            "w_c_items": [{"name": i["name"], "weight": i["weight"]} for i in w_c_items[:3]],
            "w_c_sum": w_c_sum,
            "w_level": w_level,
            "raw": round(raw, 2),
            "clamped": confidence,
        },
    }
