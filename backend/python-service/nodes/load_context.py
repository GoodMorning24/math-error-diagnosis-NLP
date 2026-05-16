import logging
from services.mongodb import MongoDBService

logger = logging.getLogger(__name__)


async def load_context(state: dict, mongo: MongoDBService) -> dict:
    """Load all required data from MongoDB into state."""
    try:
        exam = await mongo.load_exam(state["exam_id"])
        student = await mongo.load_student(state["student_id"])
        student_answer = await mongo.load_student_answer(state["student_answer_id"])
        question_solutions = await mongo.load_question_solutions(state["exam_id"])

        knowledge_points = set()
        if exam and "questions" in exam:
            for q in exam["questions"]:
                for kp in q.get("knowledgePoints", []):
                    knowledge_points.add(kp)

        error_distribution = await mongo.load_error_distribution(state["student_id"])
        knowledge_point_history = await mongo.load_knowledge_point_history(
            state["student_id"], list(knowledge_points)
        )

        return {
            "exam": exam,
            "student": student,
            "student_answer": student_answer,
            "question_solutions": question_solutions or {},
            "error_distribution": error_distribution,
            "knowledge_point_history": knowledge_point_history,
            "analysis_status": "loading",
        }
    except Exception as e:
        logger.error(f"load_context failed: {e}")
        return {
            "analysis_status": "error",
            "errors_log": [f"load_context: {str(e)}"],
        }
