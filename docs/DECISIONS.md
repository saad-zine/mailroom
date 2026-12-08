# Decision log

One entry per decision, newest last. Format: date, decision, why, and what we
gave up. If a decision is reversed, add a new entry — never edit history.

---

### 2026-12-01 — Hero video rendered with Remotion, embedded on the landing page
**Decision:** 15 s 1920×1200 composition (`video/`) recreating the Review screen
from React components with the app's design tokens; shipped as WebM (VP8) +
MP4 + poster, embedded under the hero buttons with a reduced-motion fallback.
**Why:** shows the real product instead of stock b-roll, and stays honest — the
loop only demonstrates features that exist (list, draft, sources, edit,
approve).
**Given up:** file size (3.4 MB of media in `public/`), and Safari support for
VP8/WebM is weaker than H.264, which is why both are shipped.

### 2026-12-01 — Favicon rebuilt from the real logo path
**Decision:** replaced the hand-drawn `mailroom-mark.svg` with
`mailroom-favicon.svg`, generated from the actual logo path on the `#0a0a0a`
tile; renamed the file so browsers' sticky favicon caches don't serve the old
mark.
**Given up:** nothing. Renaming is the workaround, not the fix — revisit if the
tab icon ever needs per-page variants.

### 2026-12-02 — CI with GitHub Actions
**Decision:** one workflow, two jobs (backend `pytest` in mock mode, frontend
`lint` + `build`), running on push to `main` and on PRs.
**Why:** the roadmap's handoff rules require tests with every PR; an unchecked
promise is decoration. CI also gates the deploy step that follows.
**Given up:** ~3–4 min of runner time per push (pip is heavy), and lint
warnings stay warnings until the 3 pre-existing `set-state-in-effect` cases are
fixed in their own commit.

### 2026-12-02 — Deploy target: Vercel now, Cloud Run when money changes hands
**Decision:** host the free demo on Vercel (frontend + serverless API via
`vercel.json`). Move the backend to Cloud Run before charging anyone.
**Why:** the roadmap's verified constraints say Vercel Hobby is *non-commercial
personal use only*. A free portfolio demo qualifies; a paid product does not.
**Given up:** one deploy config now, two later. The move is scheduled, not
avoided — when it happens, this entry gets a successor.

### 2026-12-04 — Demo login gated to dev builds only
**Decision:** `signInDemo()` now runs only when `import.meta.env.DEV` is true;
a production build without Supabase configured shows "Authentication is not
configured." instead of signing anyone in. The "Demo mode." caption is
dev-only too.
**Why:** the roadmap's Phase 0 requires that nothing in the UI claims something
that doesn't exist. A production login that accepts any credentials is exactly
that claim.
**Given up:** a deployed demo you can click into without setting up Supabase.
That comes back in Phase 1 with real auth — which is the point.

### 2026-12-05 — Naming: pending, leaning "Observer"
**Decision:** not final. The candidate is **Observer** — a plain text wordmark,
designed in-house, no icon. Working name stays **Mailroom** until the rebrand
actually starts.
**Constraints found:** every checked domain variant is taken — observer.com,
observer.ai, observer.app, getobserver.com, useobserver.com, observerhq.com
(DNS-checked 2026-12-05). If "Observer" is confirmed, the domain needs a
different TLD or a modifier, or the name needs one more pass.
**Given up:** nothing yet; rebrand work stays blocked on the backend working
first, per the agreed order.

### 2026-12-06 — AMD Radeon Token Factory evaluated, not adopted for v1
**Decision:** stay on Groq for v1. Keep the LLM client provider-agnostic
(OpenAI-compatible base URL, model and key from env) so AMD can be adopted
later by changing environment variables only.
**Why:** Token Factory is China-site only; its terms describe a free
trial/development service, not production; published quota figures conflict;
and email content would leave to a China-hosted service. None of these are
acceptable defaults for an inbox product, even a free pilot. Groq's limits are
documented and it is already the roadmap's assumption.
**Given up:** a larger free daily allowance. Revisit only if Groq's 200k
tokens/day is still the binding constraint after BYOK lands.

