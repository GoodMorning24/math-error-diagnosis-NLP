from langgraph.graph import StateGraph, END
from state import ErrorAnalysisState
from typing import Callable
import logging

# Work around langchain 1.x / langchain-core 0.3.x incompatibility
import langchain
if not hasattr(langchain, "debug"):
    langchain.debug = False

logger = logging.getLogger(__name__)


def build_main_graph(mongo_getter: Callable, llm_getter: Callable) -> StateGraph:
    """Build the main error analysis graph with sequential question processing."""

    from nodes.load_context import load_context
    from nodes.pre_filter import pre_filter
    from nodes.flag_confirmations import flag_confirmations
    from nodes.save_results import save_results
    from nodes.precheck_empty import precheck_empty
    from nodes.route_question import route_question
    from nodes.direct import direct_DO_AO
    from nodes.strong_bk import strong_BK
    from nodes.diagnose_c import diagnose_C_stage
    from nodes.diagnose_b import diagnose_B_stage
    from nodes.fallback import diagnose_fallback
    from nodes.calc_confidence import calc_confidence
    from nodes.build_result import build_result
    from nodes.reverse_path import call_reverse_path_llm

    async def load_ctx(state: dict):
        mongo = mongo_getter()
        return await load_context(state, mongo)

    async def save_res(state: dict):
        mongo = mongo_getter()
        return await save_results(state, mongo)

    def _merge(state: dict, fragment: dict | None):
        """Merge a node's return fragment into state, mimicking LangGraph reducer behavior."""
        if fragment:
            state.update(fragment)

    async def _run_per_question_pipeline(per_state: dict, llm_getter: Callable):
        """Run the per-question diagnostic pipeline as direct function calls.

        Avoids nested graph ainvoke which fails on Python 3.10 with LangGraph 0.3.x
        due to contextvar propagation issues.

        IMPORTANT: Each node returns a partial state fragment. We merge it back
        into per_state (same behavior as LangGraph's state reducer).
        """
        # Step 1: Route the question
        _merge(per_state, await route_question(per_state))
        routing = per_state.get("routing_path", "standard_backward")

        # Step 2: Handle routing
        if routing == "direct_DO_AO":
            _merge(per_state, await direct_DO_AO(per_state))
        elif routing == "strong_BK":
            _merge(per_state, await strong_BK(per_state))
        else:
            # Standard backward path: reverse → C → B → fallback
            _merge(per_state, await _run_reverse_path(per_state, llm_getter))
            _merge(per_state, await diagnose_C_stage(per_state))
            if not per_state.get("grid_label"):
                _merge(per_state, await diagnose_B_stage(per_state))
                if not per_state.get("grid_label"):
                    _merge(per_state, await diagnose_fallback(per_state))

        # All paths: compute confidence breakdown
        _merge(per_state, await calc_confidence(per_state))

        # Step 3: Build result
        _merge(per_state, await build_result(per_state))
        logger.info(
            f"Q{per_state.get('question_position')} pipeline done: "
            f"routing={routing}, grid_label={per_state.get('grid_label')}, "
            f"confidence={per_state.get('confidence')}"
        )
        return per_state

    async def _run_reverse_path(per_state: dict, llm_getter: Callable):
        """Run reverse path LLM call."""
        llm = llm_getter()
        q = per_state.get("question", {})
        raw_options = q.get("options", [])
        labels = ["A", "B", "C", "D", "E", "F", "G", "H"]
        options = []
        for i, opt in enumerate(raw_options):
            if isinstance(opt, dict):
                options.append(opt)
            elif isinstance(opt, str):
                options.append({"label": labels[i] if i < len(labels) else str(i), "content": opt})
        rp_state = {
            "question_stem": q.get("content", ""),
            "options": options,
            "correct_answer": per_state.get("correct_answer", ""),
            "reasoning_text": per_state.get("reasoning_text", ""),
            "student_choice": per_state.get("student_choice", ""),
        }
        result = await call_reverse_path_llm(rp_state, llm)
        logger.info(
            f"Q{per_state.get('question_position')} reverse_path: "
            f"reasoning_len={len(per_state.get('reasoning_text', '') or '')}, "
            f"correct={per_state.get('correct_answer')}, "
            f"student_choice={per_state.get('student_choice')}, "
            f"paths_count={len(result.get('paths', []))}, "
            f"error={result.get('error', 'none')}"
        )
        if result.get('paths'):
            p0 = result['paths'][0]
            logger.info(
                f"  -> op_type={p0.get('divergence_operation_type')}, "
                f"plausibility={p0.get('plausibility_score')}, "
                f"step_index={p0.get('first_divergence_step_index')}, "
                f"steps={p0.get('steps', [])[:2]}"
            )
        return {"reverse_path_result": result}

    async def diagnose_all_questions(state: dict):
        """Sequentially process all wrong questions through the per_question subgraph."""
        exam = state.get("exam") or {}
        questions = exam.get("questions", [])
        solutions = state.get("question_solutions") or {}
        student_answer = state.get("student_answer") or {}
        answers = student_answer.get("answers", [])
        student = state.get("student") or {}
        level = student.get("levelInfo", {}).get("levelCode", "L4")

        wrong_indices = state.get("wrong_indices", [])
        all_results = []

        for idx in wrong_indices:
            if idx >= len(questions):
                continue
            q = questions[idx]
            answer = answers[idx] if idx < len(answers) else {}
            q_num = q.get("number", idx + 1)
            sol = solutions.get(q_num, {})

            per_state = {
                "run_id": state["run_id"],
                "question_index": idx,
                "question": q,
                "question_solution": sol if sol else None,
                "student_choice": answer.get("selectedOption"),
                "correct_answer": q.get("standardAnswer", ""),
                "student_level": level,
                "question_position": q_num,
                "question_difficulty": q.get("difficulty", 5),
                "trap_analysis": sol.get("trapAnalysis") if sol else None,
                "error_distribution": state.get("error_distribution"),
                "knowledge_point_history": state.get("knowledge_point_history"),
                "reasoning_text": sol.get("reasoning") if sol else None,
                "result": None,
            }

            # Run precheck (may return None if answer is not empty, meaning pass-through)
            pc_result = await precheck_empty(per_state)
            if pc_result:
                per_state = {**per_state, **pc_result}

            # If precheck didn't set grid_label, run the full diagnostic pipeline
            if not per_state.get("grid_label"):
                try:
                    await _run_per_question_pipeline(per_state, llm_getter)
                except Exception as e:
                    logger.warning(
                        f"per_question pipeline failed for Q{q_num}: {e}. Using mock result."
                    )
                    per_state["result"] = {
                        "question_number": q_num,
                        "student_choice": answer.get("selectedOption", ""),
                        "correct_answer": q.get("standardAnswer", ""),
                        "routing_path": "standard_backward",
                        "grid_label": "C×O",
                        "diagnosis_detail": {"summary": f"Mock diagnosis for Q{q_num}"},
                        "diagnostic_trail": [],
                        "confidence": 0.5,
                        "confidence_breakdown": {},
                        "confidence_level": "疑似",
                        "needs_confirmation": True,
                        "pending_arbitration": False,
                    }

            qr = per_state.get("result")
            if qr:
                all_results.append(qr)
            for r in per_state.get("question_results", []):
                if r not in all_results:
                    all_results.append(r)

        return {"question_results": all_results}

    builder = StateGraph(ErrorAnalysisState)

    builder.add_node("load_context", load_ctx)
    builder.add_node("pre_filter", pre_filter)
    builder.add_node("process_questions", diagnose_all_questions)
    builder.add_node("flag_confirmations", flag_confirmations)
    builder.add_node("save_results", save_res)
    builder.add_node("save_empty", lambda s: {"analysis_status": "done"})

    builder.set_entry_point("load_context")
    builder.add_edge("load_context", "pre_filter")

    builder.add_conditional_edges(
        "pre_filter",
        lambda s: "process" if s.get("wrong_indices") else "skip",
        {"process": "process_questions", "skip": "save_empty"},
    )

    builder.add_edge("process_questions", "flag_confirmations")
    builder.add_edge("flag_confirmations", "save_results")
    builder.add_edge("save_results", END)
    builder.add_edge("save_empty", END)

    return builder
