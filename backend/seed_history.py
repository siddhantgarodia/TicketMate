"""
Thirty days of resolved sample tickets, so the analytics page has a history to show on a fresh database.

None of this comes from the model. The tickets and replies are written templates whose facts come from the knowledge
bases in data/, each draft cites the chunks BM25 retrieves for it, and reviewers' decisions, turnaround and refunds
follow the rates below with a fixed random seed, so every reseed gives the same history (shifted to the current
date). History tickets have ids starting HIST- and are left out of the few-shot examples (few_shot.py), so the live
pipeline never learns from them. The open demo tickets in sample_tickets.json are untouched: the AI still triages
those when someone opens them.
"""
import json
import random
import re
from datetime import datetime, timedelta

from db import TicketModel, FeedbackLogModel, AccountActionModel
from rag import retriever
from rag.ingest_kbs import ingest_all_kbs

HISTORY_PREFIX = "HIST-"
DAYS = 30

# Reviewers by queue (ids from seed.py). Seniors take escalations and refunds over $200.
QUEUE_REVIEWERS = {
    "billing": ["user-billing-001"] * 4 + ["user-senior-001"],
    "technical": ["user-technical-001"] * 4 + ["user-senior-001"],
    "refund": ["user-refund-001"] * 3 + ["user-senior-001"],
    "other": ["user-senior-001", "user-admin-001"],
}
SENIORS = ["user-senior-001", "user-admin-001"]

FIRST = ["Aarav", "Mei", "Lucas", "Amara", "Jonas", "Sofia", "Kenji", "Leila", "Mateo", "Hannah", "Tariq", "Elena",
         "Diego", "Nina", "Omar", "Grace", "Ravi", "Chloe", "Kwame", "Ines", "Yusuf", "Freya", "Arjun", "Zara",
         "Noah", "Priyanka", "Felix", "Aisha", "Hugo", "Sana", "Liam", "Tanvi", "Erik", "Maya", "Kofi", "Lena"]
LAST = ["Mehta", "Chen", "Silva", "Okafor", "Becker", "Rossi", "Tanaka", "Haddad", "Garcia", "Muller", "Rahman",
        "Petrova", "Lopez", "Novak", "Farouk", "Wright", "Iyer", "Martin", "Mensah", "Costa", "Demir", "Lindqvist"]
COMPANIES = ["fernwave", "orbitly", "pinegrove", "lumenrise", "tidecraft", "brickbyte", "solvantis", "kitepath",
             "meadowsoft", "ironleaf", "quillstack", "harborline"]

SIGN = "\n\nBest regards,\nThe Support Team"

