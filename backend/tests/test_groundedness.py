"""
The groundedness check and the one-rewrite loop. The two drafts below are real outputs of the live demo
(2026-12-20, gpt-oss-120b) before this check existed: Fatima's invents a refund timeline, Priya's states the
right one without having been given it.
"""
import pytest

from agents import specialist
from agents.groundedness import find_unsupported
from agents.tools import account_facts, check_refund, lookup_account
from graph import _extra_queries
from rag.ingest_kbs import ingest_all_kbs
from schemas.response import DraftResponse
from schemas.ticket import Ticket

FATIMA_DRAFT = (
    "Hi Fatima,\n\nI\u2019m sorry you\u2019re dealing with an unexpected renewal charge. Because the renewal was "
    "processed just 1 day ago, it falls within our 14\u2011day full\u2011refund window, so you are eligible for a "
    "full refund of the $948 annual fee [account][refund_eligibility_c0].\n\nI\u2019ve submitted the refund request "
    "for manager approval (required for amounts over $200). Once approved, the refund will be issued to the "
    "original payment method, typically within 2\u20133 business days."
)
FATIMA_FIXED = FATIMA_DRAFT.replace(
    "typically within 2\u20133 business days.",
    "card refunds take 5-7 business days, up to 14 business days for international cards [refund_timelines_c1].")


@pytest.fixture(scope="module", autouse=True)
def kb():
    ingest_all_kbs()


def test_flags_only_the_invented_figure():
    facts = account_facts(lookup_account("fatima@arabtech.ae"), check_refund(lookup_account("fatima@arabtech.ae")))
    assert find_unsupported(FATIMA_DRAFT, [facts]) == ["2-3 business days"]


def test_dashes_ranges_units_and_money():
    src = ["Card refunds take 5\u20137 business days. Fee: $1,200.00 or 10% of the plan."]
    assert find_unsupported("within 7 business days, $1200, 10 %", src) == []        # range end, commas, spaces
    assert find_unsupported("5 to 7 days", src) == []                                 # "to", qualifier dropped
    assert find_unsupported("2 weeks, $1,250 and 15%", src) == ["2 weeks", "$1250", "15%"]
    assert find_unsupported("within one business day", src) == []                     # words are not checked


class ScriptedLLM:
    """Returns the given drafts in order and records the prompts."""
    def __init__(self, *texts):
        self.texts, self.prompts = list(texts), []

    def with_structured_output(self, schema):
        return self

    def invoke(self, prompt):
        self.prompts.append(prompt)
        return DraftResponse(response_text=self.texts.pop(0), cited_chunk_ids=["account"], confidence=0.9,
                             suggested_action="resolve")


def _draft(monkeypatch, llm):
    monkeypatch.setattr(specialist, "_get_llm", lambda: llm)
    monkeypatch.setattr(specialist, "_load_persona_prompt",
                        lambda category, ticket_id=None: "{kb_context}\n{few_shot_block}\n{customer_name}\n{subject}\n{message}")
    acc = lookup_account("fatima@arabtech.ae")
    check = check_refund(acc)
    ticket = Ticket(id="T-1", customer_name="Fatima Al-Rashid", customer_email="fatima@arabtech.ae",
                    subject="Annual renewal charged", created_at="2026-04-22T00:00:00",
                    message="My annual plan renewed yesterday and I forgot to cancel. Can I get my money back?")
    return specialist.draft_specialist_response("refund", ticket, [], account_facts(acc, check),
                                                extra_queries=_extra_queries(check))


def test_refund_drafts_get_the_timelines_and_one_rewrite(monkeypatch):
    llm = ScriptedLLM(FATIMA_DRAFT, FATIMA_FIXED)
    out = _draft(monkeypatch, llm)
    assert "refund_timelines_c1" in llm.prompts[0] and "FIGURES RULE" in llm.prompts[0]
    assert "2-3 business days" in llm.prompts[1]                       # the rewrite names the problem
    assert out.draft.response_text == FATIMA_FIXED and out.unsupported_claims == [] and out.rewritten
    assert {c.chunk_id: c.namespace for c in out.citations}["refund_timelines_c0"] == "refund"


def test_a_rewrite_that_does_not_help_is_dropped_and_the_claim_flagged(monkeypatch):
    out = _draft(monkeypatch, ScriptedLLM(FATIMA_DRAFT, FATIMA_DRAFT + " Expect it in 2 weeks."))
    assert out.draft.response_text == FATIMA_DRAFT
    assert out.unsupported_claims == ["2-3 business days"] and not out.rewritten
