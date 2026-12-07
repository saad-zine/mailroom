# Mailroom — production setup (Vercel + Supabase + Gmail Push)

This is the configuration for the hosted, multi-user product. Local development
and the demo (`MAILROOM_MODE=mock`) still work with none of these variables set.

## 1. Supabase

1. Create a project. Enable **Email** auth (or whichever provider you want) in
   Authentication → Providers. Get the project URL and anon key.
2. Copy the **Transaction pooler** connection string (Connect → Transaction
   pooler), not the direct connection. It uses port **6543** and the username
   `postgres.<project-ref>`; the direct host is IPv6-only unless the project
   buys the IPv4 add-on, so it fails from Vercel/Lambda. The app detects `:6543`
   and disables prepared statements, which transaction pooling does not support.
3. Run the schema migration once (the app also adds columns idempotently at
   startup): `python -c "from app.db import init_db; init_db()"` from `backend/`
   with `DATABASE_URL` set. Migrations can also use the direct/session string;
   runtime must use the transaction pooler.
4. Set:

| Variable | Where | Purpose |
|---|---|---|
| `DATABASE_URL` | Vercel + backend | Supabase **transaction pooler** URI (port 6543). Required on Vercel. |
| `SUPABASE_URL` | Vercel | Used to verify access tokens via JWKS. Required whenever the frontend has `VITE_SUPABASE_URL`. |
| `SUPABASE_ANON_KEY` / `VITE_SUPABASE_ANON_KEY` | Vercel | Publishable key for the frontend Supabase client. |
| `SUPABASE_JWT_SECRET` | Vercel (legacy only) | Only if your project uses HS256 JWTs. New projects use JWKS/ES256. |
| `MAILROOM_AUTH` | Vercel (optional) | `off` only for a single-user self-host; otherwise leave unset. |
| `VITE_SUPABASE_URL` | Vercel | Frontend auth. |
| `VITE_SUPABASE_ANON_KEY` | Vercel | Frontend auth. |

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

## 2. Google Cloud / Gmail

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
deduplicates by Gmail message id, and queues processing jobs.

## 2b. Forward-to-address intake (public, no Google scopes)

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
run fails, the email is still stored and can be processed by **Sync now**.

Set `INBOUND_DOMAIN` and `INBOUND_SECRET` on the backend. Without them the
endpoint returns 503 and Settings says forwarding is not configured.

## 3. Vercel crons

`vercel.json` schedules two jobs on Hobby (once per day each):

- `/api/cron/poll` — drains queued jobs and processes pending mail.
- `/api/cron/renew-watches` — renews Gmail watches (they expire in ~7 days).

Both require `Authorization: Bearer $CRON_SECRET`, which Vercel sends
automatically. For near-real-time mail, the Pub/Sub webhook is the primary path;
crons are the safety net.

## 4. Deploy

`npm run build` in `frontend/` and `python -m compileall backend/app` locally
before pushing. Vercel installs root `requirements.txt` and serves
`api/index.py`.
