"""
Account tools used by the pipeline before a specialist drafts a reply.

- lookup_account(email): reads the (mock) billing system.
- check_refund(account, mode): applies the refund rules from the knowledge base and returns a decision.
- account_facts(account, decision): the text block the specialist sees.

Refund amounts are computed by these rules, never by the LLM. The LLM only writes the reply, and any money
movement waits for a person to approve it in the review screen. Where two knowledge-base articles disagree,
the rules do not pick one: they return needs_person and name both articles, so the conflict gets fixed.
"""
import json
from datetime import date
from functools import lru_cache
from pathlib import Path
from typing import Literal, Optional

from pydantic import BaseModel, Field

ACCOUNTS_FILE = Path(__file__).resolve().parent.parent / "data" / "accounts.json"
MANAGER_APPROVAL_OVER = 200  # partial_refunds.md: "Get manager approval for refunds over $200"; applied to every refund

Decision = Literal["full_refund", "partial_refund", "service_credit", "no_refund", "needs_person", "no_action"]


class RefundCheck(BaseModel):
    decision: Decision
    amount: Optional[float] = None
    charge_id: Optional[str] = None
    summary: str
    reasons: list[str] = Field(default_factory=list)
    policy_refs: list[str] = Field(default_factory=list)
    needs_manager: bool = False

    @property
    def moves_money(self) -> bool:
        return self.decision in ("full_refund", "partial_refund", "service_credit") and bool(self.amount)


@lru_cache(maxsize=1)
def _billing_system() -> dict:
    return json.loads(ACCOUNTS_FILE.read_text(encoding="utf-8"))


def billing_today() -> date:
    return date.fromisoformat(_billing_system()["as_of"])


def lookup_account(email: str) -> Optional[dict]:
    acc = _billing_system()["accounts"].get((email or "").strip().lower())
    return {"email": email.strip().lower(), **acc} if acc else None


def _d(s: str) -> date:
    return date.fromisoformat(s)


def _days(n: int) -> str:
    return f"{n} day" if n == 1 else f"{n} days"


def _money(x: float) -> str:
    return f"${x:,.2f}"


def _expected_price(acc: dict, on: date) -> float:
    price = acc["price"]
    for change in acc.get("plan_changes", []):
        price = change["price_before"] if on < _d(change["effective"]) else change["price_after"]
    return price


def _result(decision: Decision, summary: str, refs: list[str], amount: float | None = None,
            charge: dict | None = None, reasons: list[str] | None = None) -> RefundCheck:
    return RefundCheck(decision=decision, amount=round(amount, 2) if amount is not None else None,
                       charge_id=charge["id"] if charge else None, summary=summary, reasons=reasons or [],
                       policy_refs=refs, needs_manager=bool(amount and amount > MANAGER_APPROVAL_OVER))


