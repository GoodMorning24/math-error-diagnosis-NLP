
async def build_result(state: dict) -> dict:
    """Build QuestionResult from final state."""
    confidence = state.get("confidence", 0)
    if confidence >= 0.80:
        level = "确诊"
    elif confidence >= 0.50:
        level = "疑似"
    else:
        level = "存疑"

    result = {
        "question_number": state.get("question_index", 0) + 1,
        "student_choice": state.get("student_choice"),
        "correct_answer": state.get("correct_answer"),
        "routing_path": state.get("routing_path"),
        "grid_label": state.get("grid_label"),
        "diagnosis_detail": state.get("diagnosis_detail"),
        "diagnostic_trail": state.get("diagnostic_trail"),
        "confidence": confidence,
        "confidence_breakdown": state.get("confidence_breakdown", {}),
        "confidence_level": level,
        "needs_confirmation": state.get("needs_confirmation", confidence < 0.80),
        "confirmation_question": _build_confirmation_question(state),
        "pending_arbitration": state.get("pending_arbitration"),
    }
    return {"result": result, "question_results": [result]}


def _build_confirmation_question(state: dict) -> str | None:
    label = state.get("grid_label", "")
    if not label or label == "未确定":
        return "请人工判定该题的错因类型"
    return f"诊断结果为 {label}，置信度 {state.get('confidence', 0):.2f}，请确认"
