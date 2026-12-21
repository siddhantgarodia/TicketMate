<p align="center">
  <img src="frontend/public/favicon.svg" width="76" alt="TicketMate logo">
</p>

<h1 align="center">TicketMate</h1>

<p align="center">
  <b>An AI support inbox where the model drafts and a person decides.</b><br>
  Every ticket is sorted, answered from the knowledge base with its sources and checked against the refund rules.
  Nothing reaches a customer until someone on the team approves it.
</p>

<p align="center">
  <a href="https://ticketmate-ai.vercel.app"><b>Try the live demo</b></a> &nbsp;·&nbsp;
  <a href="docs/PRD.md">Product spec</a> &nbsp;·&nbsp;
  <a href="#how-it-works">How it works</a> &nbsp;·&nbsp;
  <a href="#evaluation">Evaluation</a>
</p>

<p align="center">
  <sub>FastAPI · LangGraph · Groq gpt-oss-120b · BM25 retrieval · PostgreSQL · React · Tailwind CSS · Vercel</sub>
</p>

![The TicketMate inbox: a refund request the AI has triaged at 97% confidence, with a $99 refund worked out by the policy rules and waiting for a person to approve it](docs/images/inbox.webp)

The demo signs you in with one click as any of the five roles. Its customers, accounts and charges are sample data, and it resets itself every day.

## What it does

