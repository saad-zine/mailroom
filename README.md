<p align="center">
  <img src="assets/mailroom-banner.svg" alt="mailroom" width="519" />
</p>

<p align="center">
  <img src="assets/mailroom-logo-transparent.png" alt="Mailroom" width="120" />
</p>

<h1 align="center">Mailroom</h1>

<p align="center"><strong>The inbox that answers itself — with a human in the loop.</strong></p>

![Mailroom — intro](assets/mailroom-intro.gif)

**Mailroom is an AI email copilot for customer support teams.** It watches a Gmail inbox — or takes a pasted email — categorizes every incoming message, answers product questions with RAG over the team's own documents, drafts replies, has a proofreader agent check each draft — and puts every draft in a human approval queue. Nothing is ever sent without a human saying yes.

## What it does

- **Inbox monitoring** — Mailroom watches a connected inbox (Composio's new-mail trigger for hosted accounts; Gmail polling/push for a self-host) and processes each message through the agent workflow. No Gmail yet? **Add email** pastes a customer message into the same queue.
- **Categorization** — every email is classified as a product enquiry, a customer complaint, customer feedback, or unrelated. Unrelated mail is skipped, never answered.
- **RAG answers** — for product questions, the agent designs retrieval queries, pulls answers from the team's knowledge base (their own documents), and grounds the draft in what the docs actually say.
- **Drafting + proofreading** — a writer agent drafts the reply; a proofreader agent checks tone, clarity, and factual grounding, and sends the draft back for a rewrite (up to 3 trials) if it isn't good enough.
- **The approval gate** — every draft lands in a queue where a human approves, edits, or rejects it. Approving in live mode creates the Gmail draft; rejecting blocks that draft forever — a rejected draft can never be sent. This is the whole point: the AI does the work, the human stays in charge.
- **Knowledge base** — upload the team's documents (`.txt`, `.md`), re-index, and the RAG answers update. In demo mode it is seeded with a small shop's documents (delivery, returns, products, payment, care, contact); a live workspace starts empty and only shows what the user uploads.
- **Dashboard** — drafts pending, approval rate, knowledge size, the review queue, and recent activity, plus the full email history.

## How it works

One LangGraph workflow, nine nodes:

```
load inbox → check empty → categorize → ┬ product enquiry → RAG queries → retrieve → writer
                                        └ complaint / feedback → writer
writer → proofreader → sendable? → queue for human approval (or rewrite, max 3 trials)
```

- **State** is a typed `GraphState` (emails, current email, category, draft, RAG queries, retrieved docs, writer messages, sendable flag, trials).
- **Durability** — local/self-host runs use a `SqliteSaver` checkpointer, one thread per run, so the graph state can be inspected afterwards. On Vercel the checkpointer lives in `/tmp` for the invocation; the database is the durable record.
- **The graph never sends anything.** Its "send" node only marks a draft ready; the draft is persisted to the approval queue, and a Gmail draft is created only when a human approves it (live mode).
- **Live by default, demo only on request.** Mailroom runs the real workflow out of the box: Groq LLM agents, real Gmail, and real RAG (local/self-host can use the Chroma vector store with Gemini embeddings; the serverless bundle uses the keyword retriever over the real knowledge base). It needs a `GROQ_API_KEY` — without one the app starts but refuses to run, and tells you exactly what to set. Nothing is faked. Set `MAILROOM_MODE=mock` only if you explicitly want the demo: a seeded fake inbox (8 realistic support emails across all 4 categories, French/English), a rule-based categorizer, and template drafts. All demo data is labelled as such in the API and the UI.

## Run it locally

```bash
# Backend (Python 3.12)
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # then set GROQ_API_KEY — free at console.groq.com
uvicorn app.main:app --port 8000
# API docs: http://localhost:8000/docs

# Frontend (Node 20+)
cd ../frontend
npm install
npm run dev            # http://localhost:5173
```

Try it: set `GROQ_API_KEY` in `backend/.env`, upload a `.txt` file in the **Knowledge base**, then click **Add email** on Review and paste a customer message — it joins the queue and the real workflow drafts a reply from your documents. With Gmail connected in Settings, new mail arrives automatically; **Process queue** drains anything waiting. Then approve one draft, reject another with a reason, and see the decided states stick.

Public intake without Google scopes: forward a customer email to
`<token>@INBOUND_DOMAIN` (shown in Settings) and it enters the same queue.
The endpoint is `POST /api/inbound/email` with an `X-Inbound-Secret` header; a
free Cloudflare Email Worker can post to it. See `PRODUCTION_SETUP.md` for the
contract.

To connect a real Gmail inbox (self-host/personal only), supply a
`credentials.json` for a Google Cloud project with the Gmail API enabled (see
`backend/.env.example`); Mailroom only ever reads mail and creates drafts — it
never sends without approval. Set `GOOGLE_API_KEY` as well for Gemini
embeddings (vector RAG); without it, RAG uses the keyword retriever over your
real knowledge base.

Want the demo instead? Set `MAILROOM_MODE=mock` in `backend/.env` — that seeds the fake inbox and runs the rule-based demo. It is opt-in only, never the default.

## Deploy on Vercel (free)

Everything is configured for Vercel — static frontend, Python serverless API, a Supabase Postgres database, and a daily cron that polls the inbox. The deploy itself is a 2-minute import; it cannot be done from this repo alone because it needs a Vercel account (and a free Supabase project).

How it works on serverless, honestly: a Vercel function has no persistent process, so runs do **not** use a background thread (one would be frozen mid-run when the response returns). Instead each run executes **synchronously inside the invocation** — the cron (or your Process queue click) waits for the workflow to finish — and the database lives on Supabase, not on the ephemeral filesystem. With Fluid compute a Hobby function gets up to 300 seconds; a run processes at most 10 emails and stops at 20,000 Groq tokens (about three to five live emails), so one click cannot burn a free day's allowance.

1. Create a free project at [supabase.com](https://supabase.com). Copy the **Transaction pooler** connection string (Connect → Transaction pooler, port 6543). Do not use the direct connection: it is IPv6-only without the paid IPv4 add-on, so serverless functions cannot reach it. The app disables prepared statements for `:6543`, as transaction pooling requires.
2. In **Authentication → URL Configuration**, set the Site URL to your deployment and add `https://<your-domain>/app` to the redirect allow-list (Google sign-in returns there). Enable the Google provider under **Authentication → Providers** if you want one-click sign-in.
3. Push this repo to GitHub, then in the [Vercel dashboard](https://vercel.com/new): **Add New → Project → Import** the repo.
4. Leave the **Root Directory** at the repo root. Vercel reads `vercel.json`: it builds the frontend (`frontend/dist`) and serves the API from `api/index.py`.
5. Set these environment variables in the project settings:
   - `GROQ_API_KEY` (**required** — the live workflow needs it; without it the app refuses to run and tells you so)
   - `DATABASE_URL` (**required on Vercel** — your Supabase transaction pooler URI, port 6543; without it the database resets on every cold start)
   - `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (**required for accounts** — the backend verifies Supabase tokens and the frontend signs users in)
   - `APP_URL=https://<your-domain>` (**required** — Composio and Gmail callbacks return here)
   - `COMPOSIO_API_KEY` (**required for hosted Gmail** — see below)
   - `COMPOSIO_WEBHOOK_SECRET` (set after registering the webhook, below)
   - `CRON_SECRET` (a long random string; Vercel sends it to the cron endpoints)
   - `MAILROOM_TOKEN_KEY` (Fernet key for the legacy self-host Gmail path; generate with the command in `PRODUCTION_SETUP.md`)
   - `MAILROOM_MODE=live` (default; set `mock` only for the explicit demo)
   - `GOOGLE_API_KEY` (optional; there is no Chroma store in the serverless bundle, so production uses keyword retrieval over the real KB regardless)
6. Deploy. `vercel.json` schedules two jobs: `/api/cron/poll` at 09:00 UTC and `/api/cron/renew-watches` at 09:30 UTC. **Process queue** in Review runs a synchronous sweep on demand.

**Gmail on Vercel.** Hosted users connect Gmail from **Settings → Gmail**: the browser goes to Composio's managed OAuth consent, and new mail arrives through the signed `/api/webhooks/composio` webhook. Message content passes through Composio; this server never stores a Google refresh token, and Drafts are still created only after a human approves. After the first deploy, register the webhook once:

```bash
python backend/scripts/setup_composio_webhook.py https://<your-domain>
```

Store the printed secret as `COMPOSIO_WEBHOOK_SECRET` and redeploy. The legacy `credentials.json` / `token.json` path is self-host/personal use only; it is not needed for hosted accounts.

Free-tier notes: the Hobby plan allows two cron jobs, once per day each, firing anywhere within the scheduled hour, with no retry on failure — more frequent polling needs Pro (or a free external cron pinging `/api/cron/poll`). Runs are synchronous inside a 300-second function limit, processing at most 10 emails per run. Supabase's built-in auth mailer is limited and cannot be renamed; add SMTP before inviting users, or confirm them manually in the dashboard.

## Environment variables

See `backend/.env.example` for the full list. The important ones:

| Variable | Purpose | Required |
|---|---|---|
| `GROQ_API_KEY` | Groq (gpt-oss-20b) for the live workflow | **Yes** — without it the app refuses to run |
| `DATABASE_URL` | Supabase **transaction pooler** URI (port 6543) — SQLite locally when unset | **Yes on Vercel** — without it the database resets on cold start |
| `SUPABASE_URL` / `SUPABASE_ANON_KEY` | Token verification and the frontend's Supabase client | **Yes for hosted accounts** |
| `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` | Build-time Supabase config for the frontend | **Yes for hosted accounts** |
| `APP_URL` | Public deployment URL used by Composio/Gmail callbacks | **Yes on Vercel** |
| `COMPOSIO_API_KEY` | Managed Gmail OAuth + new-mail triggers | **Yes for hosted Gmail** |
| `COMPOSIO_WEBHOOK_SECRET` | Verifies `/api/webhooks/composio` | **Yes for hosted Gmail** |
| `CRON_SECRET` | Bearer secret for the Vercel cron endpoints | **Yes on Vercel** |
| `MAILROOM_TOKEN_KEY` | Fernet key for legacy self-host Gmail refresh tokens | Only for the legacy Gmail path |
| `GOOGLE_API_KEY` | Gemini embeddings for vector RAG | No — keyword retrieval over the real KB is used |
| `MAILROOM_MODE` | `live` (default) or `mock` (explicit demo only) | No |
| `MAILROOM_DB_PATH` | SQLite file location (local dev only) | No (default `backend/mailroom.db`) |
| `GMAIL_CREDENTIALS_PATH` | Path to a Google OAuth `credentials.json` (self-host only) | No — Gmail stays disconnected without it |
| `GMAIL_CREDENTIALS_JSON` / `GMAIL_TOKEN_JSON` | Legacy Gmail OAuth file contents, base64 or raw JSON (self-host only) | No |

Never commit a `.env`, a `credentials.json`, or a `token.json`. They are gitignored.

## API

Full contract in the OpenAPI docs at `/docs` when the backend runs. Highlights:

| Endpoint | What it does |
|---|---|
| `GET /health` | Status, mode (mock/live), provider, Gmail connection |
| `GET /api/emails` | Inbox, filterable by category and status |
| `POST /api/emails` | Add a pasted email to the queue (stored with `source=paste`) |
| `POST /api/runs` | Start a poll/process run (runs synchronously inside the request, max 10 emails / 20k tokens) |
| `GET /api/runs/{id}` | Run status + per-node steps |
| `GET /api/drafts` | The approval queue (`?status=pending`) |
| `POST /api/drafts/{id}/approve` | Approve (creates the Gmail draft in live mode); second decision → 409 |
| `POST /api/drafts/{id}/reject` | Reject with a reason; a rejected draft can never be approved |
| `GET/POST /api/kb` | Knowledge-base docs + upload (`.txt`, `.md`) |
| `POST /api/kb/reindex` | Rebuild this workspace's index from its stored documents |
| `GET /api/stats` | Volume by category, pending drafts, approval rate |
| `GET /api/cron/poll` | Cron entry point (same as starting a run) |

## Tests

```bash
cd backend && .venv/bin/python -m pytest tests/ -q
# 46 passed: categorize routing, mock run end to end, approval rules
# (second approve 409, rejected can never be approved), KB upload +
# retrieval + delete + workspace-isolated re-index, draft edit, health,
# stats, paste intake, forward intake, Composio webhook signatures and
# scope handling, and live-mode honesty (no key -> 503, no fake mail).
```

## Auth email branding (free)

Supabase’s built-in mailer always shows **“Supabase Auth”**, only delivers to
addresses in your Supabase organisation, and allows 2 emails/hour. It cannot be
renamed. To show your own name, add a free SMTP provider (Resend 3,000/month,
Brevo 300/day, Mailjet 6,000/month) under Authentication → Emails → SMTP
Settings: the **Sender name** and **Sender email** live there, not in this repo.
A custom domain is required for any free provider to send to strangers; without
one, test with your team addresses or turn confirmation off for a closed pilot.
See `PRODUCTION_SETUP.md` for the table and the trade-offs.

## Honest limitations

<p align="center">
  <img src="assets/bloub-nuage-blase-rouge-anime.svg" alt="Bloub, unimpressed" width="120" />
</p>

- **Gmail OAuth is the real-world wall.** The Gmail API scope Mailroom needs (`gmail.modify`) is a sensitive OAuth scope. In Google's testing mode it works for up to 100 test users with weekly re-authorization — fine for a demo and for your own inbox. A true multi-user product for strangers needs Google's OAuth verification, which is a slow review process. Mailroom does not hide this.
- **Live mode is verified end to end (2026-12-06).** With a real Groq key, a pasted customer email went through the UI: categorize (product_enquiry), retrieval over the uploaded KB, writer draft, proofreader check, draft queued and approved. One email costs **3.5k–6.5k tokens and 4–6 Groq calls** (measured with `backend/scripts/measure_live.py`). The model is `openai/gpt-oss-20b`, using Groq's strict JSON-schema structured output after the tool-calling path intermittently mangled tool names. Without a Google key, RAG uses the keyword retriever over the real KB instead of the Chroma vector store. Gmail is optional: pasted mail needs no Google scopes.
- **No auth, no multi-tenancy.** Anyone who can reach the backend can read the inbox and approve drafts. Do not expose it publicly without adding authentication.
- **Postgres on Supabase, SQLite locally.** Local runs persist in `backend/mailroom.db`; on Vercel the database is Supabase Postgres (`DATABASE_URL`) — it survives cold starts. The storage layer is isolated in `backend/app/db.py`, which translates the app's SQLite-style SQL to Postgres transparently; if `DATABASE_URL` is unset the app falls back to SQLite.
- **Vercel Hobby limits.** One cron per day (fires anywhere within the scheduled hour, no retry on failure), 300-second function limit, runs are synchronous — the inbox poll is a cron-triggered job, not a daemon, and each run processes at most 10 emails or 20k tokens.
- **The demo data is synthetic.** The seeded inbox (demo mode only) and the demo knowledge base (`backend/demo_kb/`) are fictional — Maison Nour, a home-goods shop in Casablanca. The categorizer and drafts in demo mode are rule-based, not LLM output. Live workspaces start with an empty KB and only see documents the user uploads.

## License

MIT — see [LICENSE](LICENSE).
