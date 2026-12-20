"""
Idempotent seed script. Safe to run multiple times, and from several serverless instances at once: on Postgres the
work runs under an advisory lock, so only one instance seeds.
Creates: 5 demo users (fixed demo passwords), 3 personas, 15 open tickets for the AI to triage when they're opened,
and (SEED_HISTORY) 30 days of resolved sample tickets for the analytics (seed_history.py).
"""
import json
import uuid
import logging
from datetime import datetime, timedelta
from pathlib import Path

from db import (
    init_db, get_session, exclusive, UserModel, PersonaModel, TicketModel, FeedbackLogModel, AuditLogModel,
    AccountActionModel, ExperimentModel, ExperimentAssignmentModel,
)
from auth import hash_password
from config import SEED_HISTORY, DEMO_RESET_HOURS
from seed_history import seed_history, HISTORY_PREFIX

logger = logging.getLogger(__name__)
BASE_DIR = Path(__file__).resolve().parent


# Seed user definitions with fixed demo passwords
_SEED_USER_DEFS = [
    {
        "id": "user-admin-001",
        "email": "admin@ticketmate.demo",
        "full_name": "Alex Admin",
        "role": "admin",
        "assigned_category": None,
        "password": "admin123",
    },
    {
        "id": "user-senior-001",
        "email": "senior@ticketmate.demo",
        "full_name": "Sam Senior",
        "role": "senior",
        "assigned_category": None,
        "password": "senior123",
    },
    {
        "id": "user-billing-001",
        "email": "billing@ticketmate.demo",
        "full_name": "Beth Billing",
        "role": "specialist",
        "assigned_category": "billing",
        "password": "billing123",
    },
    {
        "id": "user-technical-001",
        "email": "technical@ticketmate.demo",
        "full_name": "Tom Technical",
        "role": "specialist",
        "assigned_category": "technical",
        "password": "technical123",
    },
    {
        "id": "user-refund-001",
        "email": "refund@ticketmate.demo",
        "full_name": "Rita Refund",
        "role": "specialist",
        "assigned_category": "refund",
        "password": "refund123",
    },
]

PERSONA_FILES = {
    "billing": BASE_DIR / "prompts" / "personas" / "billing_default.txt",
    "technical": BASE_DIR / "prompts" / "personas" / "technical_default.txt",
    "refund": BASE_DIR / "prompts" / "personas" / "refund_default.txt",
}


def seed_users(session):
    created = 0
    for u in _SEED_USER_DEFS:
        existing = session.query(UserModel).filter_by(id=u["id"]).first()
        if existing:
            # Keep a database made before a rename in step (the demo domain was supporttriangle.com).
            existing.email, existing.full_name = u["email"], u["full_name"]
            continue
        session.add(UserModel(
            id=u["id"],
            email=u["email"],
            full_name=u["full_name"],
            password_hash=hash_password(u["password"]),
            role=u["role"],
            assigned_category=u["assigned_category"],
            is_active=True,
            created_at=datetime.utcnow(),
        ))
        created += 1
    session.commit()
    logger.info(f"Seed users: {created} created, {len(_SEED_USER_DEFS) - created} already existed")


def seed_personas(session):
    created = 0
    for category, path in PERSONA_FILES.items():
        existing = session.query(PersonaModel).filter_by(category=category).first()
        if existing:
            continue
        template = path.read_text(encoding="utf-8")
        session.add(PersonaModel(
            category=category,
            prompt_template=template,
            updated_at=datetime.utcnow(),
            updated_by_user_id=None,
            version=1,
        ))
        created += 1
    session.commit()
    logger.info(f"Seed personas: {created} created, {3 - created} already existed")


def seed_tickets(session):
    sample_path = BASE_DIR / "data" / "sample_tickets.json"
    if not sample_path.exists():
        logger.warning("sample_tickets.json not found — skipping tickets")
        return

    tickets_data = json.loads(sample_path.read_text(encoding="utf-8"))
    # The sample file is dated April 2026 (the mock billing system's date). Shift the tickets so the newest arrived
    # an hour before startup, keeping their order and spacing: otherwise turnaround times and the "this week"
    # analytics window are meaningless on a fresh demo. The refund rules use the billing system's own date.
    stamps = [datetime.fromisoformat(t["created_at"]) for t in tickets_data if "created_at" in t]
    shift = (datetime.utcnow() - timedelta(hours=1) - max(stamps)) if stamps else timedelta(0)
    created = 0
    for t in tickets_data:
        existing = session.query(TicketModel).filter_by(id=t["id"]).first()
        if existing:
            continue
        created_at = datetime.fromisoformat(t["created_at"]) + shift if "created_at" in t else datetime.utcnow()
        session.add(TicketModel(
            id=t["id"],
            customer_name=t["customer_name"],
            customer_email=t["customer_email"],
            subject=t["subject"],
            message=t["message"],
            created_at=created_at,
            priority=t.get("priority", "medium"),
            status="new",
        ))
        created += 1
    session.commit()
    logger.info(f"Seed tickets: {created} created, {len(tickets_data) - created} already existed")


SEED_MARK = "demo_seed"  # audit_log action recording when the demo data was (re)seeded


def _seed(session):
    seed_users(session)
    seed_personas(session)
    seed_tickets(session)
    if SEED_HISTORY and not session.query(TicketModel).filter(TicketModel.id.like(f"{HISTORY_PREFIX}%")).first():
        logger.info(f"Seed history: {seed_history(session)} resolved sample tickets")
    if not session.query(AuditLogModel).filter_by(action=SEED_MARK).first():
        session.add(AuditLogModel(action=SEED_MARK, target_type="demo"))
        session.commit()


def seed_all():
    with exclusive():
        init_db()
        session = get_session()
        try:
            _seed(session)
            logger.info("Seed completed successfully")
        finally:
            session.close()


def reset_demo_if_stale() -> bool:
    """With a shared database the demo keeps every visitor's changes and its "1h ago" tickets age, so once the data
    is DEMO_RESET_HOURS old it is wiped and reseeded. Called at sign-in, so nobody loses a session mid-review."""
    if DEMO_RESET_HOURS <= 0:
        return False
    cutoff = datetime.utcnow() - timedelta(hours=DEMO_RESET_HOURS)

    def stale(session):
        mark = session.query(AuditLogModel).filter_by(action=SEED_MARK).order_by(AuditLogModel.created_at.desc()).first()
        return mark is None or mark.created_at < cutoff

    session = get_session()
    try:
        if not stale(session):
            return False
    finally:
        session.close()
    with exclusive():
        session = get_session()
        try:
            if not stale(session):  # another instance reset it while this one waited for the lock
                return False
            for model in (ExperimentAssignmentModel, ExperimentModel, AccountActionModel, FeedbackLogModel,
                          AuditLogModel, TicketModel, PersonaModel, UserModel):
                session.query(model).delete(synchronize_session=False)
            session.commit()
            _seed(session)
            logger.info("Demo data reset")
            return True
        finally:
            session.close()


if __name__ == "__main__":
    seed_all()
