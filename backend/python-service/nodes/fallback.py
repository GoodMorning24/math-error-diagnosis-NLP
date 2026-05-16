async def diagnose_fallback(state: dict) -> dict:
    """Diagnosis fallback: output "未确定" when all stages fail to match."""
    return {
        "grid_label": "未确定",
        "confidence": 0,
        "needs_confirmation": True,
        "diagnosis_detail": {
            "note": "倒退诊断未匹配到有效格子，建议人工判定",
        },
        "diagnostic_trail": state.get("diagnostic_trail", []),
    }
