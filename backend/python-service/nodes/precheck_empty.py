from typing import Optional


async def precheck_empty(state: dict) -> Optional[dict]:
    """Handle CHOICE_EMPTY: unanswered question. Returns result dict
    if the question was empty, or None to pass through to routing."""
    if state.get("student_choice") is not None:
        return None

    total_questions = 25  # Default; can be overridden via state in future
    question_position = state.get("question_position", 1)
    threshold = int(total_questions * 0.8)

    if question_position > threshold:
        result = {
            "grid_label": "时间不足",
            "confidence": 0,
            "confidence_level": "存疑",
            "needs_confirmation": False,
        }
        return {
            "grid_label": "时间不足",
            "confidence": 0,
            "needs_confirmation": False,
            "diagnosis_detail": {"note": "题目位置靠后，判定为时间不足/跳过"},
            "diagnostic_trail": [],
            "result": result,
            "question_results": [result],
        }
    else:
        result = {
            "grid_label": "B×K",
            "confidence": 0.5,
            "confidence_level": "疑似",
            "needs_confirmation": True,
        }
        return {
            "grid_label": "B×K",
            "confidence": 0.5,
            "needs_confirmation": True,
            "diagnosis_detail": {"note": "未作答-疑似知识空白"},
            "diagnostic_trail": [],
            "result": result,
            "question_results": [result],
        }
