# SupportTriangle: product requirements

Status: v1 built and deployed (live demo linked in the README). This document describes the product as built and
the next steps. It is a portfolio project: there are no real customers yet, so every target below is a hypothesis
to test, and the user research section lists what has not been validated.

## 1. Problem

A small SaaS support team answers the same few kinds of tickets all day: billing questions, refund requests and
technical problems. Three things go wrong:

1. **Slow first replies.** Each agent searches the help articles and the billing system by hand, so simple
   tickets wait behind hard ones and SLAs slip.
2. **Inconsistent answers.** Two agents quote different refund rules or timelines for the same case, because the
   policy articles are long and in places contradict each other.
3. **Risky automation.** Letting an AI reply on its own is fast but unsafe: it invents timelines, promises refunds
   the policy does not allow, and cannot be held accountable for money.

## 2. Users

| User | What they need | What they do in SupportTriangle |
|---|---|---|
| **Support specialist** (billing, refund or technical queue) | A good first draft with its sources, so they can check it in seconds | Reviews drafts in their category: approve, edit and send, or reject |
| **Senior agent / team lead** | Control over money and tone; a view of quality | Approves refunds over $200, edits the persona prompts, runs A/B tests, reads analytics |
| **Admin** | Accounts and roles | Creates users, sets roles and queues |
| **Customer** (indirect) | A correct, fast answer | Never talks to the AI directly: every reply is sent by a person |

## 3. Goals and non-goals

Goals
- Cut the time to a correct first reply by giving every ticket a sourced draft within seconds.
- Keep a person accountable for every reply and every refund.
- Make answers consistent: the same policy, the same figures, every time.
- Learn from the team: approved and edited replies improve future drafts.

Non-goals (v1)
- Sending replies without a person (no auto-send, even at high confidence).
- Moving real money: refunds are proposals in a mock billing system.
- Chat or phone; email-style tickets only.

## 4. How it works (v1)

1. **Classify**: an LLM sorts the ticket into billing, technical, refund or other. Low confidence or "other" goes
   straight to a person with no draft.
2. **Look up the account** (no LLM): find the customer in the billing system and, for billing and refund tickets,
   run the refund policy as code. Policy conflicts go to a person.
3. **Draft**: the category's specialist prompt gets the matching help-article chunks, the account facts and the
   most similar past approved replies.
4. **Check**: every amount, duration and percentage in the draft must appear in those sources; one rewrite if
   not, and a "Check before sending" warning if a figure is still unsupported.
5. **Review**: a person decides any refund first, then approves, edits or rejects the reply.

## 5. Requirements

| # | As a… | I want… | So that… | Acceptance criteria | Status |
|---|---|---|---|---|---|
| R1 | specialist | each ticket in my queue to arrive with a draft and its sources | I check instead of writing | Draft shows inline `[chunk_id]` citations; each citation opens the source text | Done |
| R2 | specialist | tickets the AI is unsure about to come without a draft | I am not anchored on a bad guess | Confidence under 0.6 or category "other" → no draft, routed to a person | Done |
| R3 | senior agent | refund amounts to come from rules, not the model | refunds follow policy exactly | Amount, charge and policy article come from `agents/tools.py`; the model is told the amount and that it is not issued | Done |
| R4 | senior agent | no reply to go out while a refund is undecided | the customer is never told something we then reverse | Approve / edit return 409 while a refund is pending; refunds over $200 need senior or admin (403 otherwise); declining needs a reason | Done |
| R5 | specialist | to be warned about figures the AI could not source | I don't send an invented timeline | Unsupported figures listed above the draft; one automatic rewrite first | Done |
| R6 | senior agent | to change a persona prompt without a deploy | I can fix tone the same day | Edit on the Personas page; next draft uses it; placeholders validated; edits audited | Done |
| R7 | senior agent | to test a new prompt against the live one | I change prompts on evidence | 50/50 assignment, sample size fixed at start, verdict held until reached, promote B in one click | Done |
| R8 | team lead | a funnel, SLA and repeat-contact view | I see where tickets stall | Analytics page; numbers from the SQL in `backend/sql/` | Done |
| R9 | team lead | a weekly digest of top issues and help-article gaps | I know which articles to write | Digest lists clusters, weak-retrieval tickets, policy conflicts and suggested articles | Next |
| R10 | team lead | data that survives restarts | analytics mean something over weeks | Postgres via `DATABASE_URL` | Next |

