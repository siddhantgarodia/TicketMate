"""
The demo seed: the sample history is complete and consistent, seeding is repeatable, the daily reset wipes visitors'
changes, and an opened ticket runs the pipeline once even when several requests (or instances) open it at once.
Runs on SQLite, and on Postgres too when TEST_DATABASE_URL is set.
"""
import json
import re
import threading
import time
from contextlib import nullcontext
from datetime import datetime, timedelta

import pytest
from sqlalchemy.orm import sessionmaker

import analytics
import few_shot
import seed
from db import AccountActionModel, AuditLogModel, Base, FeedbackLogModel, TicketModel, get_session
from schemas.response import DraftResponse, DraftWithCitations
from schemas.ticket import TicketClassification
from seed_history import HISTORY_PREFIX, seed_history
from tests.test_analytics_sql import make_engine

NOW = datetime(2026, 12, 20, 12, 0)
SENIORS = {"user-senior-001", "user-admin-001"}


@pytest.fixture(params=["sqlite", "postgres"])
def db(request):
    engine = make_engine(request.param)
    Base.metadata.create_all(engine)
    factory, opened = sessionmaker(bind=engine), []

    def Session():
        opened.append(factory())
        return opened[-1]

    s = Session()
    seed.seed_users(s)  # reviewers are real users (Postgres enforces the foreign keys)
    s.close()
    yield Session
    for s in opened:  # also the ones a failed assertion left open, which would block the next test's DROP SCHEMA
        s.close()
    engine.dispose()


def test_history_is_complete_and_consistent(db):
    s = db()
    assert seed_history(s, now=NOW) >= 90
    tickets = s.query(TicketModel).all()
    assert all(t.id.startswith(HISTORY_PREFIX) for t in tickets)
    assert all(NOW - timedelta(days=30) <= t.created_at < t.resolved_at <= NOW for t in tickets)
    assert {json.loads(t.classification_json)["category"] for t in tickets} == {"billing", "technical", "refund", "other"}

    for t in tickets:
        text = json.loads(t.draft_json)["response_text"]
        for field in (t.subject, t.message, text, t.final_response or ""):
            assert "{" not in field and "}" not in field, (t.id, field)  # every placeholder filled
        # every citation marker in the draft is a cited chunk, and every cited chunk is in the draft
        cited = {c["chunk_id"] for c in json.loads(t.citations_json)}
        assert set(re.findall(r"\[([a-z_]+_c\d+)\]", text)) == cited == set(json.loads(t.draft_json)["cited_chunk_ids"])
        if t.resolution_action == "approved":
            assert t.final_response == text
        if t.resolution_action == "rejected":
            assert t.final_response is None and t.resolved_by_user_id in SENIORS

    logs = {f.ticket_id: f for f in s.query(FeedbackLogModel).all()}
    assert set(logs) == {t.id for t in tickets}
    assert all(logs[t.id].action == t.resolution_action for t in tickets)
    assert all((logs[t.id].edit_distance or 0) > 0 for t in tickets if t.resolution_action == "edited")

    actions = s.query(AccountActionModel).all()
    assert actions
    for a in actions:
        t = s.get(TicketModel, a.ticket_id)
        assert a.proposed_at < a.decided_at <= t.resolved_at  # the money was decided before the reply went out
        assert not t.subject.startswith("Re: ")  # a follow-up never pays out twice
        if a.needs_manager:
            assert a.amount > 200 and a.decided_by_user_id in SENIORS
    s.close()


def test_history_gives_every_analytic_something_to_show(db):
    s = db()
    seed_history(s, now=datetime.utcnow())
    f = analytics.compute_funnel(s, "month")
    assert f.sent_unchanged and f.sent_edited and f.rejected and f.fallback
    assert {r.category for r in analytics.compute_sla_by_category(s, "month")} == {"billing", "technical", "refund", "other"}
    assert any(r.breaches for r in analytics.compute_sla_by_category(s, "month"))
    assert any(c.again_within_7d for c in analytics.compute_repeat_contact(s, "month"))
    r = analytics.compute_refunds(s, "month")
    assert r.approved and r.declined and r.needed_manager and r.approved_amount > 0
    d = analytics.compute_distributions(s, "month")
    assert all(b.count for b in d.edit_distance) and sum(b.count for b in d.confidence[:2]) > 0
    assert len(analytics.compute_agent_leaderboard(s, "month")) >= 4
    now = datetime.utcnow()
    if now - now.replace(hour=0, minute=0) > timedelta(minutes=45):
        assert analytics.compute_funnel(s, "today").reviewed > 0  # even the shortest range has resolved tickets
    s.close()


def test_history_is_repeatable(db):
    s = db()
    first = seed_history(s, now=NOW)
    assert seed_history(s, now=NOW) == 0  # already there: nothing added
    rows = [(t.id, t.subject, t.created_at, t.resolution_action) for t in s.query(TicketModel).order_by(TicketModel.id)]
    s.close()
    other = make_engine("sqlite")
    Base.metadata.create_all(other)
    s2 = sessionmaker(bind=other)()
    try:
        assert seed_history(s2, now=NOW) == first
        assert rows == [(t.id, t.subject, t.created_at, t.resolution_action)
                        for t in s2.query(TicketModel).order_by(TicketModel.id)]
    finally:
        s2.close()


