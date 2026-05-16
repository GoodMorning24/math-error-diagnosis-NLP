async def flag_confirmations(state: dict) -> dict:
    """Filter questions with 0.50 <= confidence < 0.80 -> mark for human review.

    Confirmation is handled externally by NestJS via:
      GET  /api/runs/{run_id}/pending
      POST /api/runs/{run_id}/confirm/{question_number}
    """

    results = state.get("question_results", [])
    pending = []
    for r in results:
        if 0.50 <= r.get("confidence", 0) < 0.80:
            pending.append(r)

    return {
        "pending_confirmations": pending,
        "confirmation_index": 0,
        "analysis_status": "confirming" if pending else "saving",
    }