## 6. Metrics

| Metric | Definition | Where | Why it matters | Current |
|---|---|---|---|---|
| **Automation rate** (north star) | Tickets sent with the AI draft unchanged ÷ tickets created | `sql/funnel.sql` | Work the AI saved, end to end | No real traffic yet |
| Sent-unchanged rate | Drafts sent unchanged ÷ drafts reviewed | Analytics, A/B tests | Draft quality as agents judge it; primary A/B metric | No real traffic yet |
| Edit distance | Normalised Levenshtein between draft and sent reply | Analytics | How much fixing a draft needs | No real traffic yet |
| SLA breach rate | Resolved later than the target (billing 4h, technical 8h, refund 24h) | `sql/sla_by_category.sql` | Customer wait | No real traffic yet |
| Repeat contact (7 / 30 days) | Customers who write again after their first ticket | `sql/repeat_contact_cohorts.sql` | Whether answers actually solve problems | No real traffic yet |
| Refund decision time | Hours from proposal to approve/decline | `sql/refunds.sql` | Money waiting on a person | No real traffic yet |
| Classification accuracy | Correct category on labelled tickets | `evals/` | Routing quality | Keyword baseline: 90% own set, 63% independent set; LLM run pending |
| Retrieval hit rate | Right article ranked first | `evals/` | Draft grounding | 79% first, 100% in top 5 (MRR 0.88) |
| Unsupported figures | Drafts still flagged after the rewrite | Ticket view | Hallucination guardrail | Tracked per draft |

Guardrails: refunds paid without a person = 0 by design (enforced in the API, covered by tests); rejection rate
watched in every A/B test.

## 7. Risks and mitigations

| Risk | Mitigation in v1 |
|---|---|
| The model invents figures (seen live: "2–3 business days" for a refund that takes 5–7) | Timelines article retrieved whenever a refund is proposed; figures checked against sources; one rewrite; warning to the reviewer |
| The model promises money it should not | Rules compute every amount; the reply is blocked until a person decides the refund |
| Help articles contradict each other (annual plans 14–30 days; add-ons 10–50% used) | The rules refuse to pick a side and route to a person, naming both articles |
| Prompt injection in a ticket | Tickets never reach an auto-send path; a labelled injection case is in the eval set |
| A bad prompt edit breaks every draft | Placeholder validation on save; A/B test before promoting a prompt |
| Free-tier rate limits (Groq) | Two LLM calls per ticket, spaced; fallback to a person on failure |
| Model retired by the provider (happened Aug 2026) | Model name is a setting; retired names fall back to the default; health check reports the model |

## 8. Experiment plan (first A/B test)

- Hypothesis: billing drafts capped at 80 words are sent unchanged more often than the current prompt's drafts.
- Metric: sent-unchanged rate. Guardrails: rejection rate, unsupported-figure warnings.
- Design: 50/50 by ticket; smallest lift worth detecting 15 points from a 50% baseline → 170 reviewed drafts per
  variant (80% power, 5% significance); verdict read once, at that size.
- Decision rule: promote B if it wins and the rejection rate is not worse; otherwise keep A.

## 9. Research status

Not yet validated with users:
- That specialists trust cited drafts enough to approve without rewriting (the edit-distance data will show it).
- That a 4h / 8h / 24h SLA matches what support teams of this size actually promise.
- Which digest items a team lead would act on.

Planned: 3–5 short conversations with people who work in support or operations, before building R9.

## 10. Roadmap

| Now | Next | Later |
|---|---|---|
| Run the LLM classifier on both test sets | Weekly insights digest (R9) | Second LLM provider as a fallback |
| Live A/B test once there is traffic | Postgres for persistent analytics (R10) | Per-agent coaching from edit patterns |
| Screenshots and a short demo video | Trace each pipeline step (tokens, time) in the UI | Auto-send for narrow, high-confidence cases, behind an A/B test |