def check_refund(acc: dict, mode: Literal["refund_request", "billing_question"] = "refund_request",
                 today: date | None = None) -> RefundCheck:
    """
    refund_request: the customer is asking for money back, so every rule applies.
    billing_question: only problems on our side (duplicate charge, overcharge) lead to a proposed refund.
    """
    today = today or billing_today()
    subs = sorted((c for c in acc.get("charges", []) if c["type"] == "subscription"), key=lambda c: c["date"])

    # 1. Open chargeback: refunding now could pay the customer twice.
    if acc.get("open_chargeback"):
        cb = acc["open_chargeback"]
        return _result("no_refund", f"A chargeback on {cb['charge_id']} has been open since {cb['opened']}. "
                       "Do not refund directly; the dispute team handles it.",
                       ["refund_kb/dispute_process.md", "refund_kb/refund_eligibility.md"])

    # 2. Duplicate charge for the same period: always refundable (unless it is still an authorisation hold).
    seen: dict[str, dict] = {}
    for c in subs:
        first = seen.get(c["period"])
        if first and c["amount"] == first["amount"]:
            if c["status"] == "pending" and (_d(c["date"]) - _d(first["date"])).days <= 2:
                return _result("no_action", f"{c['id']} is a pending authorisation within 48 hours of {first['id']}; "
                               "it usually drops off by itself.", ["billing_kb/billing_faq.md"])
            return _result("full_refund", f"{c['id']} ({_money(c['amount'])} on {c['date']}) duplicates {first['id']} "
                           f"for the same period. Refund the duplicate in full.",
                           ["refund_kb/refund_eligibility.md", "refund_kb/refund_policy.md"], c["amount"], c)
        seen.setdefault(c["period"], c)

    # 3. Overcharge: we billed more than the plan in effect on that date (e.g. a downgrade was not applied).
    for c in reversed(subs):
        expected = _expected_price(acc, _d(c["date"]))
        if c["amount"] - c.get("tax", 0) > expected:
            diff = c["amount"] - c.get("tax", 0) - expected
            return _result("partial_refund", f"{c['id']} on {c['date']} was {_money(c['amount'])}, but the plan in "
                           f"effect then costs {_money(expected)}. Refund the {_money(diff)} difference (billing error).",
                           ["refund_kb/refund_policy.md"], diff, c)

    if mode == "billing_question":
        return _result("no_action", "No duplicate charge or overcharge found.", [])

    # 4. Tax charged before an exemption certificate was approved: case by case.
    if acc.get("tax_exemption"):
        tx = acc["tax_exemption"]
        return _result("needs_person", f"Tax of {_money(tx['tax_amount'])} was charged since {tx['tax_charged_since']}; "
                       f"the exemption certificate is {tx['status']}. Back-dated tax refunds are decided case by case.",
                       ["billing_kb/invoice_process.md"])

    # 5. Add-on packs: the two articles set different limits.
    addons = [c for c in acc.get("charges", []) if c["type"] == "addon"]
    if addons:
        a = addons[-1]
        used = a.get("used_pct", 0)
        unused_amount = a["amount"] * (100 - used) / 100
        if used < 10:
            return _result("partial_refund", f"{a['description']} is {used}% used. Refund the unused {100 - used}%.",
                           ["refund_kb/refund_eligibility.md", "refund_kb/partial_refunds.md"], unused_amount, a)
        if used <= 50:
            return _result("needs_person", f"{a['description']} is {used}% used. refund_eligibility.md allows a refund "
                           "only under 10% used; partial_refunds.md refunds the unused share up to 50% used. "
                           "The articles disagree, so a person decides.",
                           ["refund_kb/refund_eligibility.md", "refund_kb/partial_refunds.md"],
                           reasons=["kb_conflict"])
        return _result("no_refund", f"{a['description']} is {used}% used, above both articles' limits.",
                       ["refund_kb/partial_refunds.md"])

    if not subs:
        return _result("needs_person", "No subscription charges found for this account.", [])
    last = subs[-1]

    # 6. Promotional price with no-refund terms.
    if last.get("promo"):
        return _result("no_refund", f"{last['id']} was bought on promotional terms ('{last['promo']}'), which override "
                       "the standard refund window.", ["refund_kb/refund_eligibility.md", "refund_kb/refund_policy.md"])

    days = (today - _d(last["date"])).days
    # 7. Within 14 days of purchase or renewal: full refund.
    if days <= 14:
        return _result("full_refund", f"{last['id']} ({_money(last['amount'])}) was charged {_days(days)} ago, inside "
                       "the 14-day full refund window.", ["refund_kb/refund_policy.md", "refund_kb/refund_eligibility.md"],
                       last["amount"], last)
    # 8. 14-30 days.
    if days <= 30:
        if acc["cycle"] == "monthly":
            amount = (30 - days) / 30 * last["amount"]
            return _result("partial_refund", f"{last['id']} was charged {_days(days)} ago (14-30 day window). "
                           f"Prorated refund: ({30 - days}/30) x {_money(last['amount'])} = {_money(amount)}.",
                           ["refund_kb/refund_policy.md", "refund_kb/partial_refunds.md"], amount, last)
        return _result("needs_person", f"Annual plan charged {_days(days)} ago. refund_policy.md says annual plans are "
                       "not refundable after 14 days; partial_refunds.md allows a prorated refund up to 30 days. "
                       "The articles disagree, so a person decides.",
                       ["refund_kb/refund_policy.md", "refund_kb/partial_refunds.md"], reasons=["kb_conflict"])
    # 9. Over 30 days: only a documented outage (> 24 hours) in that period qualifies.
    long_outages = [o for o in acc.get("outages", []) if o["hours"] > 24]
    if long_outages:
        o = long_outages[-1]
        return _result("service_credit", f"Outage {o['incident']} lasted {o['hours']} hours (over 24) during the "
                       "billing period. A service credit applies; the billing manager confirms the amount.",
                       ["refund_kb/refund_policy.md", "refund_kb/refund_eligibility.md"], last["amount"], last)
    return _result("no_refund", f"The last charge ({last['id']}) was {_days(days)} ago, outside the 30-day window, "
                   "and no outage or billing error applies. Offer to cancel at the end of the period, or a service credit.",
                   ["refund_kb/refund_policy.md", "refund_kb/refund_eligibility.md"])


def account_facts(acc: Optional[dict], check: Optional[RefundCheck]) -> str:
    """The block the specialist sees, cited as [account]."""
    if not acc:
        return ("[account] No account matches the email on this ticket. Ask the customer for the email address "
                "on their account before discussing charges or refunds.")
    lines = [f"[account] From the billing system (as of {_billing_system()['as_of']}):",
             f"- Plan: {acc['plan']}, {acc['cycle']}, {_money(acc['price'])}. Customer since {acc['customer_since']}. "
             f"Payment method: {acc['payment_method']}."]
    if acc.get("account_status"):
        lines.append(f"- Account status: {acc['account_status']}. {acc.get('status_note', '')}".rstrip())
    for c in acc.get("plan_changes", []):
        lines.append(f"- Plan change requested {c['requested']}: {c['from']} to {c['to']}, effective {c['effective']}.")
    recent = sorted(acc.get("charges", []), key=lambda c: c["date"])[-4:]
    lines.append("- Recent charges: " + "; ".join(
        f"{c['id']} {c['date']} {_money(c['amount'])} {c.get('description', c['type'])} ({c['status']})" for c in recent))
    if check and check.decision != "no_action":
        lines.append(f"- Refund check (rules, not AI): {check.decision.replace('_', ' ')}"
                     + (f", {_money(check.amount)}" if check.amount else "") + f". {check.summary}")
        if check.moves_money:
            lines.append("- This refund is NOT issued yet: a support agent must approve it"
                         + (" (manager approval needed: over $200)" if check.needs_manager
                            else " (no manager approval needed: $200 or less; do not mention a manager)")
                         + ". Tell the customer it has been submitted for approval; do not say it is done, "
                         "and do not mention any other amount.")
        elif check.decision == "needs_person":
            lines.append("- A person must decide this case. Do not promise a refund or an amount; say a specialist "
                         "is reviewing it.")
    return "\n".join(lines)
