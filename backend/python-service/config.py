from pydantic_settings import BaseSettings
from functools import lru_cache


class Settings(BaseSettings):
    # MongoDB
    mongodb_uri: str = "mongodb://localhost:27017"
    mongodb_db: str = "zhaokao_exam"

    # DeepSeek API
    deepseek_api_key: str = ""
    deepseek_base_url: str = "https://api.deepseek.com/v1"
    deepseek_model: str = "deepseek-chat"

    # Service
    host: str = "0.0.0.0"
    port: int = 8000
    log_level: str = "INFO"

    # LLM retry
    llm_max_retries: int = 3
    llm_retry_delay: float = 2.0

    # Concurrency
    max_parallel_questions: int = 5

    model_config = {"env_file": ".env", "env_file_encoding": "utf-8"}


@lru_cache()
def get_settings() -> Settings:
    return Settings()
