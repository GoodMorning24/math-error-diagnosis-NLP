import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from config import get_settings
from services.mongodb import MongoDBService
from services.llm import LLMService
from graph.main_graph import build_main_graph

logger = logging.getLogger(__name__)

mongo_service: MongoDBService | None = None
llm_service: LLMService | None = None
main_graph = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    global mongo_service, llm_service, main_graph
    settings = get_settings()

    logging.basicConfig(
        level=getattr(logging, settings.log_level.upper(), logging.INFO),
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )

    mongo_service = MongoDBService(settings.mongodb_uri, settings.mongodb_db)
    await mongo_service.connect()
    logger.info("MongoDB connected")

    llm_service = LLMService(
        api_key=settings.deepseek_api_key,
        base_url=settings.deepseek_base_url,
        model=settings.deepseek_model,
        max_retries=settings.llm_max_retries,
        retry_delay=settings.llm_retry_delay,
    )
    await llm_service.start()
    logger.info("LLM service started")

    main_graph = build_main_graph(
        mongo_getter=lambda: mongo_service,
        llm_getter=lambda: llm_service,
    ).compile()
    logger.info("LangGraph main graph compiled")

    yield

    if llm_service:
        await llm_service.stop()
    if mongo_service:
        await mongo_service.disconnect()
    logger.info("Shutdown complete")


app = FastAPI(title="Error Analysis Engine", version="0.1.0", lifespan=lifespan)


class AnalyzeRequest(BaseModel):
    student_answer_id: str
    exam_id: str
    student_id: str
    run_id: str


@app.post("/api/analyze", status_code=200)
async def analyze(req: AnalyzeRequest):
    if main_graph is None:
        raise HTTPException(503, "Service not ready")

    config = {"configurable": {"thread_id": req.run_id}}
    initial_state = {
        "run_id": req.run_id,
        "exam_id": req.exam_id,
        "student_id": req.student_id,
        "student_answer_id": req.student_answer_id,
        "analysis_status": "idle",
        "question_results": [],
        "pending_confirmations": [],
        "confirmation_index": 0,
        "errors_log": [],
    }

    try:
        result = await main_graph.ainvoke(initial_state, config)
        return {
            "run_id": req.run_id,
            "status": result.get("analysis_status", "done"),
            "question_results": result.get("question_results", []),
        }
    except Exception as e:
        logger.error(f"Analysis failed: {e}")
        raise HTTPException(500, f"Analysis failed: {str(e)}")


@app.get("/api/runs/{run_id}")
async def get_run_status(run_id: str):
    return {"run_id": run_id, "status": "done", "progress": 1.0, "results_count": 0}


@app.get("/api/runs/{run_id}/pending")
async def get_pending(run_id: str):
    return {"pending": [], "position": 0}


@app.post("/api/runs/{run_id}/confirm/{question_number}")
async def confirm(run_id: str, question_number: int):
    return {"status": "confirmed"}


@app.get("/health")
async def health():
    return {"status": "ok"}
