"""
SQLAlchemy ORM over Postgres (DATABASE_URL, shared by every serverless instance) or a SQLite file. Tables:
- users:        authenticated accounts with role + assigned_category
- tickets:      the ticket queue and current state
- feedback_log: audit log of every approve/edit/reject (few-shot source)
- personas:     per-category prompt templates, editable by Senior+ users
- audit_log:    who did what when (login, override, persona edit, user create)
- account_actions: refunds and credits the pipeline proposed, and the person's decision on each
"""
from contextlib import contextmanager
from sqlalchemy import (
    Column, String, Float, DateTime, Text, Integer, Boolean,
    create_engine, ForeignKey, inspect, text
)
from sqlalchemy.orm import declarative_base, relationship, sessionmaker
from datetime import datetime
from config import SQLITE_PATH, DATABASE_URL

Base = declarative_base()


class UserModel(Base):
    __tablename__ = "users"
    id = Column(String, primary_key=True)
    email = Column(String, unique=True, nullable=False, index=True)
    full_name = Column(String, nullable=False)
    password_hash = Column(String, nullable=False)
    role = Column(String, nullable=False)  # "specialist" | "senior" | "admin"
    assigned_category = Column(String, nullable=True)  # "billing" | "technical" | "refund" | None
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    last_login_at = Column(DateTime, nullable=True)


class TicketModel(Base):
    __tablename__ = "tickets"
    id = Column(String, primary_key=True)
    customer_name = Column(String, nullable=False)
    customer_email = Column(String, nullable=False)
    subject = Column(String, nullable=False)
    message = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    priority = Column(String, default="medium")
    status = Column(String, default="new")
    processing_started_at = Column(DateTime, nullable=True)  # when the pipeline last claimed it (spots a stuck run)
    # Pipeline output
    classification_json = Column(Text, nullable=True)
    draft_json = Column(Text, nullable=True)
    citations_json = Column(Text, nullable=True)
    # Resolution tracking (for TAT/SLA)
    resolved_at = Column(DateTime, nullable=True)
    resolved_by_user_id = Column(String, ForeignKey("users.id"), nullable=True)
    resolution_action = Column(String, nullable=True)  # "approved" | "edited" | "rejected"
    final_response = Column(Text, nullable=True)

    actions = relationship("AccountActionModel", lazy="selectin", order_by="AccountActionModel.id")


class FeedbackLogModel(Base):
    """Records every human action on a ticket draft. Source for few-shot retrieval."""
    __tablename__ = "feedback_log"
    id = Column(Integer, primary_key=True, autoincrement=True)
    ticket_id = Column(String, ForeignKey("tickets.id"), nullable=False)
    user_id = Column(String, ForeignKey("users.id"), nullable=False)
    category = Column(String, nullable=False)
    action = Column(String, nullable=False)  # "approved" | "edited" | "rejected"
    original_draft = Column(Text, nullable=False)
    final_response = Column(Text, nullable=True)
    edit_distance = Column(Float, nullable=True)  # 0.0-1.0 normalized
    ticket_message = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class PersonaModel(Base):
    """Per-category prompt template. Editable by Senior+ users without redeploy."""
    __tablename__ = "personas"
    id = Column(Integer, primary_key=True, autoincrement=True)
    category = Column(String, unique=True, nullable=False)  # "billing" | "technical" | "refund"
    prompt_template = Column(Text, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow)
    updated_by_user_id = Column(String, ForeignKey("users.id"), nullable=True)
    version = Column(Integer, default=1)


class AuditLogModel(Base):
    """Generic audit trail."""
    __tablename__ = "audit_log"
    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(String, ForeignKey("users.id"), nullable=True)
    action = Column(String, nullable=False)  # "login" | "override" | "persona_edit" | "user_create"
    target_type = Column(String, nullable=True)  # "ticket" | "persona" | "user"
    target_id = Column(String, nullable=True)
    metadata_json = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class AccountActionModel(Base):
    """A refund or credit proposed by the rules in agents/tools.py. Nothing is paid until a person approves it."""
    __tablename__ = "account_actions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    ticket_id = Column(String, ForeignKey("tickets.id"), nullable=False, index=True)
    decision = Column(String, nullable=False)  # "full_refund" | "partial_refund" | "service_credit"
    amount = Column(Float, nullable=False)
    currency = Column(String, default="USD")
    charge_id = Column(String, nullable=True)
    summary = Column(Text, nullable=False)
    policy_refs_json = Column(Text, nullable=True)
    needs_manager = Column(Boolean, default=False)
    status = Column(String, default="pending")  # "pending" | "approved" | "declined"
    proposed_at = Column(DateTime, default=datetime.utcnow)
    decided_by_user_id = Column(String, ForeignKey("users.id"), nullable=True)
    decided_at = Column(DateTime, nullable=True)
    decline_reason = Column(Text, nullable=True)


