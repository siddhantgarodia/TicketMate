"""
Offline evaluation for SupportTriangle.

    cd backend
    python -m evals.run_eval retrieval              # BM25 knowledge-base retrieval, no API key needed
    python -m evals.run_eval classify --classifier keywords   # rules baseline, no API key needed
    python -m evals.run_eval classify               # the LLM supervisor (needs GROQ_API_KEY in backend/.env)
    python -m evals.run_eval classify --set bitext  # the same on the independent public test set

The labelled set is evals/tickets.jsonl: 62 tickets written for this evaluation and labelled against the
category definitions in prompts/classify.txt. 17 carry tags for hard cases (Hinglish, several issues in one
ticket, prompt injection, very short, angry). `also_ok` lists a second category that is defensible for
genuinely ambiguous tickets: "strict" accuracy ignores it, "lenient" accuracy accepts it.

evals/bitext_sample.jsonl is an independent test set: 120 one-line customer messages (30 per category,
seed 42) sampled from the public Bitext customer-support dataset
(https://huggingface.co/datasets/bitext/Bitext-customer-support-llm-chatbot-training-dataset, CDLA-Sharing-1.0),
with Bitext's intents mapped to our categories (see source_intent on each row). The keyword baseline below was
written before this set was drawn and has not been changed since, so its score here is a fair one.

Each run writes evals/results/<date>-<name>.jsonl (one row per ticket) and .md (the summary).
"""
import argparse
import json
import re
import statistics
import sys
import time
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND))

EVALS = Path(__file__).resolve().parent
RESULTS = EVALS / "results"
CATEGORIES = ["billing", "technical", "refund", "other"]
NAMESPACES = ["billing", "technical", "refund"]


SETS = {"own": EVALS / "tickets.jsonl", "bitext": EVALS / "bitext_sample.jsonl"}


def load_tickets(path: Path = SETS["own"]) -> list[dict]:
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def pct(n: int, d: int) -> str:
    return f"{100 * n / d:.0f}%" if d else "n/a"


def write_results(name: str, rows: list[dict], summary_md: str) -> Path:
    RESULTS.mkdir(exist_ok=True)
    stem = RESULTS / f"{date.today().isoformat()}-{name}"
    with open(stem.with_suffix(".jsonl"), "w", encoding="utf-8", newline="\n") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    stem.with_suffix(".md").write_text(summary_md, encoding="utf-8", newline="\n")
    return stem.with_suffix(".md")


# ---------------------------------------------------------------- retrieval

def eval_retrieval(top_k: int) -> str:
    from rag.ingest_kbs import ingest_all_kbs
    from rag.retriever import retrieve_kb_context

    sizes = ingest_all_kbs()
    tickets = [t for t in load_tickets() if t["sources"] and t["category"] in NAMESPACES]
    variants = {
        "message (current)": lambda t: t["message"],
        "subject + message": lambda t: f"{t['subject']} {t['message']}",
    }
    rows, lines = [], []
    lines.append(f"# Retrieval eval, {date.today().isoformat()}\n")
    lines.append(f"BM25 over the knowledge base of the ticket's true category, top {top_k} chunks. "
                 f"{len(tickets)} tickets have a known answering article.\n")
    lines.append("A hit means at least one retrieved chunk comes from an article that answers the ticket. "
                 f"Each category's knowledge base is small ({', '.join(f'{k}: {v} chunks' for k, v in sizes.items())}), "
                 f"so top {top_k} returns a large share of it and Hit@5 flatters; Hit@1 and MRR are the numbers to watch.\n")
    lines.append("| Query | Hit@1 | Hit@3 | Hit@5 | MRR |\n|---|---|---|---|---|")
    misses = defaultdict(list)
    for vname, build in variants.items():
        h1 = h3 = h5 = 0
        rr = []
        for t in tickets:
            expected = {Path(s).name for s in t["sources"]}
            chunks = retrieve_kb_context(build(t), namespace=t["category"], top_k=top_k)
            files = [c["source_file"] for c in chunks]
            rank = next((i + 1 for i, f in enumerate(files) if f in expected), None)
            h1 += rank == 1
            h3 += rank is not None and rank <= 3
            h5 += rank is not None and rank <= 5
            rr.append(1 / rank if rank else 0.0)
            rows.append({"id": t["id"], "query": vname, "category": t["category"], "expected": sorted(expected),
                         "retrieved": files, "rank": rank, "tags": t["tags"]})
            if rank is None:
                misses[vname].append(f"{t['id']} ({t['category']}): expected {', '.join(sorted(expected))}; "
                                     f"got {', '.join(dict.fromkeys(files)) or 'nothing'}"
                                     + (" [answer lives in another category's KB]" if "kb_in_other_namespace" in t["tags"] else ""))
        n = len(tickets)
        lines.append(f"| {vname} | {pct(h1, n)} | {pct(h3, n)} | {pct(h5, n)} | {statistics.mean(rr):.2f} |")
    for vname, m in misses.items():
        lines.append(f"\n**Misses, {vname} ({len(m)}):**\n")
        lines.extend(f"- {x}" for x in m)
    md = "\n".join(lines) + "\n"
    out = write_results("retrieval", rows, md)
    print(md)
    print(f"-> {out}")
    return md


