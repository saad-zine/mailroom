# Mailroom — production setup (Vercel + Supabase + Composio)

This is the configuration for the hosted, multi-user product. Local development
and the demo (`MAILROOM_MODE=mock`) still work with none of these variables set.

## 1. Supabase

1. Create a project. Enable **Email** auth (or whichever provider you want) in
   Authentication → Providers. Get the project URL and anon key.
2. In **Authentication → URL Configuration**, set the **Site URL** to
   `https://<your-domain>` and add `https://<your-domain>/app` to the
   **Redirect URLs** allow-list. Google sign-in returns to `/app`; without
   this entry Supabase refuses the redirect.
3. Copy the **Transaction pooler** connection string (Connect → Transaction
   pooler), not the direct connection. It uses port **6543** and the username
   `postgres.<project-ref>`; the direct host is IPv6-only unless the project
   buys the IPv4 add-on, so it fails from Vercel/Lambda. The app detects `:6543`
   and disables prepared statements, which transaction pooling does not support.
4. Run the schema migration once (the app also adds columns idempotently at
   startup): `python -c "from app.db import init_db; init_db()"` from `backend/`
   with `DATABASE_URL` set. Migrations can also use the direct/session string;
   runtime must use the transaction pooler.
5. Set:

| Variable | Where | Purpose |
|---|---|---|
| `DATABASE_URL` | Vercel + backend | Supabase **transaction pooler** URI (port 6543). Required on Vercel. |
| `SUPABASE_URL` | Vercel | Used to verify access tokens via JWKS. Required whenever the frontend has `VITE_SUPABASE_URL`. |
| `SUPABASE_ANON_KEY` / `VITE_SUPABASE_ANON_KEY` | Vercel | Publishable key for the frontend Supabase client. |
| `SUPABASE_JWT_SECRET` | Vercel (legacy only) | Only if your project uses HS256 JWTs. New projects use JWKS/ES256. |
| `MAILROOM_AUTH` | Vercel (optional) | `off` only for a single-user self-host; otherwise leave unset. |
| `VITE_SUPABASE_URL` | Vercel | Frontend auth. |
| `VITE_SUPABASE_ANON_KEY` | Vercel | Frontend auth. |
| `APP_URL` | Vercel | Public origin; Composio/Gmail callbacks return here. |
| `CRON_SECRET` | Vercel | Bearer secret for `/api/cron/*`; without it those routes return 503 on Vercel. |

The authenticated user's Supabase `sub` is the workspace id. Every row in
`emails`, `drafts`, `decisions`, `kb_*`, `runs`, and `run_steps` is scoped to it
in every API query. On startup against Postgres with `SUPABASE_URL` set, the app
also enables Row Level Security and creates a `tenant_isolation` policy on all
tenant tables using `auth.uid()::text = workspace_id`. Keep RLS enabled in the
Supabase dashboard — direct anon access must never bypass the app's scoping.

**Auth email is branded through SMTP, not through the app.** The built-in
Supabase mailer always sends as “Supabase Auth”, only delivers to addresses in
your Supabase organisation, and allows 2 emails per hour. It cannot be renamed.
To send “Your App <no-reply@yourdomain.com>”, add a custom SMTP provider; the
sender name and address are settings in Supabase (Authentication → Emails →
SMTP Settings), not in this codebase. Every provider below still uses Supabase’s
templates, so edit the subject/body there too.

| Option | Free allowance | Catch |
|---|---|---|
| **Resend** (recommended) | 3,000/month, 100/day, 3 domains | Needs a verified domain; no card documented |
| Brevo | 300/day | Account approval; “Sent with Brevo” footer |
| Mailjet | 6,000/month, 200/day | Mailjet logo on free emails |
| Postmark | 100/month | Developer plan, no card |
| Gmail SMTP | 500/day | Needs app password; sends from your Gmail address |

A custom domain is effectively required: free providers only send from a domain
you verify, and verification means adding DNS records at your registrar. Without
a domain, use the Supabase built-in sender to test with your own team addresses,
or turn **Confirm email** off for a closed pilot and accept that anyone can
claim any address.

The app never fakes a confirmed session. The signup response with no session is
shown as “Check your email to confirm the account.”

Verified 2026-12-07 on a free project through the transaction pooler: signup,
login, empty workspace, KB upload, real Groq draft (4 calls / 3,408 tokens),
approval, and two-user isolation. All 11 tables report `RLS: true` with a
`tenant_isolation` policy.

## 2a. Hosted Gmail via Composio (recommended)

Hosted accounts never use Google Cloud OAuth directly. Composio's managed
Gmail app holds the grant, so this deployment stores no Google refresh token
and does not need Google verification or a CASA assessment.