class ExperimentModel(Base):
    """An A/B test of a persona prompt: variant A is the live persona, variant B the prompt under test.
    The sample size is fixed when the test starts (see experiments.py)."""
    __tablename__ = "experiments"

    id = Column(Integer, primary_key=True, autoincrement=True)
    category = Column(String, nullable=False, index=True)
    name = Column(String, nullable=False)
    hypothesis = Column(Text, nullable=True)
    variant_b_prompt = Column(Text, nullable=False)
    min_detectable_lift = Column(Float, nullable=False)   # absolute lift in the sent-unchanged rate, e.g. 0.10
    baseline_rate = Column(Float, nullable=False)          # sent-unchanged rate assumed for A when planning
    planned_n_per_variant = Column(Integer, nullable=False)
    status = Column(String, default="running")             # "running" | "stopped"
    outcome = Column(String, nullable=True)                # "promoted_b" | "kept_a" when stopped
    started_at = Column(DateTime, default=datetime.utcnow)
    stopped_at = Column(DateTime, nullable=True)
    created_by_user_id = Column(String, ForeignKey("users.id"), nullable=True)


class ExperimentAssignmentModel(Base):
    """Which variant a ticket's draft was written with. One row per ticket; a re-run keeps the same variant."""
    __tablename__ = "experiment_assignments"

    ticket_id = Column(String, ForeignKey("tickets.id"), primary_key=True)
    experiment_id = Column(Integer, ForeignKey("experiments.id"), nullable=False, index=True)
    variant = Column(String, nullable=False)  # "A" | "B"
    assigned_at = Column(DateTime, default=datetime.utcnow)


def _make_engine():
    if DATABASE_URL:
        url = DATABASE_URL
        for prefix in ("postgres://", "postgresql://"):
            if url.startswith(prefix):
                url = "postgresql+psycopg://" + url[len(prefix):]
                break
        # Serverless: a few connections per instance, checked before use (an idle Neon compute suspends and drops
        # them), and no server-side prepared statements, which a transaction-mode pooler (PgBouncer) cannot keep.
        return create_engine(url, pool_size=2, max_overflow=4, pool_pre_ping=True, pool_recycle=300,
                             connect_args={"prepare_threshold": None})
    return create_engine(f"sqlite:///{SQLITE_PATH}", connect_args={"check_same_thread": False})


engine = _make_engine()
IS_POSTGRES = engine.dialect.name == "postgresql"
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


@contextmanager
def exclusive(key: int = 7310001):
    """Run startup work (create tables, seed, reset) one instance at a time when instances share a Postgres
    database. A transaction-level advisory lock, so it also holds behind a transaction-mode pooler. SQLite is one
    file per process here, so there is nothing to coordinate."""
    if not IS_POSTGRES:
        yield
        return
    with engine.begin() as conn:
        conn.execute(text("SELECT pg_advisory_xact_lock(:k)"), {"k": key})
        yield


def _add_missing_columns():
    """create_all makes missing tables but never alters existing ones: add any column a model gained since the
    database was made (all new columns are nullable), so an older database keeps working."""
    insp = inspect(engine)
    for table in Base.metadata.sorted_tables:
        if not insp.has_table(table.name):
            continue
        have = {c["name"] for c in insp.get_columns(table.name)}
        for col in table.columns:
            if col.name not in have:
                with engine.begin() as conn:
                    conn.execute(text(f"ALTER TABLE {table.name} ADD COLUMN {col.name} {col.type.compile(engine.dialect)}"))


def init_db():
    Base.metadata.create_all(engine)
    _add_missing_columns()


def get_session():
    return SessionLocal()
