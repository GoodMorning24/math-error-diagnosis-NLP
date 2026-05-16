from langgraph.graph import StateGraph, END
from state import PerQuestionState, ReversePathState
from typing import Callable


def build_per_question_graph(llm_service_getter: Callable) -> StateGraph:
    """Build the per-question diagnostic subgraph for Send API parallel execution."""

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

    async def run_reverse_path(state: dict) -> dict:
        """Run reverse path tool - one LLM call, cached in state."""
        llm = llm_service_getter()
        q = state.get("question", {})
        raw_options = q.get("options", [])
        # Gap 6: Convert string[] to [{"label": "A", "text": "..."}, ...]
        options = []
        labels = ["A", "B", "C", "D", "E", "F", "G", "H"]
        for i, opt in enumerate(raw_options):
            if isinstance(opt, dict):
                options.append(opt)
            elif isinstance(opt, str):
                options.append({"label": labels[i] if i < len(labels) else str(i), "content": opt})
        rp_state = {
            "question_stem": q.get("content", ""),
            "options": options,
            "correct_answer": state.get("correct_answer", ""),
            "reasoning_text": state.get("reasoning_text", ""),
            "student_choice": state.get("student_choice", ""),
        }
        result = await call_reverse_path_llm(rp_state, llm)
        return {"reverse_path_result": result}

    builder = StateGraph(PerQuestionState)

    builder.add_node("precheck", precheck_empty)
    builder.add_node("route", route_question)
    builder.add_node("direct", direct_DO_AO)
    builder.add_node("strong_bk", strong_BK)
    builder.add_node("reverse_path", run_reverse_path)
    builder.add_node("diagnose_c", diagnose_C_stage)
    builder.add_node("diagnose_b", diagnose_B_stage)
    builder.add_node("fallback", diagnose_fallback)
    builder.add_node("calc_conf", calc_confidence)
    builder.add_node("build", build_result)

    builder.set_entry_point("precheck")

    # precheck -> route (if not empty) or build (if empty)
    builder.add_conditional_edges(
        "precheck",
        lambda s: "build" if s.get("grid_label") else "route",
        {"build": "build", "route": "route"},
    )

    # route -> direct / strong_bk / reverse_path
    builder.add_conditional_edges(
        "route",
        lambda s: s.get("routing_path", "standard_backward"),
        {
            "direct_DO_AO": "direct",
            "strong_BK": "strong_bk",
            "standard_backward": "reverse_path",
        },
    )

    # direct / strong_bk -> build (skip C/B stages)
    builder.add_edge("direct", "build")
    builder.add_edge("strong_bk", "build")

    # Standard path: reverse_path -> diagnose_c
    builder.add_edge("reverse_path", "diagnose_c")

    # diagnose_c -> build (if matched) or diagnose_b (if not)
    builder.add_conditional_edges(
        "diagnose_c",
        lambda s: "build" if s.get("grid_label") else "diagnose_b",
        {"build": "build", "diagnose_b": "diagnose_b"},
    )

    # diagnose_b -> build (if matched) or fallback (if not)
    builder.add_conditional_edges(
        "diagnose_b",
        lambda s: "build" if s.get("grid_label") else "fallback",
        {"build": "build", "fallback": "fallback"},
    )

    # fallback -> calc_conf -> build
    builder.add_edge("fallback", "calc_conf")
    builder.add_edge("calc_conf", "build")
    builder.add_edge("build", END)

    return builder