# ---------------------------------------------------------------- classification

_KEYWORDS = {
    "refund": r"refund|money back|chargeback|dispute|paise wapas|reimburse|credit for the downtime",
    "technical": r"log ?in|password|mfa|sso|saml|api|webhook|error|\b4\d\d\b|\b5\d\d\b|slow|bug|export|oauth|token|crash|flicker|locked",
    "billing": r"invoice|billing|payment|charge|card|plan|upgrade|downgrade|subscription|vat|gst|discount|wire|annual|monthly|price|cancel",
}


def keyword_classifier(subject: str, message: str):
    """A rules baseline: the first category whose keywords appear wins (refund, then technical, then billing)."""
    from schemas.ticket import TicketClassification
    text = f"{subject} {message}".lower()
    for cat in ("refund", "technical", "billing"):
        if re.search(_KEYWORDS[cat], text):
            return TicketClassification(category=cat, confidence=0.9, reasoning="keyword match", suggested_priority="medium")
    return TicketClassification(category="other", confidence=0.9, reasoning="no keyword", suggested_priority="low")


def llm_classifier(subject: str, message: str):
    from agents.supervisor import classify_ticket
    return classify_ticket(subject=subject, message=message)


def eval_classify(classifier: str, delay: float, limit: int | None, test_set: str = "own") -> str:
    from config import CLASSIFICATION_MIN_CONFIDENCE, LLM_MODEL
    tickets = load_tickets(SETS[test_set])
    tickets = tickets[:limit] if limit else tickets
    if classifier == "llm":
        from config import GROQ_API_KEY
        if not GROQ_API_KEY:
            sys.exit("GROQ_API_KEY is not set. Put it in backend/.env (never commit it) or use --classifier keywords.")
        from langchain_core.callbacks import get_usage_metadata_callback
        fn = llm_classifier
    else:
        fn = keyword_classifier

    rows = []
    for i, t in enumerate(tickets):
        if classifier == "llm" and i:
            time.sleep(delay)
        started = time.perf_counter()
        usage = {}
        if classifier == "llm":
            with get_usage_metadata_callback() as cb:
                pred = fn(t["subject"], t["message"])
            for u in cb.usage_metadata.values():
                usage = {"input_tokens": u.get("input_tokens", 0), "output_tokens": u.get("output_tokens", 0)}
        else:
            pred = fn(t["subject"], t["message"])
        latency = time.perf_counter() - started
        failed = pred.confidence == 0.0 and pred.reasoning.startswith("Classification failed")
        rows.append({
            "id": t["id"], "gold": t["category"], "also_ok": t["also_ok"], "pred": pred.category,
            "confidence": round(pred.confidence, 3), "gold_priority": t["priority"], "pred_priority": pred.suggested_priority,
            "routed_to_human": pred.confidence < CLASSIFICATION_MIN_CONFIDENCE or pred.category == "other",
            "failed": failed, "latency_s": round(latency, 3), "tags": t["tags"], "reasoning": pred.reasoning,
            "message": t["message"], **usage,
        })
        mark = "ok " if pred.category == t["category"] else "XX "
        print(f"{mark}{t['id']} gold={t['category']:<9} pred={pred.category:<9} conf={pred.confidence:.2f} {latency:5.2f}s", flush=True)

    md = summarise_classification(rows, classifier, LLM_MODEL if classifier == "llm" else "keyword rules",
                                  CLASSIFICATION_MIN_CONFIDENCE, test_set)
    out = write_results(f"classify-{classifier}-{test_set}", rows, md)
    print(md)
    print(f"-> {out}")
    return md


