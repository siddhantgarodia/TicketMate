"""
Unified parametrized specialist agent. Loads persona prompt from the DB
so edits take effect immediately without restart.
"""
import logging
from langchain_groq import ChatGroq
from config import GROQ_API_KEY, LLM_MODEL, LLM_TEMPERATURE, RETRIEVAL_TOP_K
from schemas.ticket import Ticket
from schemas.response import DraftResponse, DraftWithCitations, KBCitation
from rag.retriever import retrieve_kb_context
from agents.groundedness import find_unsupported
from db import PersonaModel, get_session
from experiments import prompt_for

logger = logging.getLogger(__name__)

_FALLBACK_DRAFT = DraftResponse(
    response_text=(
        "Thank you for reaching out. This ticket has been flagged for manual review "
        "by a specialist who will respond within one business day."
    ),
    cited_chunk_ids=[],
    confidence=0.0,
    suggested_action="escalate",
    tone_notes="Auto-fallback — LLM call failed.",
)

# Appended to every persona, since personas can be edited in the app and this rule must always hold.
_FIGURES_RULE = """

FIGURES RULE (always applies): every amount, duration, timeline and percentage in your reply must appear in
the KB CONTEXT above (account facts included) or in the customer's message. If the context does not give a
figure the customer needs, say the team will confirm it. Never estimate one.
SIGN-OFF: end with "The Support Team". Never leave a placeholder such as [Your Name] or [Company]."""

_REWRITE = """

YOUR FIRST DRAFT:
---
{draft}
---
It states figures that appear nowhere in the KB CONTEXT or the customer's message: {claims}.
Rewrite the reply. Keep everything that is supported; for each of those figures, use the figure the KB CONTEXT
gives (with its [chunk_id]) or say the team will confirm it."""


def _get_llm():
    return ChatGroq(
        model=LLM_MODEL,
        temperature=LLM_TEMPERATURE,
        groq_api_key=GROQ_API_KEY,
    )


def _load_persona_prompt(category: str, ticket_id: str | None = None) -> str:
    """The live persona, or variant B when this ticket falls in B of a running A/B test (experiments.py)."""
    session = get_session()
    try:
        persona = session.query(PersonaModel).filter_by(category=category).first()
        if not persona:
            raise RuntimeError(f"No persona found for '{category}' — did seed run?")
        if ticket_id is None:
            return persona.prompt_template
        return prompt_for(session, category, ticket_id, persona.prompt_template)
    finally:
        session.close()


def _format_few_shot_block(examples: list[dict]) -> str:
    if not examples:
        return "No prior approved examples available yet."
    blocks = []
    for i, ex in enumerate(examples, 1):
        blocks.append(
            f"Example {i} (similarity {ex['similarity']:.2f}):\n"
            f"Customer ticket: {ex['ticket_message']}\n"
            f"Approved response: {ex['final_response']}\n"
        )
    return "\n---\n".join(blocks)


def _format_kb_context(chunks: list[dict]) -> str:
    if not chunks:
        return "No relevant knowledge base chunks found."
    return "\n\n".join(
        f"[{c['chunk_id']}] (from {c['source_file']}):\n{c['content']}"
        for c in chunks
    )


def draft_specialist_response(
    category: str,
    ticket: Ticket,
    few_shot_examples: list[dict],
    account_facts: str = "",
    extra_queries: tuple[tuple[str, str], ...] = (),
) -> DraftWithCitations:
    """extra_queries: (query, namespace) pairs whose top two chunks are added to the context, for facts the
    reply will need that the customer's own wording may not retrieve (refund timelines when a refund is proposed)."""
    if category not in ("billing", "technical", "refund"):
        raise ValueError(f"Invalid category for specialist: {category}")

    chunks = retrieve_kb_context(query=ticket.message, namespace=category, top_k=RETRIEVAL_TOP_K)
    if not chunks:
        chunks = retrieve_kb_context(query=ticket.subject, namespace=category, top_k=RETRIEVAL_TOP_K)
    chunks = [{**c, "namespace": category} for c in chunks]
    for query, namespace in extra_queries:
        seen = {c["chunk_id"] for c in chunks}
        chunks += [{**c, "namespace": namespace} for c in retrieve_kb_context(query=query, namespace=namespace, top_k=2)
                   if c["chunk_id"] not in seen]

    persona_template = _load_persona_prompt(category, ticket.id)
    kb_context = _format_kb_context(chunks)
    if account_facts:
        kb_context = f"{account_facts}\n\n{kb_context}"
    prompt = persona_template.format(
        kb_context=kb_context,
        few_shot_block=_format_few_shot_block(few_shot_examples),
        customer_name=ticket.customer_name,
        subject=ticket.subject,
        message=ticket.message,
    ) + _FIGURES_RULE

    llm = _get_llm().with_structured_output(DraftResponse)

    for attempt in range(2):
        try:
            draft = llm.invoke(prompt)
            break
        except Exception as e:
            if attempt == 0:
                logger.warning(f"Specialist ({category}) retry after error: {e}")
                continue
            logger.error(f"Specialist ({category}) failed after 2 attempts: {e}", exc_info=True)
            draft = _FALLBACK_DRAFT

    # Groundedness check: figures the draft states must appear in what the model was given. One rewrite if not.
    sources = [kb_context, ticket.subject, ticket.message]
    unsupported = [] if draft is _FALLBACK_DRAFT else find_unsupported(draft.response_text, sources)
    rewritten = False
    if unsupported:
        logger.info(f"Specialist ({category}): unsupported figures {unsupported}, asking for one rewrite")
        try:
            revised = llm.invoke(prompt + _REWRITE.format(draft=draft.response_text, claims="; ".join(unsupported)))
            still = find_unsupported(revised.response_text, sources)
            if len(still) < len(unsupported):
                draft, unsupported, rewritten = revised, still, True
        except Exception as e:
            logger.warning(f"Specialist ({category}) rewrite failed, keeping the first draft: {e}")

    citations = [
        KBCitation(
            chunk_id=c["chunk_id"],
            content=c["content"],
            source_file=c["source_file"],
            namespace=c["namespace"],
        )
        for c in chunks
    ]
    if account_facts:
        citations.insert(0, KBCitation(chunk_id="account", content=account_facts,
                                       source_file="billing system (mock)", namespace=category))
    return DraftWithCitations(draft=draft, citations=citations, unsupported_claims=unsupported, rewritten=rewritten)
