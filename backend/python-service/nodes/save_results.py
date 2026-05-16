import logging
from services.mongodb import MongoDBService

logger = logging.getLogger(__name__)


async def save_results(state: dict, mongo: MongoDBService) -> dict:
    """Write diagnosis results to MongoDB."""
    results = state.get("question_results", [])
    student_id = state["student_id"]
    exam_id = state["exam_id"]
    exam = state.get("exam") or {}
    questions = exam.get("questions", [])

    for r in results:
        label = r.get("grid_label")
        if label in ("未确定", "时间不足"):
            continue

        q_num = r["question_number"]
        q_idx = q_num - 1
        if q_idx >= len(questions):
            logger.warning(f"question_number={q_num} out of range, skipping")
            continue
        question_id = str(questions[q_idx].get("_id", "")) if questions[q_idx].get("_id") else None
        if not question_id:
            logger.warning(f"Cannot map question_number={q_num} to question_id, skipping")
            continue

        # Extract knowledgePointIds from the exam question
        kp_ids = questions[q_idx].get("knowledgePoints", []) if q_idx < len(questions) else []

        try:
            await mongo.save_student_mistake(
                student_id=student_id,
                exam_id=exam_id,
                question_id=question_id,
                grid_label=label,
                confidence=r["confidence"],
                confidence_level=r["confidence_level"],
                diagnosis_detail=r.get("diagnosis_detail"),
                routing_path=r.get("routing_path", ""),
                diagnostic_trail=r.get("diagnostic_trail"),
                needs_confirmation=r.get("needs_confirmation", False),
                pending_arbitration=r.get("pending_arbitration", False),
                knowledge_point_ids=kp_ids,
            )
        except Exception as e:
            logger.error(f"Failed to save mistake for Q{r['question_number']}: {e}")
            return {"errors_log": [f"save_results Q{r['question_number']}: {str(e)}"]}

    return {"analysis_status": "done"}
