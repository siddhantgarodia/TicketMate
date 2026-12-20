"""
SQLite database via SQLAlchemy ORM. Five tables:
- users:        authenticated accounts with role + assigned_category
- tickets:      the ticket queue and current state
- feedback_log: audit log of every approve/edit/reject (few-shot source)
- personas:     per-category prompt templates, editable by Senior+ users
- audit_log:    who did what when (login, override, persona edit, user create)
- account_actions: refunds and credits the pipeline proposed, and the person's decision on each
"""
from sqlalchemy import (
    Column, String, Float, DateTime, Text, Integer, Boolean,
    create_engine, ForeignKey
)
from sqlalchemy.orm import declarative_base, relationship, sessionmaker
from datetime import datetime
from config import SQLITE_PATH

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


engine = create_engine(f"sqlite:///{SQLITE_PATH}", connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


def init_db():
    Base.metadata.create_all(engine)


def get_session():
    return SessionLocal()
