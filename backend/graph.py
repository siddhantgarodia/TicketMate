"""
LangGraph multi-agent pipeline:
  START → supervisor → fetch_few_shot → account_tools → [router] → {billing|technical|refund|fallback} → END
"""
from typing import Optional, TypedDict
import logging
from langgraph.graph import StateGraph, END
from schemas.ticket import Ticket, TicketClassification
from schemas.response import DraftWithCitations
from agents.supervisor import classify_ticket
from agents.specialist import draft_specialist_response
from agents.fallback import fallback_draft
from agents.tools import RefundCheck, account_facts, check_refund, lookup_account
from schemas.response import ProposedAction
from few_shot import get_few_shot_examples
from config import CLASSIFICATION_MIN_CONFIDENCE

logger = logging.getLogger(__name__)


class TriageState(TypedDict):
    ticket: Ticket
    classification: Optional[TicketClassification]
    few_shot_examples: list[dict]
    draft_with_citations: Optional[DraftWithCitations]
    account_facts: str
    refund_check: Optional[RefundCheck]
    log: list[str]
    error: Optional[str]


def supervisor_node(state: TriageState) -> TriageState:
    state["log"].append("Supervisor: classifying...")
    try:
        state["classification"] = classify_ticket(
            subject=state["ticket"].subject,
            message=state["ticket"].message,
        )
        cls = state["classification"]
        state["log"].append(f"Classified as {cls.category} (conf: {cls.confidence:.2f})")
    except Exception as e:
        state["error"] = f"Supervisor failed: {e}"
        state["log"].append(state["error"])
    return state


def fetch_few_shot_node(state: TriageState) -> TriageState:
    cls = state.get("classification")
    if not cls or cls.category == "other":
        state["few_shot_examples"] = []
        return state
    state["few_shot_examples"] = get_few_shot_examples(
        ticket_message=state["ticket"].message,
        category=cls.category,
    )
    state["log"].append(f"Loaded {len(state['few_shot_examples'])} few-shot examples")
    return state


def account_tools_node(state: TriageState) -> TriageState:
    """Look up the customer's account and, for billing and refund tickets, run the refund rules."""
    cls = state.get("classification")
    if not cls or cls.confidence < CLASSIFICATION_MIN_CONFIDENCE or cls.category == "other":
        return state
    acc = lookup_account(state["ticket"].customer_email)
    check = None
    if acc and cls.category in ("billing", "refund"):
        check = check_refund(acc, mode="refund_request" if cls.category == "refund" else "billing_question")
        state["log"].append(f"Refund rules: {check.decision}" + (f" {check.amount}" if check.amount else ""))
    state["refund_check"] = check
    state["account_facts"] = account_facts(acc, check)
    state["log"].append("Account found" if acc else "No account for this email")
    return state


def _extra_queries(check) -> tuple[tuple[str, str], ...]:
    """When a refund is proposed the reply must say when the money arrives, so fetch the timelines article
    from the refund knowledge base even for billing tickets and even if the customer never asked."""
    if check and check.moves_money:
        return (("refund timelines by payment method business days card bank statement", "refund"),)
    return ()


def specialist_node_factory(category: str):
    def node(state: TriageState) -> TriageState:
        state["log"].append(f"Specialist ({category}): drafting...")
        try:
            state["draft_with_citations"] = draft_specialist_response(
                category=category,
                ticket=state["ticket"],
                few_shot_examples=state["few_shot_examples"],
                account_facts=state.get("account_facts", ""),
                extra_queries=_extra_queries(state.get("refund_check")),
            )
            check = state.get("refund_check")
            if check and check.moves_money:
                state["draft_with_citations"].proposed_action = ProposedAction(
                    decision=check.decision, amount=check.amount, charge_id=check.charge_id,
                    summary=check.summary, policy_refs=check.policy_refs, needs_manager=check.needs_manager)
            state["log"].append("Draft ready")
        except Exception as e:
            state["error"] = f"Specialist failed: {e}"
            state["log"].append(state["error"])
            state["draft_with_citations"] = fallback_draft()
        return state
    return node


def fallback_node(state: TriageState) -> TriageState:
    state["log"].append("Routing to fallback (human review)")
    state["draft_with_citations"] = fallback_draft()
    return state


def route_to_specialist(state: TriageState) -> str:
    cls = state.get("classification")
    if not cls or cls.confidence < CLASSIFICATION_MIN_CONFIDENCE:
        return "fallback"
    if cls.category in ("billing", "technical", "refund"):
        return cls.category
    return "fallback"


_graph = None


def _build_graph():
    g = StateGraph(TriageState)
    g.add_node("supervisor", supervisor_node)
    g.add_node("fetch_few_shot", fetch_few_shot_node)
    g.add_node("billing", specialist_node_factory("billing"))
    g.add_node("technical", specialist_node_factory("technical"))
    g.add_node("refund", specialist_node_factory("refund"))
    g.add_node("fallback", fallback_node)

    g.set_entry_point("supervisor")
    g.add_node("account_tools", account_tools_node)
    g.add_edge("supervisor", "fetch_few_shot")
    g.add_edge("fetch_few_shot", "account_tools")
    g.add_conditional_edges(
        "account_tools",
        route_to_specialist,
        {"billing": "billing", "technical": "technical", "refund": "refund", "fallback": "fallback"},
    )
    for terminal in ("billing", "technical", "refund", "fallback"):
        g.add_edge(terminal, END)
    return g.compile()


def run_triage_pipeline(ticket: Ticket) -> tuple[Optional[TicketClassification], DraftWithCitations]:
    global _graph
    if _graph is None:
        _graph = _build_graph()

    initial_state: TriageState = {
        "ticket": ticket,
        "classification": None,
        "few_shot_examples": [],
        "draft_with_citations": None,
        "account_facts": "",
        "refund_check": None,
        "log": [],
        "error": None,
    }
    final_state = _graph.invoke(initial_state)
    logger.debug(f"Pipeline for {ticket.id}: {' -> '.join(final_state['log'])}")

    classification = final_state.get("classification")
    if final_state["draft_with_citations"] is None:
        from schemas.response import DraftResponse
        return classification, DraftWithCitations(
            draft=DraftResponse(
                response_text="Pipeline failed — please handle manually.",
                cited_chunk_ids=[],
                confidence=0.0,
                suggested_action="escalate",
            ),
            citations=[],
        )
    return classification, final_state["draft_with_citations"]
