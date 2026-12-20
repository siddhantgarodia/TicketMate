import os
import sys
import tempfile
from pathlib import Path

# Test settings must exist before config.py is imported anywhere.
_tmp = tempfile.mkdtemp(prefix="supporttriangle-test-")
os.environ.update({
    "SQLITE_PATH": str(Path(_tmp) / "test.db"),
    "GROQ_API_KEY": os.environ.get("GROQ_API_KEY") or "test-key-not-used",
    "JWT_SECRET": "test-only-secret-" + "x" * 48,
    "SYNC_TICKET_PROCESSING": "1",
    "GROQ_INTER_CALL_DELAY_SEC": "0",
    # The suite runs on the bare seed; test_seed.py seeds the sample history itself.
    "SEED_HISTORY": "0",
    "DEMO_RESET_HOURS": "0",
    # SQLite by default. TEST_DATABASE_URL runs the whole suite against Postgres instead (an empty, throwaway
    # database: the tests create and fill tables in it). A DATABASE_URL in the environment is never used.
    "DATABASE_URL": os.environ.get("TEST_DATABASE_URL", ""),
    "POSTGRES_URL": "",
})
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
