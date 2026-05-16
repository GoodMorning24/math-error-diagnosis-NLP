from motor.motor_asyncio import AsyncIOMotorClient
from bson import ObjectId
from typing import Optional, Dict, List
from datetime import datetime
import logging

logger = logging.getLogger(__name__)


def _to_objectid(id_str: str):
    """Convert string to ObjectId, handling both hex strings and plain strings."""
    try:
        return ObjectId(id_str)
    except Exception:
        return id_str


class MongoDBService:
    def __init__(self, uri: str, db_name: str):
        self.uri = uri
        self.db_name = db_name
        self.client: Optional[AsyncIOMotorClient] = None
        self.db = None

    async def connect(self):
        self.client = AsyncIOMotorClient(self.uri)
        self.db = self.client[self.db_name]

    async def disconnect(self):
        if self.client:
            self.client.close()

    async def ping(self) -> bool:
        try:
            await self.client.admin.command("ping")
            return True
        except Exception:
            return False

    # ── Read operations ──

    async def load_exam(self, exam_id: str) -> Optional[Dict]:
        return await self.db["exams"].find_one({"_id": _to_objectid(exam_id)})

    async def load_student(self, student_id: str) -> Optional[Dict]:
        return await self.db["students"].find_one({"_id": _to_objectid(student_id)})

    async def load_student_answer(self, student_answer_id: str) -> Optional[Dict]:
        return await self.db["studentanswers"].find_one({"_id": _to_objectid(student_answer_id)})

    async def load_question_solutions(self, exam_id: str) -> Dict[int, Dict]:
        cursor = self.db["questionsolutions"].find({"examId": _to_objectid(exam_id)})
        result = {}
        async for doc in cursor:
            q_num = doc.get("questionNumber")
            if q_num:
                result[q_num] = {
                    "reasoning": doc.get("reasoning", ""),
                    "answer": doc.get("answer", ""),
                    "trapAnalysis": doc.get("trapAnalysis", []),
                }
        return result

    async def load_error_distribution(self, student_id: str) -> Dict[str, float]:
        pipeline = [
            {"$match": {"studentId": ObjectId(student_id)}},
            {"$group": {"_id": "$analysis.gridLabel", "count": {"$sum": 1}}},
        ]
        cursor = self.db["studentmistakes"].aggregate(pipeline)
        distribution = {}
        total = 0
        rows = []
        async for doc in cursor:
            rows.append(doc)
            total += doc["count"]
        for row in rows:
            label = row["_id"]
            if label not in ("未确定", "时间不足"):
                distribution[label] = row["count"] / total if total > 0 else 0
        return distribution

    async def load_knowledge_point_history(
        self, student_id: str, knowledge_points: List[str]
    ) -> Dict:
        """Load error count per knowledge point from StudentMistake collection.

        Queries StudentMistake (not StudentAnswer) because StudentAnswer lacks
        knowledgePoint/isCorrect fields. Uses knowledgePointIds array written
        by save_student_mistake.
        """
        result = {}
        for kp in knowledge_points:
            wrong = await self.db["studentmistakes"].count_documents({
                "studentId": ObjectId(student_id),
                "knowledgePointIds": kp,
            })
            result[kp] = {"total": wrong, "wrong": wrong}
        return result

    # ── Write operations ──

    async def save_student_mistake(
        self,
        student_id: str,
        exam_id: str,
        question_id: str,
        grid_label: str,
        confidence: float,
        confidence_level: str,
        diagnosis_detail: Optional[Dict],
        routing_path: str,
        diagnostic_trail: Optional[List[Dict]],
        needs_confirmation: bool,
        pending_arbitration: bool,
        knowledge_point_ids: Optional[List[str]] = None,
    ):
        set_fields = {
            "sourceType": "SYSTEM_EXAM",
            "sourceReference.examId": ObjectId(exam_id),
            "lastErrorAt": datetime.utcnow(),
            "analysis.gridLabel": grid_label,
            "analysis.confidence": confidence,
            "analysis.confidenceLevel": confidence_level,
            "analysis.diagnosisDetail": diagnosis_detail,
            "analysis.routingPath": routing_path,
            "analysis.diagnosticTrail": diagnostic_trail,
            "analysis.needsConfirmation": needs_confirmation,
            "analysis.pendingArbitration": pending_arbitration,
        }
        if knowledge_point_ids:
            set_fields["knowledgePointIds"] = knowledge_point_ids

        await self.db["studentmistakes"].update_one(
            {
                "studentId": ObjectId(student_id),
                "questionId": ObjectId(question_id),
            },
            {
                "$set": set_fields,
                "$setOnInsert": {
                    "status": "OPEN",
                },
                "$inc": {"errorCount": 1},
            },
            upsert=True,
        )

    async def save_analysis_progress(
        self, student_answer_id: str, question_number: int, status: str
    ):
        """Write per-question analysis progress (1-based question_number)."""
        inc = {"completedQuestions": 1} if status == "done" else {}
        await self.db["analysisprogresses"].update_one(
            {"studentAnswerId": student_answer_id},
            {
                "$set": {
                    "status": "running",
                    f"questionStatus.{question_number}.status": status,
                    f"questionStatus.{question_number}.completedAt": datetime.utcnow(),
                },
                "$setOnInsert": {"startedAt": datetime.utcnow()},
                "$inc": inc,
            },
            upsert=True,
        )

    async def upsert_knowledge_profile(
        self,
        student_id: str,
        knowledge_point: str,
        accuracy_rate: float,
        grid_label_distribution: Dict[str, float],
    ):
        await self.db["StudentKnowledgeProfile"].update_one(
            {"studentId": student_id, "knowledgePoint": knowledge_point},
            {
                "$set": {
                    "accuracyRate": accuracy_rate,
                    "gridLabelDistribution": grid_label_distribution,
                }
            },
            upsert=True,
        )
