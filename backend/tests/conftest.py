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
})
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