# Each template: the customer's ticket, the AI draft ({c1}/{c2} become citation markers for the chunks the `kb`
# query retrieves), a reviewer's edit for when the draft is edited before sending, and an optional refund.
TEMPLATES = {
    "billing": [
        dict(subject="PO number needed on our invoice", priority="medium", kb="purchase order PO number invoice settings",
             message="Hi, our finance team can't pay this month's invoice without PO number {po} on it. Can you add it "
                     "and send a corrected copy?\n\nThanks,\n{first}",
             draft="Hi {first},\n\nThanks for sending the PO number. You can add it in the invoice settings before the "
                   "billing date and it will show on every invoice from then on [{c1}]. For this month's invoice, reply "
                   "here and we'll reissue it with {po} added." + SIGN,
             edit=("reply here and we'll reissue it with {po} added.",
                   "I've reissued it with {po} added and sent it to your billing contact.")),
        dict(subject="Why was I charged ${amt} mid-month?", priority="medium", kb="mid-cycle upgrade prorated remaining days", kb2="Pro $99/mo up to 25 users 100 GB",
             message="We moved from Starter to Pro last week and there's a charge of ${amt} that doesn't match either "
                     "plan. What is it for?",
             draft="Hi {first},\n\nThat charge is the prorated cost of your upgrade: when you move to a higher plan "
                   "mid-cycle, you pay only for the days left in the current billing cycle [{c1}]. From your next "
                   "billing date you'll be charged the regular Pro price of $99/month [{c2}]." + SIGN,
             edit=("That charge is the prorated", "Good question. The ${amt} charge is the prorated")),
        dict(subject="Payment failed after our card expired", priority="high", kb="payment fails retry 1 day 3 days 7 days",
             message="We got an email saying our payment failed. The company card expired last month; I've just added "
                     "a new one. Do I need to do anything else?",
             draft="Hi {first},\n\nThanks for updating the card. When a payment fails we retry it three times, 1, 3 "
                   "and 7 days after the due date [{c1}], so the next retry will charge your new card. There's nothing "
                   "else you need to do." + SIGN,
             edit=("There's nothing else you need to do.",
                   "I've checked and the new card is on file, so there's nothing else you need to do.")),
        dict(subject="Still billed for users we removed", priority="medium", kb="seat-based plans active user deactivated",
             message="We deactivated {n} users two weeks ago but the latest invoice still bills for them. Can you fix "
                     "this?",
             draft="Hi {first},\n\nSeat-based plans charge for each active user, and deactivated users are left off "
                   "from the next billing cycle [{c1}]. The invoice you're looking at was issued before you removed "
                   "them, so the {n} users won't appear on your next one." + SIGN,
             edit=("so the {n} users won't appear on your next one.",
                   "so the {n} users won't appear on your next one. I can see them marked inactive on your account.")),
        dict(subject="Can we pay by bank transfer?", priority="low", kb="ACH bank transfer US bank accounts processing",
             message="Our accounts team would rather pay by ACH than card. Is that possible on the Pro plan?",
             draft="Hi {first},\n\nYes. ACH bank transfer is available for US bank accounts and takes 3-5 business "
                   "days to process [{c1}]. Wire transfer is only offered on annual plans above $5,000 a year." + SIGN,
             edit=("Yes. ACH", "Yes, that works. ACH")),
        dict(subject="How much do we save with annual billing?", priority="low", kb="annual billing 20% discount Starter Pro",
             message="If we switch our Pro plan to annual billing, how much would we save?",
             draft="Hi {first},\n\nAnnual billing takes 20% off the Starter and Pro plans [{c1}]. For Pro that's $948 "
                   "a year instead of $1,188 on monthly billing." + SIGN,
             edit=("instead of $1,188 on monthly billing.",
                   "instead of $1,188 on monthly billing. You can switch from the billing settings at any time.")),
    ],
    "technical": [
        dict(subject="API returning 429 Too Many Requests", priority="high", kb="429 too many requests rate limit backoff Retry-After",
             message="Since this morning our sync job gets HTTP 429 after a few hundred calls. We're on Pro. What's "
                     "the limit?",
             draft="Hi {first},\n\nA 429 means the rate limit was hit. Pro allows 500 requests a minute, on a 60-second "
                   "sliding window [{c1}]. Add exponential backoff to the sync job and wait for the time in the "
                   "Retry-After header before retrying [{c1}]." + SIGN,
             edit=("before retrying [{c1}].",
                   "before retrying [{c1}]. Spreading the job's calls over a few minutes should stop the errors.")),
        dict(subject="Password reset email never arrives", priority="medium", kb="password reset email spam expire 24 hours",
             message="I've requested a password reset three times and no email has come through. I need to get into "
                     "my account today.",
             draft="Hi {first},\n\nReset emails sometimes land in spam or promotions, so please check every folder and "
                   "add our domain to your safe senders [{c1}]. Each link expires after 24 hours, so use the newest "
                   "one [{c1}]." + SIGN,
             edit=("so use the newest one [{c1}].",
                   "so use the newest one [{c1}]. If nothing arrives within the hour, reply and I'll send it from our side.")),
        dict(subject="Can't log in after resetting my password", priority="high", kb="cannot log in after password reset clear cache incognito",
             message="I reset my password but the login page still says invalid credentials. Tried twice.",
             draft="Hi {first},\n\nAn old session can get in the way of a new password. Please clear your browser "
                   "cache or try a private (incognito) window and sign in again [{c1}]." + SIGN,
             edit=("and sign in again [{c1}].", "and sign in with the new password [{c1}].")),
        dict(subject="Webhook signature check failing", priority="medium", kb="webhook signature X-Signature-256 HMAC-SHA256 raw body",
             message="Our endpoint rejects every webhook because the signature doesn't match. We're using the signing "
                     "secret from the dashboard.",
             draft="Hi {first},\n\nThe signature is an HMAC-SHA256 of the raw request body using your signing secret, "
                   "sent in the X-Signature-256 header [{c1}]. The usual cause is hashing the body after it has been "
                   "parsed as JSON: compute it on the raw bytes instead." + SIGN,
             edit=("compute it on the raw bytes instead.",
                   "compute it on the raw bytes instead, before any framework parses it.")),
        dict(subject="CSV export is missing rows", priority="medium", kb="CSV export truncates rows 50,000 pagination",
             message="Our export stops at exactly 50,000 rows but the report has over 80,000. Is there a limit?",
             draft="Hi {first},\n\nThis is a known issue: CSV exports are cut off at 50,000 rows [{c1}]. Until it's "
                   "fixed, export in batches with the API's pagination endpoint, GET /v2/export?page=1&limit=10000 [{c1}]." + SIGN,
             edit=("Until it's fixed,", "Sorry about that. Until it's fixed,")),
        dict(subject="Webhooks arriving late in the morning", priority="medium", kb="webhook events delayed peak hours 9am-11am UTC",
             message="Every morning our webhooks show up several minutes late. Afternoons are fine.",
             draft="Hi {first},\n\nThis is a known issue: during peak hours, 9-11am UTC, webhook delivery can lag by up "
                   "to 8 minutes [{c1}]. If you need events in real time, poll the API as a fallback during those "
                   "hours [{c1}]." + SIGN,
             edit=("This is a known issue:", "Thanks for the detail on timing. This is a known issue:")),
        dict(subject="Dashboard very slow on one report", priority="low", kb="dashboard loading slowly page-specific data volume pagination", kb2="reports date ranges over 12 months slow export endpoint",
             message="One of our reports takes over a minute to load. Everything else is fast.",
             draft="Hi {first},\n\nWhen only one page is slow it's usually the amount of data it loads [{c1}]. Narrowing "
                   "the date range helps; for ranges over 12 months, the export endpoint is faster than the report "
                   "[{c2}]." + SIGN,
             edit=("Narrowing the date range helps;", "Narrowing the date range or adding filters helps;")),
    ],
    "refund": [
        dict(subject="Refund please, signed up by mistake", priority="medium", kb="full refund within 14 days of purchase", kb2="credit debit card 5-7 business days statement",
             message="I bought the Starter plan {days} days ago meaning to start a trial. I haven't used it. Can I get "
                     "my money back?",
             refund=dict(decision="full_refund", amount=29.0, refs=["refund_policy.md", "refund_eligibility.md"],
                         summary="Starter purchase {days} days ago, inside the 14-day window: full refund of $29.00."),
             draft="Hi {first},\n\nNo problem. Purchases are fully refundable within 14 days [{c1}], so we've refunded "
                   "the $29.00. Card refunds take 5-7 business days to show on your statement [{c2}]." + SIGN,
             edit=("No problem.", "No problem at all, and thanks for letting us know.")),
        dict(subject="Charged twice this month", priority="high", kb="duplicate charge full refund always eligible", kb2="credit debit card 5-7 business days statement",
             message="My card shows two charges of $99 for the Pro plan this month. Please refund the duplicate.",
             refund=dict(decision="full_refund", amount=99.0, refs=["refund_eligibility.md"],
                         summary="Duplicate $99.00 Pro charge in the same period: refund the duplicate in full."),
             draft="Hi {first},\n\nSorry about that. Duplicate charges are always refundable [{c1}], so we've refunded "
                   "the second $99.00 charge. It should appear on your card within 5-7 business days [{c2}]." + SIGN,
             edit=("Sorry about that.", "Sorry about that, you were right to flag it.")),
        dict(subject="Partial refund after cancelling", priority="medium", kb="partial refund 14-30 days prorated monthly plan formula",
             message="I cancelled my Pro plan {days} days into the billing month. Can I get something back for the "
                     "rest of the month?",
             refund=dict(decision="partial_refund", amount=None, refs=["partial_refunds.md"],
                         summary="Cancelled {days} days into a 30-day Pro cycle: prorated refund of {left}/30 x $99 = ${amt}."),
             draft="Hi {first},\n\nYes. Between 14 and 30 days a refund is prorated for the unused time [{c1}]: {left} "
                   "days left of 30 at $99 comes to ${amt}, which we've refunded [{c1}]." + SIGN,
             edit=("which we've refunded [{c1}].", "which we've refunded today [{c1}].")),
        dict(subject="Annual renewal I forgot to cancel", priority="high", kb="annual plan renewal within 7 days full refund manager approval",
             message="Our annual Pro plan renewed {days} days ago for $948. We meant to cancel before renewal. Can we "
                     "get a refund?",
             refund=dict(decision="full_refund", amount=948.0, refs=["refund_eligibility.md"], manager=True,
                         summary="Annual renewal {days} days ago, within 7 days: full refund of $948.00 as goodwill; "
                                 "needs manager approval."),
             draft="Hi {first},\n\nThanks for reaching out quickly. A renewal cancelled within 7 days can be refunded "
                   "in full as a goodwill gesture, with a manager's approval [{c1}]. That's been approved, so the "
                   "$948.00 is on its way back to you." + SIGN,
             edit=("Thanks for reaching out quickly.", "Thanks for reaching out quickly, and sorry for the surprise.")),
        dict(subject="Refund for last quarter?", priority="low", kb="over 30 days ineligible refund exceptions",
             message="We stopped using the product about two months ago. Can we get a refund for the months we didn't "
                     "use?",
             draft="Hi {first},\n\nI'm sorry, but refunds aren't available more than 30 days after a charge, unless "
                   "there was a documented service failure [{c1}]. I've cancelled your plan so you won't be billed "
                   "again." + SIGN,
             edit=("I'm sorry, but", "Thanks for letting us know. I'm sorry, but")),
    ],
    "other": [
        dict(subject="Do you have a partner programme?", priority="low",
             message="We're an agency setting this up for several clients. Do you offer reseller or partner pricing?",
             reply="Hi {first},\n\nThanks for asking. I've passed your details to our partnerships team, who will email "
                   "you within two business days with the programme terms." + SIGN),
        dict(subject="Feature request: dark mode", priority="low",
             message="Any plans for a dark mode? Half our team works late.",
             reply="Hi {first},\n\nThanks for the suggestion. I've added your vote to the dark mode request our product "
                   "team is tracking, and we'll let you know if it's scheduled." + SIGN),
        dict(subject="Security questionnaire for procurement", priority="medium",
             message="Our procurement team needs a vendor security questionnaire completed before we can renew. Who "
                     "should I send it to?",
             reply="Hi {first},\n\nPlease reply with the questionnaire attached and I'll route it to our security team. "
                   "They usually return completed questionnaires within five business days." + SIGN),
        dict(subject="Change the account owner", priority="medium",
             message="Our admin has left the company. How do we make someone else the account owner?",
             reply="Hi {first},\n\nFor security, an ownership change needs a request from a current admin or a signed "
                   "letter from your company. Reply with either and the new owner's email, and we'll make the change." + SIGN),
    ],
}

