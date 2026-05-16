async def pre_filter(state: dict) -> dict:
    """Identify wrong/empty answers and record their indices."""
    import logging
    logger = logging.getLogger(__name__)
    student_answer = state.get("student_answer") or {}
    answers = student_answer.get("answers", [])

    wrong_indices = []
    for i, answer in enumerate(answers):
        score = answer.get("score", 0)
        max_score = answer.get("maxScore", 0)
        is_wrong = score < max_score if max_score > 0 else True
        is_empty = not answer.get("selectedOption")
        logger.info(
            f"pre_filter Q{i+1}: score={score}, maxScore={max_score}, "
            f"is_wrong={is_wrong}, is_empty={is_empty}, "
            f"selectedOption={answer.get('selectedOption')}, "
            f"content={str(answer.get('content', ''))[:30]}"
        )
        if is_wrong or is_empty:
            wrong_indices.append(i)

    logger.info(f"pre_filter result: wrong_indices={wrong_indices} (total answers={len(answers)})")
    return {
        "analysis_status": "routing",
        "wrong_indices": wrong_indices,
    }
