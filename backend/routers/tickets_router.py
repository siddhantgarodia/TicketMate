"""
Ticket queue with role-scoped visibility and background AI pipeline processing.
"""
import json
import uuid
import threading
import time
import logging
from datetime import datetime, timedelta
from difflib import SequenceMatcher
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query

from sqlalchemy import or_

from db import TicketModel, FeedbackLogModel, AuditLogModel, AccountActionModel, get_session
from auth import get_current_user, require_specialist_or_above, require_senior_or_above
from schemas.user import User
from schemas.ticket import Ticket, TicketClassification, TicketCreateRequest, TicketActionRequest, RefundDecisionRequest
from schemas.response import DraftResponse, KBCitation, DraftWithCitations, ProposedActionOut
from config import GROQ_INTER_CALL_DELAY_SEC, SYNC_TICKET_PROCESSING
from graph import run_triage_pipeline
from few_shot import store_feedback_embedding
from security import validate_ticket_input

router = APIRouter(prefix="/tickets", tags=["tickets"])
logger = logging.getLogger(__name__)


STUCK_AFTER = timedelta(minutes=3)  # a pipeline run takes seconds; one "processing" this long has died


def _row_to_ticket(t: TicketModel) -> Ticket:
    classification = None
    if t.classification_json:
        try:
            cls_data = json.loads(t.classification_json)
            classification = TicketClassification(**cls_data)
        except Exception:
            pass

    draft, unsupported_claims, rewritten = None, [], False
    if t.draft_json:
        try:
            stored = json.loads(t.draft_json)
            unsupported_claims, rewritten = stored.pop("unsupported_claims", []), stored.pop("rewritten", False)
            draft = DraftResponse(**stored)
        except Exception:
            pass

    proposed_action = None
    if t.actions:
        a = t.actions[-1]
        proposed_action = ProposedActionOut(
            decision=a.decision, amount=a.amount, currency=a.currency, charge_id=a.charge_id, summary=a.summary,
            policy_refs=json.loads(a.policy_refs_json or "[]"), needs_manager=a.needs_manager, status=a.status,
            decided_by_user_id=a.decided_by_user_id, decided_at=a.decided_at.isoformat() if a.decided_at else None,
            decline_reason=a.decline_reason,
        )

    return Ticket(
        id=t.id,
        customer_name=t.customer_name,
        customer_email=t.customer_email,
        subject=t.subject,
        message=t.message,
        created_at=t.created_at,
        priority=t.priority,
        status=t.status,
        classification=classification,
        draft=draft,
        unsupported_claims=unsupported_claims,
        draft_rewritten=rewritten,
        resolved_at=t.resolved_at,
        resolved_by_user_id=t.resolved_by_user_id,
        resolution_action=t.resolution_action,
        proposed_action=proposed_action,
    )


def _require_no_pending_refund(t: TicketModel):
    """The reply tells the customer what happens to their money, so the money decision comes first."""
    if any(a.status == "pending" for a in t.actions):
        raise HTTPException(status_code=409, detail="Approve or decline the proposed refund before sending the reply.")


def _escape_like(value: str) -> str:
    """Escape LIKE pattern wildcards in a value to prevent unintended matches."""
    return value.replace("\\", "\\\\").replace("%", r"\%").replace("_", r"\_")


def _normalized_edit_distance(a: str, b: str) -> float:
    if not a and not b:
        return 0.0
    if not a or not b:
        return 1.0
    ratio = SequenceMatcher(None, a, b).ratio()
    return round(1.0 - ratio, 4)


def _process_ticket_background(ticket_id: str, delay: bool = True):
    if delay:
        time.sleep(GROQ_INTER_CALL_DELAY_SEC)
    session = get_session()
    try:
        t = session.query(TicketModel).filter_by(id=ticket_id).first()
        if not t:
            return

        from schemas.ticket import Ticket as TicketSchema
        ticket_obj = TicketSchema(
            id=t.id,
            customer_name=t.customer_name,
            customer_email=t.customer_email,
            subject=t.subject,
            message=t.message,
            created_at=t.created_at,
            priority=t.priority,
            status=t.status,
        )

        try:
            classification, draft_with_citations = run_triage_pipeline(ticket_obj)
        except Exception as e:
            logger.error(f"Pipeline error for {ticket_id}: {e}", exc_info=True)
            t.status = "error"
            session.commit()
            return

        t.status = "draft_ready"
        if classification:
            t.classification_json = json.dumps(classification.model_dump())
            if classification.suggested_priority:
                t.priority = classification.suggested_priority

        if draft_with_citations:
            t.draft_json = json.dumps({**draft_with_citations.draft.model_dump(),
                                       "unsupported_claims": draft_with_citations.unsupported_claims,
                                       "rewritten": draft_with_citations.rewritten})
            t.citations_json = json.dumps([c.model_dump() for c in draft_with_citations.citations])

        for old in t.actions:  # a re-run replaces any proposal nobody has decided on yet
            if old.status == "pending":
                session.delete(old)
        pa = draft_with_citations.proposed_action if draft_with_citations else None
        if pa:
            session.add(AccountActionModel(
                ticket_id=t.id, decision=pa.decision, amount=pa.amount, currency=pa.currency,
                charge_id=pa.charge_id, summary=pa.summary, policy_refs_json=json.dumps(pa.policy_refs),
                needs_manager=pa.needs_manager,
            ))

        session.commit()
        logger.info(f"Pipeline completed for {ticket_id}")
    except Exception as e:
        logger.error(f"Background error for {ticket_id}: {e}", exc_info=True)
    finally:
        session.close()