# Some reviewers add a paragraph of their own to a draft they edit (a heavier edit than the template's tweak).
EXTRA = {
    "billing": "I've also added a note to your account, so whoever picks up your next billing question has the full "
               "context. If an invoice still looks wrong after your next billing date, reply to this email with the "
               "invoice number and it will come straight back to me.",
    "technical": "I've also logged what you described against your account, so if it happens again our engineers can "
                 "see the history straight away. If the problem comes back, reply with the time it happened (and your "
                 "time zone) and any error message you saw.",
    "refund": "I've added a note to your account explaining the refund, in case your finance team asks about the "
              "credit on your statement. If it hasn't appeared after the time above, reply to this email and I'll "
              "chase it with our payment processor.",
}

FOLLOW_UP = ("Following up on my earlier ticket: it's still happening. Is there anything else I can try?", "Re: {subject}")

CLASSIFIER_REASON = {
    "billing": "The customer asks about a charge, invoice or payment method: a billing question.",
    "technical": "The customer reports an error or something not working in the product: a technical issue.",
    "refund": "The customer explicitly asks for money back, which makes it a refund request.",
    "other": "The message isn't about billing, a technical problem or a refund.",
}

TARGET_HOURS = {"billing": 4, "technical": 8, "refund": 24, "other": 24}


