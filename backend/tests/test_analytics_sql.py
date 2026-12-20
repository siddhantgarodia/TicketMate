"""
The SQL in backend/sql/ against a small hand-built database whose answers can be checked by hand.
"""
import json
import re
from datetime import datetime, timedelta

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

import analytics
from config import SLA_TARGETS_HOURS
from db import AccountActionModel, Base, TicketModel

NOW = datetime.utcnow()


def _ticket(i, email, category, created_h_ago, resolved_after_h=None, action=None, ai=True, draft=True):
    created = NOW - timedelta(hours=created_h_ago)
    return TicketModel(
        id=f"T{i}", customer_name="x", customer_email=email, subject="s", message="m", created_at=created,
        status="draft_ready", classification_json=json.dumps({"category": category, "confidence": 0.9}),
        draft_json=json.dumps({"response_text": "r", "confidence": 0.9 if ai else 0.0}) if draft else None,
        resolved_at=created + timedelta(hours=resolved_after_h) if resolved_after_h is not None else None,
        resolution_action=action,
    )


@pytest.fixture()
def session():
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    s = sessionmaker(bind=engine)()
    s.add_all([
        _ticket(1, "a@x.com", "billing", 50, resolved_after_h=2, action="approved"),
        _ticket(2, "b@x.com", "billing", 40, resolved_after_h=6, action="edited"),     # breach (4h target)
        _ticket(3, "c@x.com", "billing", 30, resolved_after_h=3, action="rejected"),
        _ticket(4, "A@x.com", "refund", 20, resolved_after_h=10, action="approved"),   # a@x.com again, 30h later
        _ticket(5, "d@x.com", "refund", 10),                                           # AI draft, not reviewed
        _ticket(6, "e@x.com", "other", 5, ai=False),                                   # fallback draft
        _ticket(7, "f@x.com", "technical", 1, draft=False),                            # still processing
        _ticket(8, "g@x.com", "billing", 24 * 60, resolved_after_h=1, action="approved"),  # outside the week
    ])
    s.add_all([
        AccountActionModel(ticket_id="T4", decision="full_refund", amount=99.0, summary="s", status="approved",
                           proposed_at=NOW - timedelta(hours=20), decided_at=NOW - timedelta(hours=18)),
        AccountActionModel(ticket_id="T5", decision="full_refund", amount=948.0, summary="s", status="pending",
                           needs_manager=True, proposed_at=NOW - timedelta(hours=10)),
    ])
    s.commit()
    yield s
    s.close()


def test_funnel_and_automation_rate(session):
    f = analytics.compute_funnel(session, "week")
    assert (f.created, f.ai_drafted, f.fallback, f.no_draft_yet) == (7, 5, 1, 1)
    assert (f.reviewed, f.awaiting_review, f.sent_unchanged, f.sent_edited, f.rejected) == (4, 1, 2, 1, 1)
    assert f.automation_rate == round(100 * 2 / 7, 1)


def test_sla_by_category_with_median(session):
    rows = {r.category: r for r in analytics.compute_sla_by_category(session, "week")}
    billing = rows["billing"]
    assert (billing.resolved, billing.median_tat_hours, billing.breaches) == (3, 3.0, 1)
    assert billing.avg_tat_hours == pytest.approx(11 / 3, abs=0.01)
    assert (rows["refund"].resolved, rows["refund"].breaches) == (1, 0)


def test_repeat_contact_cohorts(session):
    cohorts = analytics.compute_repeat_contact(session, "all")
    assert sum(c.customers for c in cohorts) == 7                     # A@x.com is the same customer as a@x.com
    assert sum(c.again_within_7d for c in cohorts) == 1
    assert all(datetime.strptime(c.cohort_week, "%Y-%m-%d").weekday() == 0 for c in cohorts)  # Mondays


def test_refunds(session):
    r = analytics.compute_refunds(session, "week")
    assert (r.proposed, r.approved, r.pending, r.needed_manager, r.approved_amount) == (2, 1, 1, 1, 99.0)
    assert r.avg_hours_to_decide == pytest.approx(2.0, abs=0.01)


def test_sql_sla_targets_match_config():
    sql = (analytics.SQL_DIR / "sla_by_category.sql").read_text(encoding="utf-8")
    assert {c: float(h) for c, h in re.findall(r"\('(\w+)', (\d+)\)", sql)} == \
        {c: float(h) for c, h in SLA_TARGETS_HOURS.items()}


def test_distributions(session):
    from db import FeedbackLogModel
    def log(ticket, action, dist):
        return FeedbackLogModel(ticket_id=ticket, user_id="u", category="billing", action=action, original_draft="d",
                                ticket_message="m", edit_distance=dist, created_at=NOW)
    session.add_all([log("T1", "approved", 0.0), log("T2", "edited", 0.1), log("T2", "edited", 0.7), log("T3", "rejected", None)])
    session.commit()
    d = analytics.compute_distributions(session, "week")
    # Seven tickets in the week, every one classified at 0.9: all in the top bucket.
    assert [b.count for b in d.confidence] == [0, 0, 0, 0, 0, 7]
    assert d.confidence[-1].high == 1.0
    assert {c.category: c.tickets for c in d.confidence_by_category} == {"billing": 3, "refund": 2, "other": 1, "technical": 1}
    # Unchanged, light, moderate, heavy; the escalation has no edit distance and is left out.
    assert [b.count for b in d.edit_distance] == [1, 1, 0, 1]


def test_bucket_edges():
    assert analytics._bucket_counts([0.0, 0.59, 0.6, 0.99, 1.0], analytics.CONFIDENCE_EDGES) == [1, 1, 1, 0, 0, 2]