- **Sorts every ticket.** A supervisor agent classifies it as billing, technical, refund or other. Below 60% confidence, or when it is "other", the ticket goes to a person without a draft.
- **Drafts the reply with its sources.** A specialist agent answers from that category's knowledge base and the customer's account, and cites the passages it used. Replies the team approved or edited become examples for the next drafts, so it improves without retraining.
- **Checks its own numbers.** Every amount, duration and percentage in a draft must appear in its sources. If one does not, the draft is rewritten once, and anything still unsupported is flagged to the reviewer.
- **Keeps money out of the model's hands.** Refund amounts come from the refund policy written as code, and each decision cites the article it applies. Nothing is paid until a person approves it, and refunds over $200 need a senior agent.
- **Measures itself.** Analytics in plain SQL follow each ticket from arrival to an unchanged reply, track turnaround against SLA targets, repeat contacts and refunds, and prompt changes can be A/B tested with the sample size fixed in advance. Classification and retrieval are scored on labelled test sets ([Evaluation](#evaluation)).

## A quick tour

Screenshots from the live demo. Its analytics include 30 days of seeded sample history ([Demo data](#key-technical-decisions)), so the charts have something to show.

### Review a draft, with its sources

![A drafted reply to the refund request, citing the account, the refund policy and the refund timelines, with a panel listing the 8 sources the AI was given](docs/images/draft-reply.webp)

The reply cites the customer's account, the refund policy and the refund timelines. "Sources the AI was given" opens every passage the model saw, so a claim can be checked in one click. Approve & send stays locked until the refund is decided, because the reply tells the customer what happens to their money.

### See how the queue is doing

![The analytics page for the last 30 days: 121 tickets, 6.4 hours average turnaround, 16 SLA breaches, 54.7% sent as drafted, the ticket funnel and $3,358.80 in approved refunds](docs/images/analytics.webp)

Headline numbers, the funnel and refunds for today, the last 7 or 30 days, or all time.

### Open any card for the detail

![Clicking the Average turnaround and Ticket funnel cards: each one grows into a detail sheet and closes back into its card](docs/images/analytics-details.webp)

Each card grows into a sheet with the detail behind its number: turnaround per category against its target, where the tickets that were not sent unchanged went, and which SQL file the funnel and SLA numbers come from.

### Trends, categories and cohorts

![Ticket volume per day, tickets and SLA breaches per category, SLA by category against each target, and repeat contact by weekly cohort](docs/images/analytics-charts.webp)

Ticket volume, SLA breaches per category, turnaround against each category's target, and how many customers wrote again within 7 and 30 days. Charts switch to tables with one click.

### Tune the prompts, then test them

![The Personas page: the billing and refund specialists' prompts, each with an Edit prompt button and an A/B test section](docs/images/personas.webp)

Each specialist's prompt lives in the database: edit it and the next draft uses it, no restart needed. Or A/B test a new version against it on live tickets.

<sub>Formerly SupportTriangle. Old links to the repository and the live demo still work.</sub>

---

## How it works

```
Ticket submitted
      │
      ▼
 Supervisor agent
 (Groq gpt-oss-120b)
 Classifies → billing | technical | refund | other
      │
      ├─ confidence < 0.6 → Fallback (human review)
      │
      ▼
 Few-shot retrieval
 (top-3 past approved responses for this category)
      │
      ▼
 Account tools (no LLM)
 Look up the customer by email; for billing/refund tickets run the refund rules
 → facts block [account] + a proposed refund, if one applies
      │
      ▼
 Specialist agent
 (Groq gpt-oss-120b + RAG over KB + account facts + few-shot block;
  refund timelines are added whenever a refund is proposed)
 Produces: response_text, cited_chunk_ids, confidence, suggested_action
      │
      ▼
 Groundedness check (no LLM)
 Every amount, duration and percentage in the draft must appear in the sources
 → if not: one rewrite naming the figures; anything still unsupported is flagged to the reviewer
      │
      ▼
 Human agent reviews
 Proposed refund → approve or decline first (over $200: senior agent or admin)
 Approve → sent as-is
 Edit    → modified draft sent, edit distance recorded
 Reject  → escalated for manual handling
      │
      ▼
 Approved and edited replies are kept as examples
 (the most similar ones are added to future prompts as few-shot examples)
```

---

## Project structure

```
TicketMate/
├── backend/                   # FastAPI Python backend
│   ├── main.py                # App entry point, lifespan startup, CORS
│   ├── config.py              # All constants: LLM model, SLA targets, JWT config
│   ├── db.py                  # SQLAlchemy ORM — 8 tables, on Postgres (DATABASE_URL) or a SQLite file
│   ├── experiments.py         # A/B tests of persona prompts: assignment, sample size, z-test
│   ├── auth.py                # JWT issuance/validation, role guards
│   ├── seed.py                # Idempotent seed (one instance at a time): 5 users, 3 personas, 15 open tickets; daily demo reset
│   ├── seed_history.py        # 30 days of resolved sample tickets for the analytics (templates, not the model)
│   ├── analytics.py           # TAT, SLA breach, approval rate, agent leaderboard; runs the SQL in sql/
│   ├── sql/                   # funnel, SLA by category (median), repeat-contact cohorts, refunds; Postgres versions in sql/postgres/
│   ├── graph.py               # LangGraph pipeline (supervisor → specialist/fallback)
│   ├── few_shot.py            # BM25 search over past approved replies for few-shot
│   ├── evals/                 # labelled test sets, run_eval.py, and every run's results
│   ├── tests/                 # pytest: refund rules, approve-before-send, analytics SQL, seed (SQLite, and Postgres)
│   │
│   ├── agents/
│   │   ├── supervisor.py      # Classifies ticket → category + confidence
│   │   ├── specialist.py      # Unified specialist: loads persona from DB, calls Groq
│   │   ├── tools.py           # Account lookup + refund rules (no LLM); proposes refunds for approval
│   │   ├── groundedness.py    # Checks the figures in a draft against its sources (no LLM)
│   │   └── fallback.py        # Returns escalation draft when confidence is low
│   │
│   ├── rag/
│   │   ├── ingest_kbs.py      # Chunks KB markdown files → in-memory BM25 index per category
│   │   └── retriever.py       # BM25 keyword search over a KB namespace, returns top-k chunks
│   │
│   ├── routers/
│   │   ├── auth_router.py     # POST /auth/login, GET /auth/me
│   │   ├── tickets_router.py  # Ticket CRUD + approve/edit/reject/requeue
│   │   ├── personas_router.py # GET/PUT persona prompt templates
│   │   ├── experiments_router.py # start, read and stop persona A/B tests
│   │   ├── users_router.py    # Admin user management
│   │   └── analytics_router.py# GET /analytics?window=today|week|month|all
│   │
│   ├── schemas/
│   │   ├── user.py            # User, UserCreate, UserLogin, TokenResponse
│   │   ├── ticket.py          # Ticket, TicketClassification, TicketCreateRequest
│   │   ├── persona.py         # Persona, PersonaUpdate
│   │   ├── response.py        # DraftResponse, KBCitation, DraftWithCitations
│   │   └── analytics.py       # KPIBundle, TimeSeriesPoint, CategoryBreakdown, AgentStats
│   │
│   ├── prompts/
│   │   ├── classify.txt       # System prompt for supervisor classification
│   │   └── personas/
│   │       ├── billing_default.txt
│   │       ├── technical_default.txt
│   │       └── refund_default.txt
│   │
│   ├── data/
│   │   ├── accounts.json      # Mock billing system: 15 seeded customers + 5 demo accounts, one per refund rule
│   │   ├── billing_kb/        # Markdown knowledge base files for billing
│   │   ├── technical_kb/      # Markdown knowledge base files for technical
│   │   ├── refund_kb/         # Markdown knowledge base files for refund
│   │   └── sample_tickets.json# 15 seed tickets for demo
│   │
│   ├── requirements.txt
│   └── .env                   # GROQ_API_KEY, JWT_SECRET
│
└── frontend/                  # React + Vite frontend
    ├── vite.config.js          # Dev server on :5173, proxies /api → :8000
    ├── src/
    │   ├── main.jsx            # React root
    │   ├── App.jsx             # React Router v6 routes, role-gated
    │   ├── auth.js             # localStorage token helpers
    │   ├── api.js              # Axios instance with JWT interceptor + named exports
    │   │
    │   ├── hooks/
    │   │   └── useAuth.js      # login(), logout(), current user state
    │   │
    │   ├── routes/
    │   │   ├── LoginPage.jsx   # Email/password login form
    │   │   ├── TicketsPage.jsx # Three-panel ticket triage UI
    │   │   ├── AnalyticsPage.jsx# KPI cards + charts; each card opens into a detail sheet (senior/admin only)
    │   │   ├── PersonasPage.jsx # Live persona editor (senior/admin only)
    │   │   └── UsersPage.jsx   # User management table (admin only)
    │   │
    │   ├── components/
    │   │   ├── AppLayout.jsx       # Sidebar + main content wrapper
    │   │   ├── Sidebar.jsx         # Nav links filtered by role
    │   │   ├── ProtectedRoute.jsx  # Redirects unauthenticated / unauthorized users
    │   │   ├── TicketQueue.jsx     # Scrollable ticket list with status/category badges
    │   │   ├── TicketDetail.jsx    # Full ticket info panel
    │   │   ├── DraftReviewPanel.jsx# AI draft with approve/edit/reject controls
    │   │   ├── KBCitations.jsx     # Expandable KB source citations
    │   │   ├── NewTicketModal.jsx  # Form to submit a new ticket
    │   │   ├── KPICard.jsx         # Single metric card
    │   │   ├── AnalyticsDetails.jsx# What each analytics card shows when opened
    │   │   ├── TimeSeriesChart.jsx # Recharts line chart (ticket volume)
    │   │   ├── CategoryBarChart.jsx# Recharts bar chart (category + SLA breaches)
    │   │   └── AgentLeaderboard.jsx# Table of agent performance metrics
    │   │
    │   └── ui/
    │       └── Expandable.jsx  # Card-to-sheet animation: Web Animations API with a spring easing
    └── package.json
```

---

## Database schema

Eight tables managed by SQLAlchemy, in Postgres when `DATABASE_URL` is set or a SQLite file otherwise. On Vercel the database must be Postgres: every serverless instance would otherwise keep its own SQLite copy in `/tmp`, and a ticket approved through one instance would still be waiting on the next.

| Table | Purpose |
|---|---|
| `users` | Authenticated accounts with role and assigned category |
| `tickets` | Incoming tickets with pipeline output and resolution state |
| `feedback_log` | Every agent action (approve/edit/reject) with edit distance |
| `personas` | Per-category prompt templates, editable at runtime |
| `audit_log` | Immutable trail of logins, overrides, persona edits and refund decisions |
| `account_actions` | Refunds and credits the rules proposed, with who approved or declined each and why |
| `experiments` | A/B tests of persona prompts: variant B, the planned sample size and the outcome |
| `experiment_assignments` | Which variant each ticket's draft was written with |

---

## Roles and access

| Role | Tickets | Analytics | Personas | Users |
|---|---|---|---|---|
| `specialist` | Own category only | — | — | — |
| `senior` | All categories | Read | Edit | — |
| `admin` | All categories | Read | Edit | Full CRUD |

Specialists are assigned a single category (`billing`, `technical`, or `refund`). Their ticket queue is filtered to show only tickets classified in that category plus any unclassified ones.

---

## API endpoints

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/auth/login` | — | Returns JWT token |
| GET | `/auth/me` | Any | Current user profile |
| GET | `/tickets` | specialist+ | List tickets (role-scoped) |
| POST | `/tickets` | specialist+ | Create and queue a ticket |
| GET | `/tickets/{id}` | specialist+ | Get single ticket |
| GET | `/tickets/{id}/citations` | specialist+ | KB sources used in draft |
| POST | `/tickets/{id}/approve` | specialist+ | Approve draft as-is |
| POST | `/tickets/{id}/edit` | specialist+ | Send edited draft |
| POST | `/tickets/{id}/reject` | specialist+ | Reject draft for manual handling (declines any pending refund) |
| POST | `/tickets/{id}/refund/approve` | specialist+ (senior+ over $200) | Approve the proposed refund |
| POST | `/tickets/{id}/refund/decline` | specialist+ | Decline the proposed refund, with a reason |
| POST | `/tickets/{id}/requeue` | senior+ | Re-run AI pipeline on a failed ticket |
| POST | `/tickets/requeue-errors` | senior+ | Bulk requeue all errored tickets |
| GET | `/personas` | senior+ | List all persona templates |
| GET | `/personas/{category}` | senior+ | Get one persona |
| PUT | `/personas/{category}` | senior+ | Update persona prompt (takes effect immediately) |
| GET | `/users` | admin | List users |
| POST | `/users` | admin | Create user |
| PATCH | `/users/{id}` | admin | Toggle active / change role |
| GET | `/analytics` | senior+ | KPIs, funnel, SLA by category, repeat-contact cohorts, refunds, time series, leaderboard, and how triage confidence and edit distance are spread |
| GET | `/experiments` | senior+ | A/B tests with per-variant results and the verdict |
| POST | `/experiments` | senior+ | Start an A/B test of a persona prompt (one per category) |
| POST | `/experiments/{id}/stop` | senior+ | Stop it; `promote_b` makes variant B the live prompt |
| GET | `/health` | — | Health check |

---

## Key technical decisions

**Groq + `openai/gpt-oss-120b`** — used for both classification and specialist response drafting. Two LLM calls per ticket; a 5-second inter-call delay respects the free-tier rate limit (30 RPM).

**LangGraph pipeline** — `supervisor → fetch_few_shot → account_tools → [route] → specialist/fallback → END`. State is a typed dict passed through each node. The graph is compiled once and reused.

**RAG with BM25 keyword retrieval** — knowledge base markdown files are chunked (about 300 words, 30-word overlap) and indexed in memory with BM25 (`rank-bm25`) at startup, one index per category (billing, technical, refund). The first version used ChromaDB with `sentence-transformers/all-MiniLM-L6-v2` embeddings; it was replaced by BM25 so the backend fits Vercel's serverless deployment without a vector database or an 80 MB embedding model.

**Few-shot memory** — every approved or edited response is kept in `feedback_log`. At inference time BM25 finds the 3 past tickets in the same category most similar to the new one, and their final replies are added to the specialist prompt, so the system improves from agent edits without retraining.

**Rules move money, the LLM writes words** — refund amounts are never generated by the model. `agents/tools.py` encodes the refund policy (14-day full refund, 14–30 day prorated refund, duplicate charges, overcharges after a downgrade, open chargebacks, promotional terms, outages over 24 hours) and returns a decision with the policy articles it used. The specialist is told the amount and that it is not issued yet; the reply cannot be sent until a person approves or declines the refund, and refunds over $200 need a senior agent. The rules are covered by unit tests, one per policy path.

**Figures must come from the sources** — the live demo showed why: asked about an annual-plan refund, the model wrote "typically within 2–3 business days". The real answer (5–7 business days, up to 14 for international cards) was in `refund_timelines.md`, which sat in the billing knowledge base where refund tickets never looked. Three changes: the article moved to the refund knowledge base; when a refund is proposed its timelines are retrieved even if the customer did not ask; and `agents/groundedness.py` checks every amount, duration and percentage in a draft against the text the model was given. A draft that fails gets one rewrite that names the unsupported figures; anything still unsupported is shown to the reviewer as "Check before sending". The check is plain code, so it costs nothing on drafts that pass. It catches invented figures, not real figures applied to the wrong case, and it ignores numbers written as words.

**Policy conflicts go to a person** — the knowledge base disagrees with itself in two places: annual plans 14–30 days after purchase (`refund_policy.md` says no refund, `partial_refunds.md` says prorated), and add-on packs between 10% and 50% used. The rules do not pick a side: they route the ticket to a person and name both articles, so the conflict gets fixed in the policy instead of being hidden by the model.

**A/B tests of persona prompts, planned before they start** — a senior agent can test a new prompt against the live one from the Personas page. Each new ticket in that category is drafted with A or B, chosen by a hash of the test and ticket ids (50/50, unrelated to the ticket's content, and the same if the ticket is re-run). The main metric is the share of reviewed drafts sent unchanged; edit distance is secondary and the rejection rate is a guardrail. When the test starts, `experiments.py` fixes the sample size from the category's last 30 days (or a 50% baseline) and the smallest lift worth detecting, at 80% power and 5% significance: 388 reviewed drafts per variant for 10 points from 50%. Results are shown as they come in, but the verdict (a two-proportion z-test with a 95% confidence interval) is held until both variants reach that size, because checking a p-value daily and stopping at the first significant one inflates false positives. Prompts are checked for their placeholders before they go live, in the persona editor too.

**Persona-as-config** — prompt templates live in the `personas` database table, not in files. Senior users can edit them via the UI and the next LLM call uses the updated template with no restart required.

**Background processing** — ticket AI pipeline runs in a `threading.Thread(daemon=True)` so POST `/tickets` returns immediately. The frontend polls every 8 seconds until status becomes `draft_ready`.

**JWT authentication** — tokens carry `user_id`, `role`, and `assigned_category`. Expiry is 8 hours. Role enforcement is done at the FastAPI dependency layer via `require_role()` factories.

**Analytics in plain SQL** — the funnel, SLA, cohort and refund numbers on the analytics page come from the files in `backend/sql/`, run as written, so the query a reviewer reads is the one that produced the number:

| File | Question it answers |
|---|---|
| `funnel.sql` | Of the tickets created, how many got a usable AI draft, were reviewed, and were sent unchanged? **Automation rate** = sent unchanged / created. |
| `sla_by_category.sql` | Per category: resolved tickets, median and average hours to resolve, and breaches of the target (billing 4h, technical 8h, refund 24h). Median via `ROW_NUMBER()` over each category. |
| `repeat_contact_cohorts.sql` | Customers grouped by the week of their first ticket: what share wrote again within 7 and 30 days? A high rate means first answers are not solving the problem. Uses `LEAD()` over each customer's tickets. |
| `refunds.sql` | Refunds the rules proposed, approved, declined and pending; how many needed a senior agent; amount approved; hours to decide. |

They are written for SQLite (`json_extract`, `julianday`), with Postgres versions in `backend/sql/postgres/` (`FILTER`, `EXTRACT(EPOCH ...)`) that give the same answers; both run against a hand-built database in `tests/test_analytics_sql.py`.

**Demo data** — the 15 open sample tickets are dated to the hour before the app starts and are triaged by the model when someone first opens them. So the analytics have something to show on a fresh database, `seed_history.py` adds 30 days of resolved sample tickets (`HIST-` ids): replies written from templates whose facts come from the knowledge bases, citations retrieved by BM25, and reviewers' decisions, turnaround and refunds drawn from fixed rates with a fixed random seed. None of it comes from the model, the inbox labels it as sample history, and few-shot retrieval skips it, so the live pipeline never learns from it. With a shared database the demo is wiped and reseeded at sign-in once it is a day old (`DEMO_RESET_HOURS`), so visitors' changes don't pile up.

**Edit distance** — when an agent edits a draft, 1 minus the similarity ratio (Python's `difflib.SequenceMatcher`) between the original draft and the final response is stored as a float (0.0 = no change, 1.0 = complete rewrite). This feeds into the analytics leaderboard.

---

## Evaluation

Two labelled test sets live in `backend/evals/`, and `run_eval.py` writes every run to `backend/evals/results/`.

- `tickets.jsonl`: 62 tickets written for this project and labelled against the category definitions in `prompts/classify.txt`, with the knowledge-base article that answers each. 17 are tagged as hard cases: Hinglish, several issues in one ticket, a prompt-injection attempt, very short or angry messages.
- `bitext_sample.jsonl`: 120 customer messages (30 per category) sampled from the public [Bitext customer-support dataset](https://huggingface.co/datasets/bitext/Bitext-customer-support-llm-chatbot-training-dataset) (CDLA-Sharing-1.0), with its intents mapped to our four categories. It was written by someone else, so it is the fairer test.

**Results so far (20 Dec 2026)**

| What | Test set | Result |
|---|---|---|
| Knowledge-base retrieval (BM25), right article ranked first | own, 52 answerable tickets | 79% (MRR 0.88); in the top 5: 100% |
| Keyword-rules baseline classifier, accuracy | own, 62 | 90% |
| Keyword-rules baseline classifier, accuracy | Bitext, 120 | 63% |
| LLM classifier (gpt-oss-120b) | both | not run yet |

What the numbers say:
- The own set is too easy for rules: keywords written by the same person who wrote the tickets score 90%. On independently written messages the same rules fall to 63%, mostly on paraphrases ("restitution", "rebate", "bill"). That gap is what the LLM classifier has to justify.
- Each category's knowledge base is only 8 to 12 chunks, so retrieval Hit@5 (100%) flatters; the right article ranking first 79% of the time is the honest figure.
- The one retrieval miss was structural: the refund-timing article (`refund_timelines.md`) lived in the billing knowledge base, so refund tickets asking "when will I see my money?" never retrieved it. Moving it to the refund knowledge base took that ticket from not found to rank 2 (Hit@5 98% → 100%); a few other tickets moved by one rank as the word statistics of both knowledge bases changed, and Hit@1 and MRR stayed the same.
- The first run found a crash: when two chunks tied on BM25 score, sorting compared the chunk dicts and raised `TypeError`, which silently sent 3 of the 52 routable tickets to the fallback draft. Fixed by sorting on the score alone.

---

## Quick start

### Prerequisites

- Python 3.11+
- Node.js 18+
- A free [Groq API key](https://console.groq.com)

### Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# Create .env (never commit it). JWT_SECRET must be at least 32 characters.
echo "GROQ_API_KEY=your_key_here" > .env
echo "JWT_SECRET=$(python -c 'import secrets; print(secrets.token_hex(32))')" >> .env

# Run (seeds DB and ingests KBs automatically on first start)
uvicorn main:app --port 8000 --reload
```

### Tests and evaluation

```bash
cd backend
pip install -r requirements-dev.txt
pytest                                                   # refund rules, approve-before-send, groundedness, analytics SQL, seed (no API key needed)
TEST_DATABASE_URL=postgresql://user:pass@host/scratch pytest  # the same suite on an empty, throwaway Postgres database
python -m evals.run_eval retrieval                       # BM25 retrieval quality (no API key needed)
python -m evals.run_eval classify --classifier keywords  # rules baseline (no API key needed)
python -m evals.run_eval classify --set bitext           # the LLM classifier on the independent test set
```

To try every refund path in the UI, create a ticket from one of the demo customers in `backend/data/accounts.json`: `demo.annual@example.com` (policy conflict), `demo.addon@example.com` (policy conflict), `demo.chargeback@example.com` (no refund while a chargeback is open), `demo.promo@example.com` (promotional terms), `demo.outage@example.com` (service credit after an outage).

### Frontend

```bash
cd frontend
npm install
npm run dev
# Opens at http://localhost:5173
```

The Vite dev server proxies `/api/*` to `http://localhost:8000` so no CORS configuration is needed during development.

### Demo accounts (seeded automatically)

| Email | Password | Role | Category |
|---|---|---|---|
| admin@ticketmate.demo | admin123 | admin | — |
| senior@ticketmate.demo | senior123 | senior | — |
| billing@ticketmate.demo | billing123 | specialist | billing |
| technical@ticketmate.demo | technical123 | specialist | technical |
| refund@ticketmate.demo | refund123 | specialist | refund |

---

## Configuration reference

All values are in [backend/config.py](backend/config.py).

| Variable | Default | Description |
|---|---|---|
| `LLM_MODEL` | `openai/gpt-oss-120b` | Groq model for classification and drafting (env var). Groq retired `llama-3.3-70b-versatile` on 16 Aug 2026 |
| `LLM_TEMPERATURE` | `0.2` | Lower = more deterministic responses |
| `RETRIEVAL_TOP_K` | `5` | KB chunks injected into each specialist prompt |
| `FEW_SHOT_TOP_K` | `3` | Past approved examples injected into each specialist prompt |
| `CLASSIFICATION_MIN_CONFIDENCE` | `0.6` | Below this threshold the ticket goes to fallback |
| `SLA_TARGETS_HOURS` | billing: 4h, technical: 8h, refund: 24h | SLA breach threshold per category |
| `JWT_EXPIRY_MINUTES` | `480` (8 hours) | JWT token lifetime |
| `GROQ_INTER_CALL_DELAY_SEC` | `5` | Pause between LLM calls to respect free-tier rate limit |
| `DATABASE_URL` | unset (SQLite) | Postgres connection string, shared by every instance. Required on Vercel (`POSTGRES_URL` is read too) |
| `SEED_HISTORY` | `1` | Seed 30 days of resolved sample tickets for the analytics; `0` to skip |
| `DEMO_RESET_HOURS` | `24` on Vercel with Postgres, else `0` | Wipe and reseed the demo at sign-in once the data is this old; `0` never |

### Deploying on Vercel

Set `GROQ_API_KEY`, `JWT_SECRET` and `DATABASE_URL` in the project's environment variables. A free Neon database from the project's **Storage** tab sets `DATABASE_URL` itself. `/health` reports `"database": "postgres"` once it is in use.
