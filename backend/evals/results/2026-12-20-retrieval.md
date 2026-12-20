# Retrieval eval, 2026-12-20

BM25 over the knowledge base of the ticket's true category, top 5 chunks. 52 tickets have a known answering article.

A hit means at least one retrieved chunk comes from an article that answers the ticket. Each category's knowledge base is small (billing: 8 chunks, technical: 10 chunks, refund: 12 chunks), so top 5 returns a large share of it and Hit@5 flatters; Hit@1 and MRR are the numbers to watch.

| Query | Hit@1 | Hit@3 | Hit@5 | MRR |
|---|---|---|---|---|
| message (current) | 79% | 98% | 100% | 0.88 |
| subject + message | 79% | 100% | 100% | 0.88 |
