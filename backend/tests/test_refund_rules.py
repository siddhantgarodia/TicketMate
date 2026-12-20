"""One test per refund rule, using the mock billing system in data/accounts.json."""
import pytest

from agents.tools import account_facts, check_refund, lookup_account


@pytest.mark.parametrize("email, decision, amount, charge, manager", [
    ("priya.sharma@techcorp.in", "full_refund", 99, "ch_1003", False),       # duplicate charge in the same period
    ("i.martin@consultancy.fr", "full_refund", 99, "ch_2001", False),        # 3 days after purchase
    ("david.kim@ecomm.kr", "partial_refund", 33, "ch_3002", False),          # 20 days: (10/30) x $99
    ("fatima@arabtech.ae", "full_refund", 948, "ch_4002", True),             # annual renewal 1 day ago, over $200
    ("jwhitfield@bank-corp.com", "partial_refund", 270, "ch_5002", True),    # downgrade not applied: $299 - $29
    ("ngozi@startup-ng.com", "partial_refund", 70, "ch_6002", False),        # downgrade not applied: $99 - $29
    ("demo.outage@example.com", "service_credit", 99, "ch_d501", False),     # 52 days, but a 30-hour outage
])
def test_money_decisions(email, decision, amount, charge, manager):
    r = check_refund(lookup_account(email))
    assert (r.decision, r.amount, r.charge_id, r.needs_manager) == (decision, amount, charge, manager)
    assert r.moves_money and r.policy_refs


@pytest.mark.parametrize("email, decision", [
    ("demo.chargeback@example.com", "no_refund"),    # open chargeback: never refund directly
    ("demo.promo@example.com", "no_refund"),         # promotional terms say no refunds
    ("sofia@globalretail.mx", "needs_person"),       # back-dated tax refund: case by case
    ("demo.annual@example.com", "needs_person"),     # annual plan day 21: the two articles disagree
    ("demo.addon@example.com", "needs_person"),      # add-on 30% used: the two articles disagree
])
def test_no_money_moves(email, decision):
    r = check_refund(lookup_account(email))
    assert r.decision == decision and not r.moves_money


def test_kb_conflicts_are_flagged_not_resolved():
    for email in ("demo.annual@example.com", "demo.addon@example.com"):
        r = check_refund(lookup_account(email))
        assert "kb_conflict" in r.reasons and len(r.policy_refs) == 2


def test_billing_question_only_flags_our_mistakes():
    assert check_refund(lookup_account("i.martin@consultancy.fr"), mode="billing_question").decision == "no_action"
    assert check_refund(lookup_account("ngozi@startup-ng.com"), mode="billing_question").amount == 70


def test_unknown_customer_asks_for_account_email():
    assert lookup_account("nobody@example.com") is None
    assert "Ask the customer for the email" in account_facts(None, None)


def test_facts_say_refund_waits_for_approval():
    acc = lookup_account("fatima@arabtech.ae")
    facts = account_facts(acc, check_refund(acc))
    assert "NOT issued yet" in facts and "manager approval" in facts and "$948.00" in facts
