import os
from pathlib import Path
from typing import Optional
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")
load_dotenv()

# LLM (Groq)
GROQ_API_KEY = os.getenv("GROQ_API_KEY", "").strip()
# Groq shut down llama-3.3-70b-versatile on 16 Aug 2026; openai/gpt-oss-120b is its recommended replacement.
# Override with the LLM_MODEL environment variable (e.g. in Vercel) without a code change.
DEFAULT_LLM_MODEL = "openai/gpt-oss-120b"
# Earlier READMEs listed LLM_MODEL=llama-3.3-70b-versatile as a setting, so a deployment may still carry it.
# A retired model would fail every request, so it is replaced by the default.
RETIRED_MODELS = {"llama-3.3-70b-versatile", "llama-3.1-8b-instant"}


def resolve_model(value: str | None) -> str:
    value = (value or "").strip()
    return DEFAULT_LLM_MODEL if not value or value in RETIRED_MODELS else value


LLM_MODEL = resolve_model(os.getenv("LLM_MODEL"))
LLM_TEMPERATURE = 0.2

# RAG (BM25 — no vector DB or embedding model needed)
KB_NAMESPACES = {
    "billing": str(BASE_DIR / "data" / "billing_kb"),
    "technical": str(BASE_DIR / "data" / "technical_kb"),
    "refund": str(BASE_DIR / "data" / "refund_kb"),
}
CHUNK_WORDS = 300       # approximate words per KB chunk
CHUNK_OVERLAP_WORDS = 30
RETRIEVAL_TOP_K = 5
FEW_SHOT_TOP_K = 3
CLASSIFICATION_MIN_CONFIDENCE = 0.6

# Persistence. DATABASE_URL (Postgres, e.g. Neon) is one database shared by every serverless instance. Without it the
# app uses SQLite: a file next to the code locally, /tmp on Vercel, where each instance then has its own copy and
# state splits between them (a ticket approved on one instance is still waiting on another).
_IS_VERCEL = bool(os.environ.get("VERCEL"))
_db_dir = "/tmp" if _IS_VERCEL else str(BASE_DIR)
SQLITE_PATH = os.environ.get("SQLITE_PATH", str(Path(_db_dir) / "support_triage.db"))
DATABASE_URL = (os.environ.get("DATABASE_URL") or os.environ.get("POSTGRES_URL") or "").strip()

# Demo data. SEED_HISTORY adds 30 days of resolved sample tickets (seed_history.py) so the analytics have something
# to show on a fresh database. With a shared database the demo would otherwise fill up with visitors' changes, so it
# is wiped and reseeded at sign-in once it is DEMO_RESET_HOURS old (0 = never; default 24 on Vercel with Postgres).
SEED_HISTORY = os.environ.get("SEED_HISTORY", "1") != "0"
DEMO_RESET_HOURS = float(os.environ.get("DEMO_RESET_HOURS", "24" if (_IS_VERCEL and DATABASE_URL) else "0"))

# Auth
JWT_SECRET = os.getenv("JWT_SECRET", "").strip()
JWT_ALGORITHM = "HS256"
JWT_EXPIRY_MINUTES = 60 * 8  # 8 hours

# CORS — on Vercel the frontend and backend share the same origin so "*" is safe;
# override with a comma-separated list via ALLOWED_ORIGINS for stricter control.
_raw_origins = os.getenv("ALLOWED_ORIGINS", "*")
ALLOWED_ORIGINS = [o.strip() for o in _raw_origins.split(",")]

# SLA targets in hours per category
SLA_TARGETS_HOURS = {
    "billing": 4,
    "technical": 8,
    "refund": 24,
    "other": 24,
}

# On Vercel, process tickets synchronously inside the request (no background threads).
# Locally, background threads are used so the POST returns instantly.
SYNC_TICKET_PROCESSING = _IS_VERCEL or bool(os.environ.get("SYNC_TICKET_PROCESSING"))

# Groq free-tier pacing: 2 LLM calls/ticket, ~30 RPM limit.
# Only applied during batch startup requeue, not per-request.
GROQ_INTER_CALL_DELAY_SEC = float(os.environ.get("GROQ_INTER_CALL_DELAY_SEC", "5"))

CONFIG_ERROR: Optional[str] = None

if not GROQ_API_KEY:
    CONFIG_ERROR = (
        "GROQ_API_KEY is not set. Add it in the Vercel dashboard under "
        "Settings → Environment Variables."
    )
elif not JWT_SECRET or len(JWT_SECRET) < 32:
    CONFIG_ERROR = (
        "JWT_SECRET is not set or is shorter than 32 characters. "
        "Generate one with: python -c \"import secrets; print(secrets.token_hex(32))\""
    )
