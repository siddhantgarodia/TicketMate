"""
Groundedness check for drafted replies (no LLM).

Finds the money amounts, durations and percentages a draft states and checks that each one appears in the
text the model was given: account facts, knowledge-base chunks and the customer's own message. A figure that
appears nowhere in that text was made up by the model.

Limits: it catches invented figures, not misapplied ones (a real figure used for the wrong case passes), and
it ignores numbers written as words ("one business day") and dates.
"""
import re

_DASHES = "\u2010\u2011\u2012\u2013\u2014\u2212"
_SPACES = "\u00a0\u202f\u2009\u2007"
_NUM = r"\d+(?:\.\d+)?"
_MONEY = re.compile(rf"(?:\$|usd\s?|inr\s?|₹\s?)({_NUM})|\b({_NUM})\s?(?:dollars|usd)\b")
_PERCENT = re.compile(rf"\b({_NUM})\s?(?:%|percent\b)")
_DURATION = re.compile(
    rf"\b({_NUM})(?:\s?(?:-|to)\s?({_NUM}))?[\s-]*(?:(?:business|working|calendar)\s)?"
    r"(hour|day|week|month|year)s?\b"
)


def _normalise(text: str) -> str:
    text = text.lower()
    for ch in _DASHES:
        text = text.replace(ch, "-")
    for ch in _SPACES:
        text = text.replace(ch, " ")
    return re.sub(r"(?<=\d),(?=\d{3}\b)", "", text)  # 1,000 -> 1000


def _num(s: str):
    v = float(s)
    return int(v) if v.is_integer() else v


def _figures(text: str) -> list[tuple[tuple, str]]:
    """(key, phrase) for every figure in the text. Keys compare equal when two phrases state the same figure."""
    t = _normalise(text)
    found = []
    for m in _MONEY.finditer(t):
        found.append((m.start(), ("money", _num(m.group(1) or m.group(2))), m.group(0).strip()))
    for m in _PERCENT.finditer(t):
        found.append((m.start(), ("percent", _num(m.group(1))), m.group(0).strip()))
    for m in _DURATION.finditer(t):
        hi = _num(m.group(2)) if m.group(2) else None
        found.append((m.start(), ("duration", _num(m.group(1)), hi, m.group(3)), m.group(0).strip()))
    return [(key, phrase) for _, key, phrase in sorted(found, key=lambda f: f[0])]


def find_unsupported(draft_text: str, sources: list[str]) -> list[str]:
    """Phrases in the draft whose figure appears in none of the sources, in the order they appear, no repeats."""
    known = {key for s in sources if s for key, _ in _figures(s)}
    # "within 7 business days" is a fair reading of "5-7 business days": accept the end of a stated range.
    known |= {("duration", k[2], None, k[3]) for k in list(known) if k[0] == "duration" and k[2] is not None}
    unsupported = []
    for key, phrase in _figures(draft_text):
        if key not in known and phrase not in unsupported:
            unsupported.append(phrase)
    return unsupported