@router.get("", response_model=list[Ticket])
def list_tickets(
    status: Optional[str] = Query(None),
    current_user: User = Depends(require_specialist_or_above),
):
    session = get_session()
    try:
        q = session.query(TicketModel)
        if current_user.role == "specialist" and current_user.assigned_category:
            cat = _escape_like(current_user.assigned_category)
            q = q.filter(
                TicketModel.classification_json.like(f'%"category": "{cat}"%', escape="\\") |
                TicketModel.classification_json.like(f'%"category":"{cat}"%', escape="\\") |
                TicketModel.status.in_(["new", "processing"])
            )
        if status:
            q = q.filter(TicketModel.status == status)
        tickets = q.order_by(TicketModel.created_at.desc()).all()
        return [_row_to_ticket(t) for t in tickets]
    finally:
        session.close()


@router.post("", response_model=Ticket, status_code=201)
def create_ticket(
    body: TicketCreateRequest,
    current_user: User = Depends(require_specialist_or_above),
):
    # Validate input
    validate_ticket_input(
        body.customer_name, 
        body.customer_email, 
        body.subject, 
        body.message
    )
    
    session = get_session()
    try:
        ticket_id = f"TCK-{uuid.uuid4().hex[:8].upper()}"
        row = TicketModel(
            id=ticket_id,
            customer_name=body.customer_name,
            customer_email=body.customer_email,
            subject=body.subject,
            message=body.message,
            priority=body.priority,
            status="processing",
            processing_started_at=datetime.utcnow(),
            created_at=datetime.utcnow(),
        )
        session.add(row)
        session.commit()

        logger.info(f"Ticket created: {ticket_id} by user {current_user.id}")

        if SYNC_TICKET_PROCESSING:
            _process_ticket_background(ticket_id, delay=False)
            session.expire_all()
            row = session.query(TicketModel).filter_by(id=ticket_id).first()
        else:
            threading.Thread(
                target=_process_ticket_background,
                args=(ticket_id,),
                daemon=True,
            ).start()

        return _row_to_ticket(row)
    finally:
        session.close()


@router.get("/{ticket_id}", response_model=Ticket)
def get_ticket(
    ticket_id: str,
    current_user: User = Depends(require_specialist_or_above),
):
    session = get_session()
    try:
        t = session.query(TicketModel).filter_by(id=ticket_id).first()
        if not t:
            raise HTTPException(status_code=404, detail="Ticket not found")
        stuck = t.status == "processing" and (t.processing_started_at is None
                                              or t.processing_started_at < datetime.utcnow() - STUCK_AFTER)
        if SYNC_TICKET_PROCESSING and (t.status == "new" or stuck):
            # Serverless (Vercel) has no background workers, so seeded tickets are processed the first time
            # someone opens them. Several instances share the database, so the ticket is claimed with one
            # conditional UPDATE: only the request that moves it to "processing" runs the pipeline, and the others
            # return it as "processing". A run that died part-way (the instance was stopped) is claimed again.
            q = session.query(TicketModel).filter(TicketModel.id == ticket_id)
            if t.status == "new":
                q = q.filter(TicketModel.status == "new")
            else:
                q = q.filter(TicketModel.status == "processing",
                             or_(TicketModel.processing_started_at.is_(None),
                                 TicketModel.processing_started_at < datetime.utcnow() - STUCK_AFTER))
            claimed = q.update({"status": "processing", "processing_started_at": datetime.utcnow()},
                               synchronize_session=False)
            session.commit()
            if claimed:
                _process_ticket_background(ticket_id, delay=False)
            session.expire_all()
            t = session.query(TicketModel).filter_by(id=ticket_id).first()
        return _row_to_ticket(t)
    finally:
        session.close()


