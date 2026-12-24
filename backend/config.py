from pathlib import Path
from typing import Literal
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parent.parent

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT / ".env", extra="ignore")

    google_client_id: str = ""
    google_client_secret: str = ""
    api_base: str = "http://localhost:8000"
    frontend_url: str = "http://localhost:5173"
    app_name: str = "Policy Assistant"
    review_days: int = 365  # policies not updated for this long are flagged
    llm_provider: Literal["gemini", "openai", "groq"] = "gemini"
    llm_model: str = ""          # set in .env
    llm_fallback_model: str = ""  # tried if the main model is overloaded
    llm_api_key: str = ""

    embed_model: str = "BAAI/bge-small-en-v1.5"
    rerank_model: str = "BAAI/bge-reranker-base"

    chunk_tokens: int = 600
    chunk_overlap: int = 100
    window_tokens: int = 380     # BGE models truncate at 512 tokens
    window_overlap: int = 60

    candidates: int = 15
    top_k: int = 5
    rrf_k: int = 60
    rerank_threshold: float = 0.30   # sigmoid score, calibrate on your evals
    dense_threshold: float = 0.55    # cosine, used when reranker is off
    max_upload_mb: int = 50

    secret_key: str = ""
    token_hours: int = 8
    users_file: Path = ROOT / "data" / "users.json"
    raw_dir: Path = ROOT / "data" / "raw"
    chroma_dir: Path = ROOT / "data" / "chroma"

settings = Settings()
