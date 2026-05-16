from typing import TypedDict, Literal, Annotated, List, Dict, Optional
from operator import add


class ErrorAnalysisState(TypedDict, total=False):
    # Run identity
    run_id: str
    analysis_status: Literal[
        "idle", "loading", "routing", "diagnosing",
        "confidence", "confirming", "saving", "done", "error",
    ]

    # Input (loaded by load_context)
    exam_id: str
    student_id: str
    student_answer_id: str
    exam: Optional[Dict]
    student: Optional[Dict]
    student_answer: Optional[Dict]
    question_solutions: Optional[Dict[int, Dict]]

    # History (loaded by load_context)
    error_distribution: Optional[Dict[str, float]]
    knowledge_point_history: Optional[Dict]

    # Output
    question_results: Annotated[List[Dict], add]

    # Internal
    wrong_indices: List[int]

    # Human interaction
    pending_confirmations: List[Dict]
    confirmation_index: int

    # Tracing
    errors_log: Annotated[List[str], add]


class PerQuestionState(TypedDict, total=False):
    # Run identity
    run_id: str

    # Current question input
    question_index: int
    question: Dict
    question_solution: Optional[Dict]
    student_choice: Optional[str]
    correct_answer: str

    # Context (from main graph)
    student_level: str
    question_position: int
    question_difficulty: int
    trap_analysis: Optional[List[Dict]]
    error_distribution: Optional[Dict[str, float]]
    knowledge_point_history: Optional[Dict]
    reasoning_text: Optional[str]

    # Routing
    routing_path: Optional[
        Literal["precheck_empty", "direct_DO_AO", "strong_BK", "standard_backward"]
    ]

    # Reverse path output
    reverse_path_result: Optional[Dict]

    # Diagnosis
    grid_label: Optional[str]
    diagnosis_detail: Optional[Dict]
    diagnostic_trail: Optional[List[Dict]]

    # Confidence
    confidence: Optional[float]
    confidence_breakdown: Optional[Dict]
    needs_confirmation: Optional[bool]

    # Final output
    result: Optional[Dict]


class ReversePathState(TypedDict, total=False):
    question_stem: str
    options: List[Dict]
    correct_answer: str
    reasoning_text: str
    student_choice: str
    paths: Optional[List[Dict]]


class QuestionResult(TypedDict, total=False):
    question_number: int
    student_choice: str
    correct_answer: str
    routing_path: str
    grid_label: str
    diagnosis_detail: Optional[Dict]
    diagnostic_trail: Optional[List[Dict]]
    confidence: float
    confidence_breakdown: Dict
    confidence_level: Literal["确诊", "疑似", "存疑"]
    needs_confirmation: bool
    confirmation_question: Optional[str]
    pending_arbitration: Optional[bool]
