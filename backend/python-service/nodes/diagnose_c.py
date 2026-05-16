# C stage operation type classification per spec (C1-C7 merge)
_CO_OPERATIONS = {"C1", "C2", "C3", "C7"}   # O
_CL_OPERATIONS = {"C5"}                        # L
_SS_OPERATIONS = {"C4", "C6"}                  # S

CO_BASE = 0.80
CL_BASE = 0.75
SS_BASE = 0.65

LLM_CONFIRM_SYSTEM = """You are a math teacher verifying a diagnosis.
Given the student's error path and the proposed classification, confirm or reject it.
Output JSON: {"confirmed": true/false, "reasoning": "brief explanation"}"""


async def diagnose_C_stage(state: dict) -> dict:
    """C stage: C×O -> C×L -> S-Select, rule-based + optional LLM confirmation."""
    import logging
    logger = logging.getLogger(__name__)
    reverse = state.get("reverse_path_result", {})
    paths = reverse.get("paths", [])
    if not paths:
        logger.info(f"Q{state.get('question_position')} diagnose_C: no paths, falling through")
        return {
            "diagnostic_trail": list(state.get("diagnostic_trail", []))
            + [{"stage": "C", "result": "no_paths"}],
        }

    primary = paths[0]
    op_type = primary.get("divergence_operation_type", "")
    plausibility = primary.get("plausibility_score", 0)
    step_index = primary.get("first_divergence_step_index", -1)
    trail = list(state.get("diagnostic_trail", []))

    logger.info(
        f"Q{state.get('question_position')} diagnose_C: "
        f"op_type={op_type}, plausibility={plausibility}, step_index={step_index}"
    )

    # Try LLM confirmation if llm_service is injected in state
    llm = state.get("_llm_service")

    if op_type in _CO_OPERATIONS and plausibility >= 0.50:
        if llm:
            confirmed = await _llm_confirm(llm, primary, "C×O")
            if not confirmed:
                return await _diagnose_fallback(primary, op_type, plausibility, trail, llm)
        return _build_c_result("C×O", CO_BASE, op_type, step_index, plausibility, trail, primary)

    if op_type in _CL_OPERATIONS and plausibility >= 0.50:
        if llm:
            confirmed = await _llm_confirm(llm, primary, "C×L")
            if not confirmed:
                return await _diagnose_fallback(primary, op_type, plausibility, trail, llm)
        return _build_c_result("C×L", CL_BASE, op_type, step_index, plausibility, trail, primary)

    if op_type in _SS_OPERATIONS or (step_index == 0 and plausibility < 0.50):
        return {
            "grid_label": "S-Select",
            "confidence": SS_BASE,
            "needs_confirmation": True,
            "diagnosis_detail": {
                "divergence_operation_type": op_type,
                "plausibility_score": plausibility,
                "s_select_hints": {
                    "b_weight": 0.0,
                    "c_weight": 0.0,
                    "note": "Phase 1",
                },
            },
            "diagnostic_trail": trail
            + [{"stage": "C", "result": "S-Select", "reason": f"op_type={op_type}"}],
        }

    trail.append({
        "stage": "C",
        "candidates": [
            {"label": "C×O", "score": _score_for(_CO_OPERATIONS, op_type, plausibility)},
            {"label": "C×L", "score": _score_for(_CL_OPERATIONS, op_type, plausibility)},
        ],
        "result": "no_match",
    })
    return {"diagnostic_trail": trail}


async def _llm_confirm(llm, primary: dict, label: str) -> bool:
    """Ask LLM to confirm or reject the proposed diagnosis."""
    try:
        steps = primary.get("steps", [])
        user_prompt = f"Error path steps: {steps}\nProposed label: {label}\nOperation type: {primary.get('divergence_operation_type')}\nPlausibility: {primary.get('plausibility_score')}"
        response = await llm.chat_completion(
            system_prompt=LLM_CONFIRM_SYSTEM,
            user_prompt=user_prompt,
            response_format={"type": "json_object"},
            temperature=0.1,
            max_tokens=256,
        )
        data = llm.parse_json_response(response)
        return data.get("confirmed", True)
    except Exception:
        return True  # Default to trusting the rule when LLM fails


async def _diagnose_fallback(primary, op_type, plausibility, trail, llm) -> dict:
    """When LLM rejects CO/CL, try the next classification."""
    trail.append({"stage": "C", "rejected": "LLM override", "op_type": op_type})
    # Fall through to B stage
    return {"diagnostic_trail": trail}


def _score_for(ops: set, op_type: str, plausibility: float) -> float:
    if op_type in ops:
        return round(plausibility * 0.5 + 0.25, 2)
    return 0.0


def _build_c_result(
    label: str, c_base: float, op_type: str, step_index: int,
    plausibility: float, trail: list, primary: dict,
) -> dict:
    confidence = min(c_base + (0.10 if plausibility >= 0.8 else 0), 0.99)
    return {
        "grid_label": label,
        "confidence": confidence,
        "needs_confirmation": confidence < 0.80,
        "diagnosis_detail": {
            "divergence_operation_type": op_type,
            "divergence_step_index": step_index,
            "plausibility_score": plausibility,
            "steps": primary.get("steps", []),
        },
        "diagnostic_trail": trail
        + [{"stage": "C", "result": label, "op_type": op_type}],
    }
