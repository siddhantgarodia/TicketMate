"""A/B tests of persona prompts: the statistics, the assignment, and the flow through the API."""
from datetime import datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

import experiments
import graph
from agents import specialist
from db import Base, ExperimentAssignmentModel, ExperimentModel, FeedbackLogModel
from schemas.response import DraftResponse
from schemas.ticket import TicketClassification


def test_sample_size_matches_the_textbook_formula():
    # 50% -> 60% at alpha 0.05 (two-sided) and 80% power: about 385-390 per group in standard calculators.
    assert experiments.sample_size_per_variant(0.5, 0.10) == 388
    assert experiments.sample_size_per_variant(0.5, 0.20) < experiments.sample_size_per_variant(0.5, 0.10)


def test_two_proportion_test():
    t = experiments.two_proportion_test(60, 100, 75, 100)  # 60% vs 75%
    assert t["diff"] == pytest.approx(0.15)
    assert t["z"] == pytest.approx(2.2646, abs=1e-3)
    assert t["p_value"] == pytest.approx(0.0235, abs=1e-3)
    assert t["ci_low"] < 0.15 < t["ci_high"]


def test_assignment_is_stable_and_close_to_half():
    ids = [f"TCK-{i:05d}" for i in range(4000)]
    share_b = sum(experiments.assign_variant(7, i) == "B" for i in ids) / len(ids)
    assert 0.47 < share_b < 0.53
    assert all(experiments.assign_variant(7, i) == experiments.assign_variant(7, i) for i in ids[:50])


def test_verdict_only_at_the_planned_sample_size():
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    s = sessionmaker(bind=engine)()
    e = ExperimentModel(category="billing", name="t", variant_b_prompt="x", min_detectable_lift=0.1,
                        baseline_rate=0.5, planned_n_per_variant=40)
    s.add(e)
    s.flush()

    def add(variant, n, unchanged):
        for i in range(n):
            tid = f"{variant}{i}"
            s.add(ExperimentAssignmentModel(ticket_id=tid, experiment_id=e.id, variant=variant))
            s.add(FeedbackLogModel(ticket_id=tid, user_id="u", category="billing", original_draft="d",
                                   ticket_message="m", action="approved" if i < unchanged else "edited",
                                   edit_distance=0.0 if i < unchanged else 0.3, created_at=datetime.utcnow()))
    add("A", 39, 16)
    add("B", 45, 36)
    s.commit()
    early = experiments.results(s, e)
    assert not early["ready"] and early["test"] is None and "39 of 40" in early["verdict"]

    # A's 40th reviewed draft (edited) brings both variants to the planned size
    s.add(ExperimentAssignmentModel(ticket_id="A39", experiment_id=e.id, variant="A"))
    s.add(FeedbackLogModel(ticket_id="A39", user_id="u", category="billing", original_draft="d", ticket_message="m",
                           action="edited", edit_distance=0.3, created_at=datetime.utcnow()))
    s.commit()
    done = experiments.results(s, e)
    assert done["ready"] and done["a"]["reviewed"] == 40 and done["b"]["sent_unchanged_rate"] == 0.8
    assert done["test"]["p_value"] < 0.05 and done["verdict"].startswith("Variant B")


class PromptRecorder:
    prompts: list[str] = []

    def with_structured_output(self, schema):
        return self

    def invoke(self, prompt):
        PromptRecorder.prompts.append(prompt)
        return DraftResponse(response_text="Thanks for writing in. The Support Team", cited_chunk_ids=[],
                             confidence=0.9, suggested_action="resolve")


@pytest.fixture(scope="module")
def client():
    mp = pytest.MonkeyPatch()
    mp.setattr(graph, "classify_ticket", lambda subject, message: TicketClassification(
        category="technical", confidence=0.95, reasoning="test", suggested_priority="medium"))
    mp.setattr(specialist, "_get_llm", lambda: PromptRecorder())
    from main import app
    with TestClient(app) as c:
        yield c
    mp.undo()


def _h(client):
    r = client.post("/auth/login", data={"username": "senior@supporttriangle.com", "password": "senior123"})
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_experiment_flow(client):
    h = _h(client)
    live = client.get("/personas/technical", headers=h).json()
    body = {"category": "technical", "name": "Shorter replies", "hypothesis": "Shorter drafts get sent unchanged more",
            "variant_b_prompt": "VARIANT-B. Answer in 80 words.\n" + live["prompt_template"], "min_detectable_lift": 0.1}

    bad = client.post("/experiments", headers=h, json={**body, "variant_b_prompt": "x" * 60 + " {kb_context} {oops} {message}"})
    assert bad.status_code == 422
    r = client.post("/experiments", headers=h, json=body)
    assert r.status_code == 201, r.text
    exp = r.json()
    assert (exp["planned_n_per_variant"], exp["status"], exp["ready"]) == (388, "running", False)
    assert client.post("/experiments", headers=h, json=body).status_code == 409

    seen = {}
    for i in range(12):
        t = client.post("/tickets", headers=h, json={"customer_name": "N", "customer_email": f"ab{i}@example.com",
                                                    "subject": "App crashes", "message": "The app crashes on login."}).json()
        seen[t["id"]] = "B" if PromptRecorder.prompts[-1].startswith("VARIANT-B") else "A"
        assert client.post(f"/tickets/{t['id']}/approve", headers=h).status_code == 200
    assert {experiments.assign_variant(exp["id"], tid) for tid in seen} == {"A", "B"}
    assert all(experiments.assign_variant(exp["id"], tid) == v for tid, v in seen.items())

    listed = client.get("/experiments", headers=h).json()[0]
    assert listed["a"]["reviewed"] + listed["b"]["reviewed"] == 12 and listed["a"]["sent_unchanged_rate"] == 1.0
    assert "No verdict before the planned sample size" in listed["verdict"]

    stopped = client.post(f"/experiments/{exp['id']}/stop", headers=h, json={"promote_b": True}).json()
    assert (stopped["status"], stopped["outcome"]) == ("stopped", "promoted_b")
    persona = client.get("/personas/technical", headers=h).json()
    assert persona["prompt_template"].startswith("VARIANT-B") and persona["version"] == live["version"] + 1
    assert client.post(f"/experiments/{exp['id']}/stop", headers=h, json={}).status_code == 409