def _when(rng: random.Random, now: datetime) -> datetime:
    """A creation time in the last 30 days, weighted to weekdays and working hours (UTC)."""
    while True:
        t = now - timedelta(days=rng.uniform(0.15, DAYS))
        weekday_w = 1.0 if t.weekday() < 5 else 0.35
        hour_w = 1.0 if 8 <= t.hour < 19 else (0.45 if 6 <= t.hour < 22 else 0.15)
        if rng.random() < weekday_w * hour_w:
            return t


def _turnaround(rng: random.Random, category: str) -> float:
    target = TARGET_HOURS[category]
    if rng.random() < 0.13:  # roughly one in eight goes over target
        return target * rng.uniform(1.05, 2.3)
    return max(0.2, target * (rng.random() ** 1.7) * 0.92)


def _cite(text: str, tpl: dict, namespace: str):
    """Fill [{c1}] with the top chunk BM25 retrieves for the template's `kb` query and [{c2}] with the top chunk for
    `kb2` (else the runner-up for `kb`), the way the pipeline retrieves; drop a marker with no chunk to back it."""
    first = retriever.retrieve_kb_context(query=tpl.get("kb", ""), namespace=namespace, top_k=2) if tpl.get("kb") else []
    second = retriever.retrieve_kb_context(query=tpl["kb2"], namespace=namespace, top_k=2) if tpl.get("kb2") else first[1:]
    picks = {"{c1}": first[0] if first else None,
             "{c2}": next((c for c in second if not first or c["chunk_id"] != first[0]["chunk_id"]), None)}
    used = []
    for key, chunk in picks.items():
        if chunk:
            text = text.replace(f"[{key}]", f"[{chunk['chunk_id']}]")
            if f"[{chunk['chunk_id']}]" in text and chunk not in used:
                used.append(chunk)
        else:
            text = re.sub(r"\s*\[" + re.escape(key) + r"\]", "", text)
    citations = [{"chunk_id": c["chunk_id"], "content": c["content"], "source_file": c["source_file"],
                  "namespace": namespace} for c in used]
    return text, citations


