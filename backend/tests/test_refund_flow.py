"""
End to end through the API with the LLM calls replaced by fakes: a refund ticket gets a proposed refund,
the reply cannot be sent until a person decides on the money, and refunds over $200 need a senior agent.
"""
import pytest
from fastapi.testclient import TestClient

import graph
from agents import specialist
from schemas.response import DraftResponse
from schemas.ticket import TicketClassification

PROMPTS: list[str] = []


class FakeLLM:
    def with_structured_output(self, schema):
        return self

    def invoke(self, prompt):
        PROMPTS.append(prompt)
        return DraftResponse(response_text="Your refund has been submitted for approval [account].",
                             cited_chunk_ids=["account"], confidence=0.9, suggested_action="resolve")


@pytest.fixture(scope="module")
def client():
    mp = pytest.MonkeyPatch()
    mp.setattr(graph, "classify_ticket", lambda subject, message: TicketClassification(
        category="refund", confidence=0.95, reasoning="test", suggested_priority="high"))
    mp.setattr(specialist, "_get_llm", lambda: FakeLLM())
    from main import app
    with TestClient(app) as c:
        yield c
    mp.undo()


def _login(client, email, password):
    r = client.post("/auth/login", data={"username": email, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def _new_ticket(client, headers, email):
    r = client.post("/tickets", headers=headers, json={
        "customer_name": "Test Customer", "customer_email": email, "subject": "Refund please",
        "message": "My plan renewed yesterday and I forgot to cancel. Please refund me."})
    assert r.status_code == 201, r.text
    return r.json()


def test_refund_needs_a_decision_before_the_reply(client):
    specialist_h = _login(client, "refund@supporttriangle.com", "refund123")
    senior_h = _login(client, "senior@supporttriangle.com", "senior123")

    t = _new_ticket(client, specialist_h, "fatima@arabtech.ae")
    pa = t["proposed_action"]
    assert t["status"] == "draft_ready"
    assert (pa["decision"], pa["amount"], pa["charge_id"], pa["status"], pa["needs_manager"]) == \
        ("full_refund", 948.0, "ch_4002", "pending", True)
    assert "NOT issued yet" in PROMPTS[-1] and "$948.00" in PROMPTS[-1]

    tid = t["id"]
    assert client.post(f"/tickets/{tid}/approve", headers=senior_h).status_code == 409       # money first
    assert client.post(f"/tickets/{tid}/refund/approve", headers=specialist_h).status_code == 403  # over $200
    assert client.post(f"/tickets/{tid}/refund/decline", headers=senior_h, json={}).status_code == 422  # reason needed
    r = client.post(f"/tickets/{tid}/refund/approve", headers=senior_h)
    assert r.status_code == 200 and r.json()["proposed_action"]["status"] == "approved"
    assert client.post(f"/tickets/{tid}/approve", headers=senior_h).status_code == 200


def test_small_refund_can_be_declined_by_a_specialist(client):
    h = _login(client, "refund@supporttriangle.com", "refund123")
    t = _new_ticket(client, h, "i.martin@consultancy.fr")
    assert t["proposed_action"]["amount"] == 99.0 and not t["proposed_action"]["needs_manager"]
    r = client.post(f"/tickets/{t['id']}/refund/decline", headers=h, json={"reason": "Customer withdrew the request"})
    assert r.status_code == 200 and r.json()["proposed_action"]["status"] == "declined"


def test_unknown_customer_gets_no_refund_proposal(client):
    h = _login(client, "refund@supporttriangle.com", "refund123")
    t = _new_ticket(client, h, "someone.new@example.com")
    assert t["proposed_action"] is None
    assert "Ask the customer for the email" in PROMPTS[-1]


def test_seeded_ticket_is_processed_when_first_opened(client):
    """On serverless there is no background worker: opening a seeded 'new' ticket runs the pipeline."""
    h = _login(client, "senior@supporttriangle.com", "senior123")
    seeded = [t for t in client.get("/tickets", headers=h).json() if t["status"] == "new"]
    assert seeded, "seed should leave tickets in 'new'"
    opened = client.get(f"/tickets/{seeded[0]['id']}", headers=h).json()
    assert opened["status"] == "draft_ready" and opened["classification"]["category"] == "refund"


def test_an_invented_figure_reaches_the_reviewer(client, monkeypatch):
    class InventsATimeline(FakeLLM):
        def invoke(self, prompt):
            PROMPTS.append(prompt)
            return DraftResponse(response_text="Submitted for approval; it arrives within 2-3 business days [account].",
                                 cited_chunk_ids=["account"], confidence=0.9, suggested_action="resolve")

    monkeypatch.setattr(specialist, "_get_llm", lambda: InventsATimeline())
    h = _login(client, "refund@supporttriangle.com", "refund123")
    t = _new_ticket(client, h, "fatima@arabtech.ae")
    assert "refund_timelines_c1" in PROMPTS[-1]                       # the rewrite saw the real timelines
    assert (t["unsupported_claims"], t["draft_rewritten"]) == (["2-3 business days"], False)
    assert client.get(f"/tickets/{t['id']}", headers=h).json()["unsupported_claims"] == ["2-3 business days"]


def test_analytics_includes_the_sql_sections(client):
    h = _login(client, "senior@supporttriangle.com", "senior123")
    r = client.get("/analytics", params={"window": "all"}, headers=h)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["funnel"]["created"] >= 1 and body["refunds"]["proposed"] >= 1
    assert {"sla_by_category", "repeat_contact"} <= body.keys()
