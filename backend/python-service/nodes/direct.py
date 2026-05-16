# Option adjacency: standard A-B-C-D sequence on answer card
_ADJACENCY_MAP = {
    "A": {"B"},
    "B": {"A", "C"},
    "C": {"B", "D"},
    "D": {"C"},
}


def _are_adjacent(student_choice: str, correct_answer: str) -> bool:
    return correct_answer in _ADJACENCY_MAP.get(student_choice, set())


def _check_same_kp_all_correct(knowledge_point_history: dict | None) -> bool:
    """Check if any same-KP questions have been answered correctly."""
    if not knowledge_point_history:
        return False
    for stats in knowledge_point_history.values():
        if stats.get("total", 0) > 0 and stats.get("wrong", 0) == 0:
            return True
    return False


async def direct_DO_AO(state: dict) -> dict:
    """Rule 1 direct path: DxO / AxO / BxO (pure rules, zero LLM)."""
    student_choice = state.get("student_choice")
    correct_answer = state["correct_answer"]
    kp_history = state.get("knowledge_point_history")

    if _are_adjacent(student_choice, correct_answer):
        grid_label = "D×O"
        confidence = 0.85
        pending_arbitration = False
    elif _check_same_kp_all_correct(kp_history):
        grid_label = "B×O"
        confidence = 0.65
        pending_arbitration = True
    else:
        grid_label = "A×O"
        confidence = 0.65
        pending_arbitration = False

    return {
        "grid_label": grid_label,
        "confidence": confidence,
        "pending_arbitration": pending_arbitration,
        "diagnosis_detail": {
            "rule": "Rule 1",
            "label": grid_label,
            "adjacent": _are_adjacent(student_choice, correct_answer),
        },
        "diagnostic_trail": [],
        "needs_confirmation": confidence < 0.80,
        "routing_path": "direct_DO_AO",
    }
