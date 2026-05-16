async def route_question(state: dict) -> dict:
    """Route to one of 3 diagnostic paths per Rules 1/2/3."""
    if _check_rule1(state):
        return {"routing_path": "direct_DO_AO"}
    if _check_rule2(state):
        return {"routing_path": "strong_BK"}
    return {"routing_path": "standard_backward"}


def _check_rule1(state: dict) -> bool:
    """(L1 or L2) AND position <= 5 AND difficulty <= 3"""
    level = state.get("student_level", "L4")
    if level not in ("L1", "L2"):
        return False
    if state.get("question_position", 99) > 5:
        return False
    if state.get("question_difficulty", 99) > 3:
        return False
    return True


def _check_rule2(state: dict) -> bool:
    """Same knowledge point failed >= 3 times, all attempts wrong."""
    kp_history = state.get("knowledge_point_history")
    if not kp_history:
        return False
    for kp, stats in kp_history.items():
        if stats.get("wrong", 0) >= 3 and stats.get("total", 0) == stats.get("wrong", 0):
            return True
    return False
