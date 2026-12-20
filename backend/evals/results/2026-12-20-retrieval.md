# Retrieval eval, 2026-12-20

BM25 over the knowledge base of the ticket's true category, top 5 chunks. 52 tickets have a known answering article.

A hit means at least one retrieved chunk comes from an article that answers the ticket. Each category's knowledge base is small (billing: 10 chunks, technical: 10 chunks, refund: 10 chunks), so top 5 returns a large share of it and Hit@5 flatters; Hit@1 and MRR are the numbers to watch.

| Query | Hit@1 | Hit@3 | Hit@5 | MRR |
|---|---|---|---|---|
| message (current) | 79% | 98% | 98% | 0.88 |
| subject + message | 81% | 98% | 98% | 0.89 |

**Misses, message (current) (1):**

- EV-045 (refund): expected refund_timelines.md; got refund_eligibility.md, dispute_process.md, partial_refunds.md, refund_policy.md [answer lives in another category's KB]

**Misses, subject + message (1):**

- EV-045 (refund): expected refund_timelines.md; got refund_eligibility.md, chargeback_guide.md, dispute_process.md, partial_refunds.md, refund_policy.md [answer lives in another category's KB]