@router.get("/{ticket_id}/citations", response_model=list[KBCitation])
def get_citations(
    ticket_id: str,
    current_user: User = Depends(require_specialist_or_above),
):
    session = get_session()
    try:
        t = session.query(TicketModel).filter_by(id=ticket_id).first()
        if not t:
            raise HTTPException(status_code=404, detail="Ticket not found")
        if not t.citations_json:
            return []
        return [KBCitation(**c) for c in json.loads(t.citations_json)]
    finally:
        session.close()


@router.post("/{ticket_id}/approve", response_model=Ticket)
def approve_ticket(
    ticket_id: str,
    current_user: User = Depends(require_specialist_or_above),
):
    session = get_session()
    try:
        t = session.query(TicketModel).filter_by(id=ticket_id).first()
        if not t:
            raise HTTPException(status_code=404, detail="Ticket not found")
        if t.status != "draft_ready":
            raise HTTPException(status_code=400, detail=f"Ticket is not in draft_ready state (current: {t.status})")
        _require_no_pending_refund(t)

        original_draft = ""
        if t.draft_json:
            try:
                original_draft = json.loads(t.draft_json).get("response_text", "")
            except Exception:
                pass

        t.status = "approved"
        t.resolved_at = datetime.utcnow()
        t.resolved_by_user_id = current_user.id
        t.resolution_action = "approved"
        t.final_response = original_draft

        category = "other"
        if t.classification_json:
            try:
                category = json.loads(t.classification_json).get("category", "other")
            except Exception:
                pass

        log = FeedbackLogModel(
            ticket_id=t.id,
            user_id=current_user.id,
            category=category,
            action="approved",
            original_draft=original_draft,
            final_response=original_draft,
            edit_distance=0.0,
            ticket_message=t.message,
        )
        session.add(log)
        session.add(AuditLogModel(
            user_id=current_user.id,
            action="override",
            target_type="ticket",
            target_id=ticket_id,
            metadata_json=json.dumps({"resolution": "approved"}),
        ))
        session.commit()

        threading.Thread(
            target=store_feedback_embedding,
            args=(log.id, t.message, original_draft, category),
            daemon=True,
        ).start()

        return _row_to_ticket(t)
    finally:
        session.close()


@router.post("/{ticket_id}/edit", response_model=Ticket)
def edit_ticket(
    ticket_id: str,
    body: TicketActionRequest,
    current_user: User = Depends(require_specialist_or_above),
):
    session = get_session()
    try:
        t = session.query(TicketModel).filter_by(id=ticket_id).first()
        if not t:
            raise HTTPException(status_code=404, detail="Ticket not found")
        if t.status != "draft_ready":
            raise HTTPException(status_code=400, detail=f"Ticket is not in draft_ready state (current: {t.status})")
        _require_no_pending_refund(t)
        if not body.final_response:
            raise HTTPException(status_code=400, detail="final_response is required for edit")

        original_draft = ""
        if t.draft_json:
            try:
                original_draft = json.loads(t.draft_json).get("response_text", "")
            except Exception:
                pass

        edit_dist = _normalized_edit_distance(original_draft, body.final_response)

        t.status = "edited_sent"
        t.resolved_at = datetime.utcnow()
        t.resolved_by_user_id = current_user.id
        t.resolution_action = "edited"
        t.final_response = body.final_response

        category = "other"
        if t.classification_json:
            try:
                category = json.loads(t.classification_json).get("category", "other")
            except Exception:
                pass

        log = FeedbackLogModel(
            ticket_id=t.id,
            user_id=current_user.id,
            category=category,
            action="edited",
            original_draft=original_draft,
            final_response=body.final_response,
            edit_distance=edit_dist,
            ticket_message=t.message,
        )
        session.add(log)
        session.add(AuditLogModel(
            user_id=current_user.id,
            action="override",
            target_type="ticket",
            target_id=ticket_id,
            metadata_json=json.dumps({"resolution": "edited", "edit_distance": edit_dist}),
        ))
        session.commit()

        threading.Thread(
            target=store_feedback_embedding,
            args=(log.id, t.message, body.final_response, category),
            daemon=True,
        ).start()

        return _row_to_ticket(t)
    finally:
        session.close()


