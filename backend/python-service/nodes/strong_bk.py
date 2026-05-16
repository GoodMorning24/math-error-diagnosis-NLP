async def strong_BK(state: dict) -> dict:
    """Rule 2 strong signal: BxK diagnosed by pure rule (zero LLM)."""
    # Determine which KP triggered the rule
    kp_history = state.get("knowledge_point_history", {})
    triggering_kp = ""
    for kp, stats in kp_history.items():
        if stats.get("wrong", 0) >= 3 and stats.get("total", 0) == stats.get("wrong", 0):
            triggering_kp = kp
            break

    # Confidence: C_base(0.75) + historical match if applicable
    confidence = 0.75
    error_dist = state.get("error_distribution")
    if error_dist:
        b_k_freq = error_dist.get("B×K", 0)
        if b_k_freq >= 0.05:
            confidence += 0.10

    confidence = min(confidence, 0.99)

    return {
        "grid_label": "B×K",
        "confidence": confidence,
        "needs_confirmation": confidence < 0.80,
        "diagnosis_detail": {
            "signal": "同知识点>=3次全错",
            "knowledge_point": triggering_kp,
            "history": kp_history.get(triggering_kp, {}),
        },
        "diagnostic_trail": [],
        "pending_arbitration": False,
        "routing_path": "strong_BK",
    }
