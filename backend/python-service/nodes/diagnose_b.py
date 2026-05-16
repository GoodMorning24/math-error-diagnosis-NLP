BK_BASE = 0.75
BL_BASE = 0.70

_FORMULA_KEYWORDS = ["公式", "定理", "定义", "定律", "性质", "法则", "展开", "恒等"]


async def diagnose_B_stage(state: dict) -> dict:
    """B stage diagnosis: BxK -> BxL (pure rules, zero LLM).

    BxO is not reachable via this path in Phase 1 -- it only comes from
    Rule 1 variant (direct_DO_AO node).
    """
    reverse = state.get("reverse_path_result", {})
    paths = reverse.get("paths", [])
    primary = paths[0] if paths else {}
    kp_history = state.get("knowledge_point_history", {})
    trail = list(state.get("diagnostic_trail", []))

    step_index = primary.get("first_divergence_step_index", -1)
    steps = primary.get("steps", [])
    first_step = steps[0] if steps else ""

    # Signal 1: divergence at first step (index 0)
    signal1 = step_index == 0

    # Signal 2: first step involves formula/theorem
    signal2 = signal1 and any(kw in first_step for kw in _FORMULA_KEYWORDS)

    # Signal 3: same-KP repeated failures (>= 3 and all wrong)
    signal3 = False
    for stats in kp_history.values():
        if stats.get("wrong", 0) >= 3 and stats.get("total", 0) == stats.get("wrong", 0):
            signal3 = True
            break

    signals = []
    if signal1:
        signals.append(1)
    if signal2:
        signals.append(2)
    if signal3:
        signals.append(3)

    # BxK: signal 1+2 required, signal 3 confirms
    if signal1 and signal2:
        confidence = BK_BASE
        if signal3:
            confidence += 0.10
        confidence = min(confidence, 0.99)
        return {
            "grid_label": "B×K",
            "confidence": confidence,
            "needs_confirmation": confidence < 0.80,
            "diagnosis_detail": {
                "signal_match": signals,
                "depth": _determine_bk_depth(signal3, kp_history),
                "first_step_content": first_step,
            },
            "diagnostic_trail": trail
            + [{"stage": "B", "result": "B×K", "signals": signals}],
            "pending_arbitration": False,
        }

    # BxL: BxK excluded (insufficient signals) -> degraded label
    return {
        "grid_label": "B×L",
        "confidence": BL_BASE,
        "needs_confirmation": True,
        "diagnosis_detail": {
            "note": "待跨题仲裁确认 B×L vs B×K",
            "signals_found": signals,
        },
        "diagnostic_trail": trail
        + [{"stage": "B", "result": "B×L", "signals": signals}],
        "pending_arbitration": True,
    }


def _determine_bk_depth(signal3: bool, kp_history: dict) -> str:
    if signal3:
        for stats in kp_history.values():
            if stats.get("wrong", 0) >= 5 and stats.get("total", 0) == stats.get("wrong", 0):
                return "完全空白"
        return "记忆模糊"
    return "理解偏差"