def test_few_shot_never_uses_history(db, monkeypatch):
    s = db()
    seed_history(s, now=NOW)
    monkeypatch.setattr(few_shot, "get_session", db)
    assert few_shot.get_few_shot_examples("Getting 429 errors from the API on the Pro plan", "technical") == []
    s.add(TicketModel(id="REAL-1", customer_name="x", customer_email="x@x.com", subject="s", message="API 429 errors"))
    s.flush()
    s.add(FeedbackLogModel(ticket_id="REAL-1", user_id="user-technical-001", category="technical", action="approved",
                           original_draft="d", final_response="Use backoff.", edit_distance=0.0,
                           ticket_message="Getting 429 errors from the API"))
    s.commit()
    assert [e["final_response"] for e in few_shot.get_few_shot_examples("429 errors from the API", "technical")] == ["Use backoff."]
    s.close()


def test_daily_reset_wipes_visitor_changes(db, monkeypatch):
    monkeypatch.setattr(seed, "get_session", db)
    monkeypatch.setattr(seed, "exclusive", nullcontext)
    monkeypatch.setattr(seed, "DEMO_RESET_HOURS", 24.0)
    monkeypatch.setattr(seed, "SEED_HISTORY", True)
    s = db()
    seed._seed(s)
    assert seed.reset_demo_if_stale() is False  # just seeded

    first = s.query(TicketModel).filter(~TicketModel.id.like(f"{HISTORY_PREFIX}%")).order_by(TicketModel.id).first()
    first.status, first_id = "approved", first.id
    s.add(TicketModel(id="VISITOR-1", customer_name="v", customer_email="v@x.com", subject="s", message="m"))
    s.query(AuditLogModel).filter_by(action=seed.SEED_MARK).update({"created_at": datetime.utcnow() - timedelta(hours=25)})
    s.commit()
    s.close()

    assert seed.reset_demo_if_stale() is True
    s = db()
    assert s.get(TicketModel, "VISITOR-1") is None
    assert s.get(TicketModel, first_id).status == "new"
    assert s.query(TicketModel).filter(TicketModel.id.like(f"{HISTORY_PREFIX}%")).count() >= 90
    assert s.query(AuditLogModel).filter_by(action=seed.SEED_MARK).count() == 1
    s.close()
    assert seed.reset_demo_if_stale() is False


# Opening a ticket on serverless runs the pipeline inside the request: it must run once per ticket.

CALLS: list[str] = []


def _fake_pipeline(ticket):
    CALLS.append(ticket.id)
    time.sleep(0.3)  # long enough for the other requests to arrive while this one runs
    return (TicketClassification(category="billing", confidence=0.9, reasoning="t", suggested_priority="medium"),
            DraftWithCitations(draft=DraftResponse(response_text="Hi", confidence=0.9, suggested_action="resolve"),
                               citations=[]))


@pytest.fixture()
def open_ticket(monkeypatch):
    from routers import tickets_router
    from schemas.user import User
    monkeypatch.setattr(tickets_router, "run_triage_pipeline", _fake_pipeline)
    CALLS.clear()
    user = User(id="user-senior-001", email="senior@ticketmate.demo", full_name="Sam Senior", role="senior",
                assigned_category=None, created_at=datetime.utcnow())
    made = []

    def make(tid, **fields):
        s = get_session()
        s.add(TicketModel(id=tid, customer_name="c", customer_email="c@x.com", subject="s", message="m", **fields))
        s.commit()
        s.close()
        made.append(tid)
        return lambda: tickets_router.get_ticket(tid, current_user=user)

    yield make
    s = get_session()
    s.query(TicketModel).filter(TicketModel.id.in_(made)).delete(synchronize_session=False)
    s.commit()
    s.close()


def test_ticket_opened_by_several_requests_is_processed_once(open_ticket):
    from main import app  # noqa: F401  (creates the tables on the app database)
    seed.seed_all()
    get = open_ticket("CLAIM-1", status="new")
    results = []
    threads = [threading.Thread(target=lambda: results.append(get().status)) for _ in range(5)]
    for th in threads:
        th.start()
    for th in threads:
        th.join()
    assert CALLS == ["CLAIM-1"]
    assert "draft_ready" in results and set(results) <= {"draft_ready", "processing"}
    assert get().status == "draft_ready" and CALLS == ["CLAIM-1"]


def test_stuck_processing_is_retried(open_ticket):
    seed.seed_all()
    fresh = open_ticket("CLAIM-2", status="processing", processing_started_at=datetime.utcnow())
    assert fresh().status == "processing" and CALLS == []  # someone else is on it right now
    stuck = open_ticket("CLAIM-3", status="processing", processing_started_at=datetime.utcnow() - timedelta(minutes=10))
    assert stuck().status == "draft_ready" and CALLS == ["CLAIM-3"]


def test_demo_users_follow_a_rename(db):
    """A database seeded under the old name gets the current demo emails, so the sign-in buttons keep working."""
    from db import UserModel
    s = db()
    s.get(UserModel, "user-senior-001").email = "senior@supporttriangle.com"
    s.commit()
    seed.seed_users(s)
    assert s.get(UserModel, "user-senior-001").email == "senior@ticketmate.demo"
    assert s.query(UserModel).count() == 5
    s.close()
