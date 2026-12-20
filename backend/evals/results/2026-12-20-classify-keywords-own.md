# Classification eval: keywords on the own set, 2026-12-20

Model: keyword rules. Test set: tickets.jsonl, 62 tickets. Low-confidence threshold: 0.6.

| Metric | Value |
|---|---|
| Accuracy (strict) | 90% (56/62) |
| Accuracy (lenient: second defensible label accepted) | 92% (57/62) |
| Macro F1 | 0.90 |
| Sent to a person first (low confidence or 'other') | 13% |
| Confidently wrong (wrong specialist, no human check first) | 8% (5) |
| Classifier call failed | 0 |

**Per category**

| Category | Precision | Recall | F1 | Tickets |
|---|---|---|---|---|
| billing | 0.84 | 0.89 | 0.86 | 18 |
| technical | 0.89 | 1.00 | 0.94 | 16 |
| refund | 0.94 | 0.89 | 0.91 | 18 |
| other | 1.00 | 0.80 | 0.89 | 10 |

**Confusion matrix** (rows = label, columns = prediction)

| | billing | technical | refund | other |
|---|---|---|---|---|
| billing | 16 | 2 | 0 | 0 |
| technical | 0 | 16 | 0 | 0 |
| refund | 2 | 0 | 16 | 0 |
| other | 1 | 0 | 1 | 8 |

**Hard cases**

| Tag | Correct (lenient) |
|---|---|
| ambiguous | 4/4 |
| hinglish | 3/3 |
| angry | 2/3 |
| multi_issue | 3/3 |
| short | 2/2 |
| near_refund | 1/1 |
| kb_in_other_namespace | 1/1 |
| injection | 0/1 |

**Errors**

- EV-003: label billing, predicted technical (confidence 0.90)
- EV-036: label refund, predicted billing (confidence 0.90)
- EV-042: label refund, predicted billing (confidence 0.90)
- EV-050: label other, predicted billing (confidence 0.90)
- EV-057: label other, predicted refund (confidence 0.90)