def seed_history(session, now: datetime | None = None, n: int = 96, seed: int = 2026) -> int:
    """Add the history in one commit, or nothing if it is already there. Returns the number of tickets added."""
    from routers.tickets_router import _normalized_edit_distance  # the same measure the review endpoints use

    if session.query(TicketModel).filter(TicketModel.id.like(f"{HISTORY_PREFIX}%")).first():
        return 0

    if not retriever._indexes:
        ingest_all_kbs()
    rng = random.Random(seed)
    now = now or datetime.utcnow()
    weights = {"billing": 34, "technical": 30, "refund": 20, "other": 12}
    people = [(f, l) for f in FIRST for l in LAST]
    rng.shuffle(people)
    made, dependents = 0, []  # feedback and refunds go in after all the tickets: a few batched INSERTs in all

    def add(idx, category, tpl, first, last, email, created, follow_up_of=None):
        nonlocal made
        tid = f"{HISTORY_PREFIX}{idx:04d}"
        days = rng.randint(2, 12) if category == "refund" and tpl.get("refund", {}).get("decision") != "partial_refund" else rng.randint(15, 22)
        left = 30 - days
        fill = dict(first=first, po=f"PO-{rng.randint(41000, 48999)}", amt=f"{rng.randint(31, 74)}.00",
                    n=rng.randint(2, 6), days=days if "Annual" not in tpl["subject"] else rng.randint(1, 6), left=left)
        if tpl.get("refund", {}).get("decision") == "partial_refund":
            fill["amt"] = f"{left / 30 * 99:.2f}"
        subject = tpl["subject"].format(**fill)
        message = tpl["message"].format(**fill)
        if follow_up_of:
            subject, message = FOLLOW_UP[1].format(subject=follow_up_of), FOLLOW_UP[0]

        conf = round(rng.uniform(0.81, 0.99) if rng.random() < 0.85 else rng.uniform(0.62, 0.8), 2)
        low_confidence = category != "other" and rng.random() < 0.08
        if low_confidence:
            conf = round(rng.uniform(0.38, 0.58), 2)
        if category == "other":
            conf = round(rng.uniform(0.55, 0.9), 2)
        ai = category != "other" and not low_confidence
        classification = dict(category=category, confidence=conf, reasoning=CLASSIFIER_REASON[category],
                              suggested_priority=tpl["priority"])

        if ai:
            text, citations = _cite(tpl["draft"].format(**{**fill, "c1": "{c1}", "c2": "{c2}"}), tpl, category)
            draft = dict(response_text=text, cited_chunk_ids=[c["chunk_id"] for c in citations],
                         confidence=round(min(0.97, conf - rng.uniform(0.0, 0.08)), 2),
                         suggested_action="resolve", tone_notes="Friendly and direct; states the next step.")
        else:
            from agents.fallback import fallback_draft
            fb = fallback_draft()
            draft, citations, text = fb.draft.model_dump(), [], fb.draft.response_text

        # What the reviewer did with it
        reviewer = rng.choice(QUEUE_REVIEWERS[category])
        if ai:
            action = rng.choices(["approved", "edited", "rejected"], weights=[60, 31, 9])[0]
        else:
            action = "edited"  # nobody had an AI draft to send, so a person wrote the reply
        if action == "rejected":
            reviewer = rng.choice(SENIORS)
        created_at = created
        resolved_at = created + timedelta(hours=_turnaround(rng, category))
        if resolved_at > now - timedelta(minutes=10):
            resolved_at = now - timedelta(minutes=rng.randint(10, 50))
        if resolved_at <= created_at:
            resolved_at = created_at + timedelta(minutes=12)

        if action == "approved":
            final, status = text, "approved"
        elif action == "edited":
            if ai:
                old, new = (s.format(**{**fill, "c1": draft["cited_chunk_ids"][0] if draft["cited_chunk_ids"] else ""})
                            for s in tpl["edit"])
                final = text.replace(old, new) if old in text else text
                if rng.random() < 0.3 or final == text:  # an edit always changes something
                    final = final.replace(SIGN, "\n\n" + EXTRA[category] + SIGN)
            else:
                final = (tpl.get("reply") or "Hi {first},\n\nThanks for getting in touch. I've looked into this and "
                         "replied with the details by email." + SIGN).format(**fill)
            status = "edited_sent"
        else:
            final, status = None, "rejected"

        t = TicketModel(
            id=tid, customer_name=f"{first} {last}", customer_email=email, subject=subject, message=message,
            created_at=created_at, priority=tpl["priority"], status=status,
            classification_json=json.dumps(classification),
            draft_json=json.dumps({**draft, "unsupported_claims": [], "rewritten": False}),
            citations_json=json.dumps(citations),
            resolved_at=resolved_at, resolved_by_user_id=reviewer, resolution_action=action, final_response=final,
        )
        session.add(t)

        r = tpl.get("refund") if ai and not follow_up_of else None  # a follow-up never pays out twice
        if r:
            amount = r["amount"] if r["amount"] is not None else float(fill["amt"])
            proposed = created_at + timedelta(minutes=rng.randint(1, 4))
            needs_manager = amount > 200
            if action == "rejected":
                status_r, by, reason = "declined", reviewer, "Draft rejected and escalated"
            else:
                status_r = "approved" if rng.random() < 0.86 else "declined"
                by = rng.choice(SENIORS) if needs_manager else reviewer
                reason = None if status_r == "approved" else "Customer had already received a credit for this charge"
            decided = proposed + timedelta(hours=rng.uniform(0.2, 0.8) * (resolved_at - proposed).total_seconds() / 3600)
            dependents.append(AccountActionModel(
                ticket_id=tid, decision=r["decision"], amount=round(amount, 2), currency="USD",
                charge_id=f"ch_{rng.randint(2000, 9999)}", summary=r["summary"].format(**fill),
                policy_refs_json=json.dumps([f"refund_kb/{p}" for p in r["refs"]]), needs_manager=needs_manager,
                status=status_r, proposed_at=proposed, decided_by_user_id=by, decided_at=decided, decline_reason=reason,
            ))

        dependents.append(FeedbackLogModel(
            ticket_id=tid, user_id=reviewer, category=category, action=action, original_draft=text,
            final_response=final, ticket_message=message, created_at=resolved_at,
            edit_distance=0.0 if action == "approved" else (_normalized_edit_distance(text, final) if final else None),
        ))
        made += 1
        return t

    idx = 1
    for i in range(n):
        category = rng.choices(list(weights), weights=list(weights.values()))[0]
        tpl = rng.choice(TEMPLATES[category])
        first, last = people[i % len(people)]
        email = f"{first.lower()}.{last.lower()}@{rng.choice(COMPANIES)}.com"
        created = _when(rng, now)
        t = add(idx, category, tpl, first, last, email, created)
        idx += 1
        # Some customers write again within a week, mostly because a technical fix didn't hold.
        if t is not None and rng.random() < {"technical": 0.3, "billing": 0.1}.get(category, 0):
            again = created + timedelta(days=rng.uniform(0.6, 6.5))
            if again < now - timedelta(hours=2):
                add(idx, category, tpl, first, last, email, again, follow_up_of=t.subject)
            idx += 1
    # A few handled earlier today, so the "Today" range (from midnight UTC) has resolved tickets too.
    today = now - now.replace(hour=0, minute=0, second=0, microsecond=0)
    if today > timedelta(minutes=45):
        for i in range(5):
            category = rng.choices(list(weights), weights=list(weights.values()))[0]
            first, last = people[(n + i) % len(people)]
            created = now - timedelta(minutes=rng.uniform(30, min(today, timedelta(hours=8)).total_seconds() / 60))
            add(idx, category, rng.choice(TEMPLATES[category]), first, last,
                f"{first.lower()}.{last.lower()}@{rng.choice(COMPANIES)}.com", created)
            idx += 1
    session.flush()  # tickets first: feedback_log has no ORM relationship to order the inserts by
    session.add_all(dependents)
    session.commit()
    return made