@router.post("/{ticket_id}/reject", response_model=Ticket)
def reject_ticket(
    ticket_id: str,
    body: TicketActionRequest,
    current_user: User = Depends(require_specialist_or_above),
):
    session = get_session()
    try:
        t = session.query(TicketModel).filter_by(id=ticket_id).first()
        if not t:
            raise HTTPException(status_code=404, detail="Ticket not found")
        if t.status != "draft_ready":
            raise HTTPException(status_code=400, detail=f"Ticket is not in draft_ready state (current: {t.status})")

        original_draft = ""
        if t.draft_json:
            try:
                original_draft = json.loads(t.draft_json).get("response_text", "")
            except Exception:
                pass

        t.status = "rejected"
        for a in t.actions:
            if a.status == "pending":
                a.status, a.decided_by_user_id, a.decided_at = "declined", current_user.id, datetime.utcnow()
                a.decline_reason = "Draft rejected and escalated"
        t.resolved_at = datetime.utcnow()
        t.resolved_by_user_id = current_user.id
        t.resolution_action = "rejected"

        category = "other"
        if t.classification_json:
            try:
                category = json.loads(t.classification_json).get("category", "other")
            except Exception:
                pass

        log = FeedbackLogModel(
            ticket_id=t.id,
            user_id=current_user.id,
            category=category,
            action="rejected",
            original_draft=original_draft,
            final_response=None,
            edit_distance=None,
            ticket_message=t.message,
        )
        session.add(log)
        session.add(AuditLogModel(
            user_id=current_user.id,
            action="override",
            target_type="ticket",
            target_id=ticket_id,
            metadata_json=json.dumps({"resolution": "rejected", "reason": body.rejection_reason}),
        ))
        session.commit()
        return _row_to_ticket(t)
    finally:
        session.close()


def _decide_refund(ticket_id: str, approve: bool, reason: Optional[str], user: User) -> Ticket:
    session = get_session()
    try:
        t = session.query(TicketModel).filter_by(id=ticket_id).first()
        if not t:
            raise HTTPException(status_code=404, detail="Ticket not found")
        pending = [a for a in t.actions if a.status == "pending"]
        if not pending:
            raise HTTPException(status_code=400, detail="This ticket has no refund waiting for a decision")
        a = pending[-1]
        if a.needs_manager and user.role not in ("senior", "admin"):
            raise HTTPException(status_code=403, detail="Refunds over $200 need a senior agent or admin to approve")
        if not approve and not (reason or "").strip():
            raise HTTPException(status_code=422, detail="Give a reason for declining the refund")
        a.status = "approved" if approve else "declined"
        a.decided_by_user_id, a.decided_at = user.id, datetime.utcnow()
        a.decline_reason = None if approve else reason.strip()
        session.add(AuditLogModel(
            user_id=user.id, action="refund_approved" if approve else "refund_declined", target_type="ticket",
            target_id=ticket_id, metadata_json=json.dumps({"amount": a.amount, "charge_id": a.charge_id,
                                                           "decision": a.decision, "reason": a.decline_reason}),
        ))
        session.commit()
        return _row_to_ticket(t)
    finally:
        session.close()


@router.post("/{ticket_id}/refund/approve", response_model=Ticket)
def approve_refund(ticket_id: str, current_user: User = Depends(require_specialist_or_above)):
    """Approve the refund the rules proposed. In this demo that records the decision; no real payment is made."""
    return _decide_refund(ticket_id, True, None, current_user)


@router.post("/{ticket_id}/refund/decline", response_model=Ticket)
def decline_refund(ticket_id: str, body: RefundDecisionRequest, current_user: User = Depends(require_specialist_or_above)):
    return _decide_refund(ticket_id, False, body.reason, current_user)


@router.post("/{ticket_id}/requeue", response_model=Ticket)
def requeue_ticket(
    ticket_id: str,
    current_user: User = Depends(require_senior_or_above),
):
    """Re-run the AI pipeline on a ticket that errored."""
    session = get_session()
    try:
        t = session.query(TicketModel).filter_by(id=ticket_id).first()
        if not t:
            raise HTTPException(status_code=404, detail="Ticket not found")
        t.status, t.processing_started_at = "processing", datetime.utcnow()
        session.commit()
        if SYNC_TICKET_PROCESSING:
            _process_ticket_background(ticket_id, delay=False)
            session.expire_all()
            t = session.query(TicketModel).filter_by(id=ticket_id).first()
        else:
            threading.Thread(
                target=_process_ticket_background,
                args=(ticket_id,),
                daemon=True,
            ).start()
        return _row_to_ticket(t)
    finally:
        session.close()


@router.post("/requeue-errors", response_model=dict)
def requeue_all_errors(
    current_user: User = Depends(require_senior_or_above),
):
    """Reset all errored tickets and requeue for AI processing."""
    session = get_session()
    try:
        errored = session.query(TicketModel).filter(TicketModel.status == "error").all()
        for t in errored:
            t.status, t.processing_started_at = "processing", datetime.utcnow()
        session.commit()
        for t in errored:
            if SYNC_TICKET_PROCESSING:
                _process_ticket_background(t.id, delay=False)
            else:
                threading.Thread(
                    target=_process_ticket_background,
                    args=(t.id,),
                    daemon=True,
                ).start()
        return {"requeued": len(errored)}
    finally:
        session.close()
