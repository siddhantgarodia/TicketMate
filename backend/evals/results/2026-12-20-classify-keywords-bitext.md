# Classification eval: keywords on the bitext set, 2026-12-20

Model: keyword rules. Test set: bitext_sample.jsonl, 120 tickets. Low-confidence threshold: 0.6.

| Metric | Value |
|---|---|
| Accuracy (strict) | 63% (76/120) |
| Accuracy (lenient: second defensible label accepted) | 63% (76/120) |
| Macro F1 | 0.63 |
| Sent to a person first (low confidence or 'other') | 59% |
| Confidently wrong (wrong specialist, no human check first) | 2% (3) |
| Classifier call failed | 0 |

**Per category**

| Category | Precision | Recall | F1 | Tickets |
|---|---|---|---|---|
| billing | 1.00 | 0.53 | 0.70 | 30 |
| technical | 0.70 | 0.23 | 0.35 | 30 |
| refund | 1.00 | 0.77 | 0.87 | 30 |
| other | 0.42 | 1.00 | 0.59 | 30 |

**Confusion matrix** (rows = label, columns = prediction)

| | billing | technical | refund | other |
|---|---|---|---|---|
| billing | 16 | 3 | 0 | 11 |
| technical | 0 | 7 | 0 | 23 |
| refund | 0 | 0 | 23 | 7 |
| other | 0 | 0 | 0 | 30 |

**Errors**

- BX-002: label refund, predicted other (confidence 0.90), sent to a person — "I do not know what to do to get a compensation"
- BX-005: label refund, predicted other (confidence 0.90), sent to a person — "help me request damn restitutions of money"
- BX-008: label refund, predicted other (confidence 0.90), sent to a person — "help to receive rebates of money"
- BX-010: label refund, predicted other (confidence 0.90), sent to a person — "help to ask for a restitution of money"
- BX-015: label refund, predicted other (confidence 0.90), sent to a person — "I would like to track my rebate, can you help me?"
- BX-016: label refund, predicted other (confidence 0.90), sent to a person — "i dont know what i have to do to track the restitution"
- BX-017: label refund, predicted other (confidence 0.90), sent to a person — "assistance to see the status of my compensation"
- BX-031: label billing, predicted other (confidence 0.90), sent to a person — "how can I check bill  #12588?"
- BX-032: label billing, predicted other (confidence 0.90), sent to a person — "I want assistance to locate my bill #00108"
- BX-033: label billing, predicted other (confidence 0.90), sent to a person — "assistance taking a quick look at the bill #00108"
- BX-034: label billing, predicted other (confidence 0.90), sent to a person — "help me to take a quick look at my bills from {{Person Name}}"
- BX-035: label billing, predicted other (confidence 0.90), sent to a person — "seeing bills from {{Person Name}}"
- BX-039: label billing, predicted other (confidence 0.90), sent to a person — "what do I need to do to download my bill from {{Person Name}}?"
- BX-040: label billing, predicted other (confidence 0.90), sent to a person — "get bills from {{Person Name}}"
- BX-041: label billing, predicted other (confidence 0.90), sent to a person — "I don't know how I can get the bills from {{Person Name}}"
- BX-042: label billing, predicted other (confidence 0.90), sent to a person — "i dont know what i need to do to get the bill #00108"
- BX-049: label billing, predicted technical (confidence 0.90) — "want assistance solving an error with payment"
- BX-053: label billing, predicted technical (confidence 0.90) — "can you help me to inform of an error with online payment?"
- BX-054: label billing, predicted technical (confidence 0.90) — "help me notify of errors with online payment"
- BX-056: label billing, predicted other (confidence 0.90), sent to a person — "can you help me checking the early exit fee?"
- BX-057: label billing, predicted other (confidence 0.90), sent to a person — "help to see the early termination penalties"
- BX-061: label technical, predicted other (confidence 0.90), sent to a person — "have a question about the forgottem PIN"
- BX-062: label technical, predicted other (confidence 0.90), sent to a person — "i want assistance retrieving the pin of my user account"
- BX-063: label technical, predicted other (confidence 0.90), sent to a person — "how to reset my account pwd"
- BX-065: label technical, predicted other (confidence 0.90), sent to a person — "can youhelp me recover the PIN code of my user account?"
- BX-066: label technical, predicted other (confidence 0.90), sent to a person — "where can I resety my user profile pwd?"
- BX-067: label technical, predicted other (confidence 0.90), sent to a person — "where to reset my fucking account pass ?"
- BX-068: label technical, predicted other (confidence 0.90), sent to a person — "isit possible to recover my user pin code"
- BX-069: label technical, predicted other (confidence 0.90), sent to a person — "want help restoring the pin code of my user account"
- BX-071: label technical, predicted other (confidence 0.90), sent to a person — "I forgot my user account access key, help me recover it"
- BX-072: label technical, predicted other (confidence 0.90), sent to a person — "I want assistance to recover my user profile PIN"
- BX-073: label technical, predicted other (confidence 0.90), sent to a person — "i cant reset the passwodr of my profile"
- BX-074: label technical, predicted other (confidence 0.90), sent to a person — "i have to resdet my user pin code"
- BX-075: label technical, predicted other (confidence 0.90), sent to a person — "assistance retrieving the goddamn PIN of my account"
- BX-076: label technical, predicted other (confidence 0.90), sent to a person — "I want to inform of issues with bloody sign-up"
- BX-077: label technical, predicted other (confidence 0.90), sent to a person — "I do not know how I can report issues with a sign-up"
- BX-080: label technical, predicted other (confidence 0.90), sent to a person — "how do i infoem of a problem with sign-up"
- BX-081: label technical, predicted other (confidence 0.90), sent to a person — "help reporting fucking signup problems"
- BX-082: label technical, predicted other (confidence 0.90), sent to a person — "report erroprs with sign-up"
- BX-084: label technical, predicted other (confidence 0.90), sent to a person — "i cannot sign up need helpto report sign-up problems"
- BX-085: label technical, predicted other (confidence 0.90), sent to a person — "where do i notify of issues with signup"
- BX-088: label technical, predicted other (confidence 0.90), sent to a person — "I am trying to notify of registration issues"
- BX-089: label technical, predicted other (confidence 0.90), sent to a person — "problems creating profile"
- BX-090: label technical, predicted other (confidence 0.90), sent to a person — "can I inform of issues with signup?"