1. Create a project at [dashboard.composio.dev](https://dashboard.composio.dev)
   and copy its API key. The free Hobby plan allows 100k tool calls/month, of
   which 20k may use managed OAuth (verified 2026-12-07).
2. Under **Auth Configs**, enable the managed **Gmail** config. To pin your own
   OAuth app instead, set `COMPOSIO_GMAIL_AUTH_CONFIG_ID` to that config's id;
   otherwise leave it empty.
3. Set `COMPOSIO_API_KEY` and `APP_URL=https://<your-domain>` on Vercel, then
   deploy.
4. Register the webhook **once per Composio project** (the script creates or
   updates the single subscription):

   ```bash
   python backend/scripts/setup_composio_webhook.py https://<your-domain>
   ```

   It prints the signing secret once. Store it as `COMPOSIO_WEBHOOK_SECRET` on
   Vercel and redeploy. The endpoint is `POST /api/webhooks/composio`;
   deliveries are verified with HMAC-SHA256 over
   `{webhook-id}.{webhook-timestamp}.{rawBody}` with a 300-second replay
   window.
5. In the app, **Settings → Gmail → Connect Gmail** opens Composio's consent
   screen. The granted scope is `https://mail.google.com/` plus profile and
   contacts, fixed by Composio. After consent, the app starts the
   `GMAIL_NEW_GMAIL_MESSAGE` trigger and re-reads the connected account from
   Composio instead of trusting the callback query string.
6. Send a test message to the connected inbox; it should appear in Review as a
   pending draft within a minute. Approve it to create a Gmail draft.

**Honest limits:** the Google consent screen says “Composio”, not this product;
message content passes through Composio; Google API quota is shared with other
Composio customers; and the grant is held by Composio, not this server. Say so
in any privacy copy.

## 2b. Self-host Gmail (Google Cloud / Pub/Sub)

1. Create a Google Cloud project, enable the **Gmail API** and **Pub/Sub API**.
2. OAuth consent screen: add scopes `gmail.readonly`, `gmail.modify`, `openid`,
   `email`. `gmail.modify` is a restricted scope — public use requires Google
   verification. Testing mode limits you to 100 test users and 7-day tokens.
3. Create an **OAuth client ID → Web application**. Authorised redirect URI:
   `https://<your-domain>/api/gmail/callback`.
4. Create a Pub/Sub topic, e.g. `projects/my-project/topics/mailroom-gmail`.
   Grant `gmail-api-push@system.gserviceaccount.com` the role
   **Pub/Sub Publisher** on that topic.
5. Create a push subscription pointing to
   `https://<your-domain>/api/gmail/webhook`, with an OIDC service account
   whose email you put in `GMAIL_PUBSUB_AUDIENCE`.

Set:

| Variable | Value |
|---|---|
| `GOOGLE_CLIENT_ID` | OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | OAuth client secret |
| `GMAIL_REDIRECT_URI` | `https://<your-domain>/api/gmail/callback` |
| `APP_URL` | `https://<your-domain>` |
| `GMAIL_PUBSUB_TOPIC` | Full topic name from step 4 |
| `GMAIL_PUBSUB_AUDIENCE` | Push subscription service-account email |
| `MAILROOM_TOKEN_KEY` | `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"` |
| `CRON_SECRET` | A long random string (Vercel sends it as a Bearer token) |
| `GROQ_API_KEY` | Required for live drafting |

Gmail push notifications contain only `emailAddress` + `historyId`. The webhook
verifies Google's JWT, fetches the full message bodies with `users.messages.get`,
deduplicates by Gmail message id, and queues processing jobs. This path is for
self-host/personal use; hosted accounts use Composio (section 2a).

## 2c. Forward-to-address intake (public, no Google scopes)

This is the public intake path the roadmap asks for. Each workspace gets
`<token>@INBOUND_DOMAIN`; forwarding a customer message there stores it with
`source='forward'` and runs the same workflow.

The app expects a tiny provider contract:

```
POST https://<app>/api/inbound/email
X-Inbound-Secret: <INBOUND_SECRET>
{"to": "...", "from": "...", "subject": "...", "text": "..."}
```

Any provider that can POST parsed mail works with a small adapter. Verified
option: **Cloudflare Email Routing** sends to an **Email Worker** for free; the
Worker posts the parsed fields to the endpoint with the secret. The roadmap
flags Cloudflare Email Routing/Workers limits as unverified, so confirm them
before relying on volume. The webhook runs the workflow synchronously; if the
run fails, the email is still stored and can be processed by **Process queue**.

Set `INBOUND_DOMAIN` and `INBOUND_SECRET` on the backend. Without them the
endpoint returns 503 and Settings says forwarding is not configured.

## 3. Vercel crons

`vercel.json` schedules two jobs on Hobby (once per day each, within the
scheduled hour):

- `/api/cron/poll` — drains queued jobs and processes pending mail from every
  intake (Composio webhook, forward, paste).
- `/api/cron/renew-watches` — renews Gmail watches for the legacy self-host
  Google Cloud path only. Hosted Composio accounts use Composio triggers and
  have no Pub/Sub watch to renew.

Both require `Authorization: Bearer $CRON_SECRET`, which Vercel sends
automatically. Set `CRON_SECRET`; without it the endpoints refuse with 503 on
Vercel (local development may run without it). For hosted mail the Composio
webhook is the primary path; crons are the safety net. Vercel Hobby allows two
cron jobs, once per day each; more frequent polling needs Pro or a free external
cron pinging `/api/cron/poll`.

## 4. Deploy

1. From the repo root, run `vercel login` and `vercel link` (only the account
   owner can do this).
2. Add the environment variables above, plus `GROQ_API_KEY`, `APP_URL`,
   `COMPOSIO_API_KEY`, `CRON_SECRET`, `MAILROOM_TOKEN_KEY`, and the four
   Supabase values (two backend, two `VITE_` build-time).
3. Run the checks locally first:

   ```bash
   cd frontend && npm run build && npm run lint
   cd ../backend && python -m pytest -q
   ```

4. Deploy with `vercel --prod`. Vercel installs the root `requirements.txt`,
   builds `frontend/dist`, and serves `api/index.py`.
5. Register the Composio webhook (section 2a), store
   `COMPOSIO_WEBHOOK_SECRET`, and redeploy.
6. Verify `GET /health` reports `auth: true` and `composio: true`, then test
   Google sign-in, KB upload + Re-index, a real Gmail message → draft, approve,
   and a second approve returning 409.

The legacy `GMAIL_CREDENTIALS_JSON` / `GMAIL_TOKEN_JSON` path and Pub/Sub setup
are for self-hosting and personal use only; do not use them for hosted
customers.