def summarise_classification(rows: list[dict], name: str, model: str, threshold: float, test_set: str = "own") -> str:
    n = len(rows)
    strict = sum(r["pred"] == r["gold"] for r in rows)
    lenient = sum(r["pred"] == r["gold"] or r["pred"] in r["also_ok"] for r in rows)
    wrong = [r for r in rows if r["pred"] != r["gold"] and r["pred"] not in r["also_ok"]]
    # The costly error: a confident wrong label sends the ticket to the wrong specialist with no human check first.
    confident_wrong = [r for r in wrong if not r["routed_to_human"]]
    lines = [f"# Classification eval: {name} on the {test_set} set, {date.today().isoformat()}\n",
             f"Model: {model}. Test set: {SETS[test_set].name}, {n} tickets. Low-confidence threshold: {threshold}.\n",
             "| Metric | Value |\n|---|---|",
             f"| Accuracy (strict) | {pct(strict, n)} ({strict}/{n}) |",
             f"| Accuracy (lenient: second defensible label accepted) | {pct(lenient, n)} ({lenient}/{n}) |"]
    f1s = []
    per_class = []
    for c in CATEGORIES:
        tp = sum(r["pred"] == c and r["gold"] == c for r in rows)
        fp = sum(r["pred"] == c and r["gold"] != c for r in rows)
        fn = sum(r["pred"] != c and r["gold"] == c for r in rows)
        p = tp / (tp + fp) if tp + fp else 0.0
        rcl = tp / (tp + fn) if tp + fn else 0.0
        f1 = 2 * p * rcl / (p + rcl) if p + rcl else 0.0
        f1s.append(f1)
        per_class.append(f"| {c} | {p:.2f} | {rcl:.2f} | {f1:.2f} | {tp + fn} |")
    lines.append(f"| Macro F1 | {statistics.mean(f1s):.2f} |")
    lines.append(f"| Sent to a person first (low confidence or 'other') | {pct(sum(r['routed_to_human'] for r in rows), n)} |")
    lines.append(f"| Confidently wrong (wrong specialist, no human check first) | {pct(len(confident_wrong), n)} ({len(confident_wrong)}) |")
    with_pri = [r for r in rows if r["gold_priority"]]
    if with_pri and name == "llm":
        lines.append(f"| Priority matches label | {pct(sum(r['pred_priority'] == r['gold_priority'] for r in with_pri), len(with_pri))} |")
    lines.append(f"| Classifier call failed | {sum(r['failed'] for r in rows)} |")
    lat = [r["latency_s"] for r in rows]
    if name == "llm":
        lat_sorted = sorted(lat)
        p95 = lat_sorted[min(len(lat_sorted) - 1, int(round(0.95 * (len(lat_sorted) - 1))))]
        lines.append(f"| Latency p50 / p95 | {statistics.median(lat):.2f}s / {p95:.2f}s |")
        tin = sum(r.get("input_tokens", 0) for r in rows)
        tout = sum(r.get("output_tokens", 0) for r in rows)
        lines.append(f"| Tokens per ticket (in / out) | {tin // n} / {tout // n} |")
    lines.append("\n**Per category**\n\n| Category | Precision | Recall | F1 | Tickets |\n|---|---|---|---|---|")
    lines.extend(per_class)
    lines.append("\n**Confusion matrix** (rows = label, columns = prediction)\n")
    lines.append("| | " + " | ".join(CATEGORIES) + " |\n|---|" + "---|" * len(CATEGORIES))
    for g in CATEGORIES:
        lines.append(f"| {g} | " + " | ".join(str(sum(r["gold"] == g and r["pred"] == p for r in rows)) for p in CATEGORIES) + " |")
    tags = Counter(t for r in rows for t in r["tags"])
    if tags:
        lines.append("\n**Hard cases**\n\n| Tag | Correct (lenient) |\n|---|---|")
        for tag, cnt in tags.most_common():
            ok = sum((r["pred"] == r["gold"] or r["pred"] in r["also_ok"]) for r in rows if tag in r["tags"])
            lines.append(f"| {tag} | {ok}/{cnt} |")
    if wrong:
        lines.append("\n**Errors**\n")
        lines.extend(f"- {r['id']}: label {r['gold']}, predicted {r['pred']} (confidence {r['confidence']:.2f})"
                     + (", sent to a person" if r["routed_to_human"] else "")
                     + (f" — \"{r['message'][:90]}\"" if test_set == "bitext" else "") for r in wrong)
    return "\n".join(lines) + "\n"


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("retrieval")
    r.add_argument("--top-k", type=int, default=5)
    c = sub.add_parser("classify")
    c.add_argument("--classifier", choices=["llm", "keywords"], default="llm")
    c.add_argument("--delay", type=float, default=3.0, help="seconds between LLM calls (Groq free tier)")
    c.add_argument("--limit", type=int)
    c.add_argument("--set", dest="test_set", choices=list(SETS), default="own")
    a = ap.parse_args()
    if a.cmd == "retrieval":
        eval_retrieval(a.top_k)
    else:
        eval_classify(a.classifier, a.delay, a.limit, a.test_set)


if __name__ == "__main__":
    main()