### 2026-12-06 — V1 capacity policy: shared key for demos, BYOK per pilot user
**Decision:** the shared free Groq key is a demo allocation: ~10-30 emails/day,
processed sequentially (roughly one email per minute at 8k TPM). Pilot users
bring their own Groq key (Phase 3 BYOK), so each carries their own daily cap.
**Why:** one email triggers 3-4 model calls (~5-8k tokens; up to ~8 calls with
rewrites), so the 200k tokens/day cap binds long before the 1k requests/day
cap. Ten concurrent users would also exhaust the 8k TPM allowance.
**Given up:** a shared-key multi-user pilot. Per-user keys are the pilot's
shape anyway (3-5 businesses), so this costs nothing real.

### 2026-12-06 — Supersedes the entry above: no BYOK in v1
**Decision:** BYOK is not part of v1, for anyone. The operator owns the model
key; every workspace gets a daily email cap and a queue that pauses when the
cap is reached. The shared free key stays a demo allocation only. BYOK can
return later as a self-host option, never as the pilot's onboarding step.
**Why:** the previous entry was wrong about the customer. A shop owner in
Casablanca will not create a Groq account, copy an API key and paste it into a
settings page to answer email — that is a developer workflow sold as a
product feature. BYOK also moves the exact failure the product exists to
prevent (a 429 mid-inbox) onto the least technical person in the chain. The
roadmap's §3 "managed inference is out of scope for v1" is hereby a conscious
deviation, recorded rather than quietly ignored: managed inference is the v1
default.
**Given up:** the free ride on other people's quotas. At ~5-8k tokens per
email, one free 200k TPD key serves roughly 25-40 emails/day *in total* —
enough for the demo and one small pilot shop, not five. Above that the
operator pays Groq directly (pilot volume is single-digit dollars per month at
current gpt-oss-20b pricing; re-check the price page before promising it).
Per-workspace caps (start: 30 emails/day, sequential processing) keep the bill
predictable and turn a quota wall into a visible "queue paused" state instead
of a 429.

### 2026-12-06 — First live run measured: 3.5–6.5k tokens per email
**Decision:** size the v1 cap on measurement, not estimates: **20 emails per
workspace per day**, with a global 30/day guard on the free key (enforcement
lands with Phase 3 metering; until then a run stops at 20k tokens, roughly
three worst-case emails, and leaves the rest queued). One live email costs
**3.5k–6.5k tokens, 4–6 Groq calls, 6–9 seconds**:
- clean first pass: 3,461 tokens / 4 calls / 6.4 s;
- one proofreader rewrite: 6,505 tokens / 6 calls / 8.7 s;
- per call: categorize ~485, RAG queries ~610–660, writer 1.0–2.0k,
  proofreader ~1.0k; a rewrite adds ~3k.
**Why:** one free 200k TPD key therefore serves ~30 worst-case or ~40 typical
emails per day *in total*. Two runs in the same minute (10k tokens) did not hit
a 429, so the roadmap's 8k TPM line did not bind in practice — treat it as
unverified, not as headroom. `scripts/measure_live.py` reruns the measurement
against a throwaway DB.
**Given up:** claiming a 10-email batch is safe on the free key. It is 35–65k
tokens — a third of the daily allowance in one click. The cap stays 10, but the
20k token budget stops the run first.

### 2026-12-06 — Structured output: JSON schema with strict decoding, not tool calls
**Decision:** all four LLM chains use
`with_structured_output(..., method="json_schema", strict=True)`.
**Why:** a live run failed with `Unknown tool type:
'functions.ProofReaderOutput'` — Groq's tool-calling path intermittently
prefixes the tool name and the parser rejects it. Best-effort JSON schema then
made gpt-oss-20b echo the schema itself instead of an instance. Strict mode
uses constrained decoding (supported for gpt-oss-20b/120b) and passed 3/3
targeted runs plus two full workflow runs.
**Given up:** provider portability — strict mode is a Groq feature. Revisit
when the provider-agnostic LLM client work starts.

### 2026-12-06 — Paste intake before Gmail
**Decision:** add `POST /api/emails` and an "Add email" dialog on Review.
Pasted mail is stored with `source='paste'` and processed by the same workflow.
**Why:** live mode had no honest way to receive an email without Gmail
restricted scopes (verification + CASA). Paste works for any mailbox, needs no
Google review, and makes the live backend testable today. It is the first slice
of Phase 2; the signed inbound webhook comes next.
**Given up:** attachments, HTML bodies and thread grouping for now. A pasted
email is a single message and is labelled as such in the database.

