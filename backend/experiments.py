"""
A/B tests of persona prompts.

The design is fixed before any data comes in:
- Unit: one ticket. A ticket in the experiment's category is drafted with variant A (the live persona) or B (the
  prompt under test), chosen by a hash of experiment id and ticket id: 50/50, unrelated to the ticket's content,
  and the same variant if the ticket is re-run.
- Primary metric: the share of reviewed drafts sent unchanged.
- Secondary: mean edit distance of sent replies (sent unchanged = 0). Guardrail: the share rejected.
- Test: two-sided two-proportion z-test at alpha 0.05, read once both variants reach the sample size planned at
  the start (80% power for the smallest lift worth detecting). Reading the p-value every day and stopping at the
  first "significant" one inflates false positives, so before that point the app shows progress, not a verdict.
"""
import hashlib
import math
from datetime import datetime, timedelta

from db import ExperimentAssignmentModel, ExperimentModel, FeedbackLogModel

Z_ALPHA = 1.959964  # two-sided, alpha 0.05
Z_BETA = 0.841621   # power 0.80
PLANNING_MIN_DECISIONS = 30  # below this many past decisions, plan with a 50% baseline


def assign_variant(experiment_id: int, ticket_id: str) -> str:
    digest = hashlib.sha256(f"{experiment_id}:{ticket_id}".encode()).digest()
    return "B" if digest[0] % 2 else "A"


def sample_size_per_variant(baseline: float, lift: float) -> int:
    """Reviewed drafts needed in each variant to detect `lift` (absolute) over `baseline` with 80% power."""
    p1 = min(max(baseline, 0.01), 0.98)
    p2 = min(p1 + lift, 0.99)
    p_bar = (p1 + p2) / 2
    root = Z_ALPHA * math.sqrt(2 * p_bar * (1 - p_bar)) + Z_BETA * math.sqrt(p1 * (1 - p1) + p2 * (1 - p2))
    return math.ceil(root ** 2 / (p2 - p1) ** 2)


def two_proportion_test(x_a: int, n_a: int, x_b: int, n_b: int) -> dict:
    """B minus A, with the pooled z-test p-value and an unpooled 95% confidence interval for the difference."""
    p_a, p_b = x_a / n_a, x_b / n_b
    pool = (x_a + x_b) / (n_a + n_b)
    se_pool = math.sqrt(pool * (1 - pool) * (1 / n_a + 1 / n_b))
    z = (p_b - p_a) / se_pool if se_pool else 0.0
    se = math.sqrt(p_a * (1 - p_a) / n_a + p_b * (1 - p_b) / n_b)
    return {"diff": p_b - p_a, "z": z, "p_value": math.erfc(abs(z) / math.sqrt(2)),
            "ci_low": p_b - p_a - Z_ALPHA * se, "ci_high": p_b - p_a + Z_ALPHA * se}


def planning_baseline(session, category: str) -> float:
    """Sent-unchanged rate of the last 30 days in this category, or 50% if there is too little history."""
    since = datetime.utcnow() - timedelta(days=30)
    actions = [a for (a,) in session.query(FeedbackLogModel.action)
               .filter(FeedbackLogModel.category == category, FeedbackLogModel.created_at >= since)]
    if len(actions) < PLANNING_MIN_DECISIONS:
        return 0.5
    return sum(a == "approved" for a in actions) / len(actions)


def prompt_for(session, category: str, ticket_id: str, live_prompt: str) -> str:
    """The prompt to draft this ticket with: the live persona, or variant B if the ticket falls in B of a running
    experiment. Records the assignment."""
    exp = session.query(ExperimentModel).filter_by(category=category, status="running").first()
    if not exp:
        return live_prompt
    variant = assign_variant(exp.id, ticket_id)
    row = session.get(ExperimentAssignmentModel, ticket_id)
    if row is None:
        session.add(ExperimentAssignmentModel(ticket_id=ticket_id, experiment_id=exp.id, variant=variant))
    elif row.experiment_id != exp.id:
        row.experiment_id, row.variant, row.assigned_at = exp.id, variant, datetime.utcnow()
    session.commit()
    return exp.variant_b_prompt if variant == "B" else live_prompt


def _variant_stats(rows: list[tuple[str, str | None, float | None]], variant: str) -> dict:
    mine = [r for r in rows if r[0] == variant]
    decided = [(action, dist) for _, action, dist in mine if action is not None]
    sent = [dist or 0.0 for action, dist in decided if action in ("approved", "edited")]
    n = len(decided)
    unchanged = sum(action == "approved" for action, _ in decided)
    rejected = sum(action == "rejected" for action, _ in decided)
    return {
        "variant": variant, "drafted": len(mine), "reviewed": n, "sent_unchanged": unchanged, "rejected": rejected,
        "sent_unchanged_rate": round(unchanged / n, 4) if n else None,
        "rejection_rate": round(rejected / n, 4) if n else None,
        "mean_edit_distance": round(sum(sent) / len(sent), 4) if sent else None,
    }


def results(session, exp: ExperimentModel) -> dict:
    rows = (session.query(ExperimentAssignmentModel.variant, FeedbackLogModel.action, FeedbackLogModel.edit_distance)
            .outerjoin(FeedbackLogModel, FeedbackLogModel.ticket_id == ExperimentAssignmentModel.ticket_id)
            .filter(ExperimentAssignmentModel.experiment_id == exp.id)
            .all())
    a, b = _variant_stats(rows, "A"), _variant_stats(rows, "B")
    out = {"a": a, "b": b, "test": None, "ready": False,
           "verdict": f"Collecting data: {min(a['reviewed'], b['reviewed'])} of {exp.planned_n_per_variant} "
                      "reviewed drafts in the smaller variant. No verdict before the planned sample size."}
    if min(a["reviewed"], b["reviewed"]) >= exp.planned_n_per_variant:
        test = two_proportion_test(a["sent_unchanged"], a["reviewed"], b["sent_unchanged"], b["reviewed"])
        out["test"] = {k: round(v, 4) for k, v in test.items()}
        out["ready"] = True
        diff = f"{test['diff'] * 100:+.1f} points (95% CI {test['ci_low'] * 100:+.1f} to {test['ci_high'] * 100:+.1f})"
        if test["p_value"] < 0.05:
            better = "B" if test["diff"] > 0 else "A"
            out["verdict"] = f"Variant {better} sends more drafts unchanged: B minus A = {diff}, p = {test['p_value']:.3f}."
        else:
            out["verdict"] = f"No significant difference: B minus A = {diff}, p = {test['p_value']:.3f}. Keep A."
    return out