### 2026-12-07 — Supabase signup verified; email is the confirmation wall
**Decision:** keep Supabase email/password signup and its default email
confirmation on. Do not downgrade to a fake session. The login screen says when
the account needs confirming, and a deployment without `SUPABASE_URL` on the
backend refuses a bearer token instead of sharing the `local` workspace.
**Why:** verified against a real free project (`lxbhsmbkktaanhcbnlnk`) through
the transaction pooler: signup, login, empty workspace, KB upload, a real Groq
draft (4 calls, 3,408 tokens), approval, and two-user isolation (second user:
0 emails, 0 drafts, 0 KB docs, cross-workspace ids 404). RLS is enabled with
`tenant_isolation` on all 11 tables.
**Given up:** the built-in Supabase mailer is rate-limited on a fresh project
(429 `over_email_send_rate_limit`), so a new user cannot confirm by email until
a custom SMTP provider is configured. It also always sends as “Supabase Auth”;
the sender name/address are Supabase SMTP settings, not app code. A free custom
domain is effectively required (Resend 3,000/month, Brevo 300/day, Mailjet
6,000/month). Until then an operator confirms users in the dashboard, or turns
confirmation off for a pilot. Both are honest and visible; neither is assumed in
the UI. The test users from the E2E must be deleted, and the secret key pasted
during setup must be rotated.

### 2026-12-08 — Gmail via Composio managed OAuth; Supabase-style interface
**Decision:** hosted Gmail uses Composio's managed OAuth app instead of our own
Google client. `backend/app/composio_client.py` issues a Connect Link
(`GET /api/composio/connect`), re-reads the account from Composio rather than
trusting the callback query string (`POST /api/composio/verify`), starts a
`GMAIL_NEW_GMAIL_MESSAGE` trigger, and creates the reply with
`GMAIL_CREATE_EMAIL_DRAFT` on approval. New mail arrives at
`POST /api/webhooks/composio`, verified by HMAC-SHA256 over
`{webhook-id}.{webhook-timestamp}.{rawBody}` with a 300 s replay window, deduped
on `provider_message_id`, stored with `source='gmail'`, and run through the same
workflow as paste and forward. We persist only the workspace-to-connected-account
mapping, so this server never holds a Google refresh token and never needs Google
verification or CASA.
**Why:** verified 2026-12-08 against the live API. A managed Gmail auth config was
created and is enabled; a real Connect Link was issued and the attempt persisted
as `INITIATED`; the account was re-read from Composio; the workspace mapping
resolved back correctly. The Gmail toolkit advertises OAUTH2, managed auth and 2
triggers, and `GMAIL_NEW_GMAIL_MESSAGE` delivers by webhook on managed auth, so
there is no Pub/Sub to configure. Free Hobby plan: 100k tool calls per month, of
which 20k may use managed OAuth (`https://composio.dev/pricing/platform`). The
granted scope is `https://mail.google.com/` plus profile and contacts, fixed by
Composio, not chosen by us.
**Given up:** the consent screen says "Composio", not this product, until we
register our own OAuth app and pass verification; Google API quota is shared with
other Composio customers; and message content passes through Composio, so any
privacy copy must say the grant is held there rather than only on our server. The
Composio key is in `backend/.env` (gitignored). Supabase Auth and RLS are
untouched: they still sign users in and isolate workspaces.

### 2026-12-08 — Interface follows the Supabase dashboard; azure accent
**Decision:** the app shell is modelled on the Supabase dashboard: a single left
rail with 16 px labelled icons, uppercase micro-labels above values, 1 px rules,
ruled panels instead of cards, and a centred 760 px content column. Azure
(`#3ba7ff`) is the only accent, beside white, black and grey. The mark is an
envelope-derived "M" (`components/Logo.tsx`) drawn here, not Supabase's logo.
**Why:** the previous layout left the detail pane surrounded by dead space; the
dashboard pattern is denser and is the surface customers already know. Only
patterns for screens we actually ship (Review, Knowledge, Activity, Settings)
were copied — no service tiles or promotional blocks.
**Given up:** the landing page keeps its own type and spacing, so the marketing
surface and the tool now share tokens but not layout.
