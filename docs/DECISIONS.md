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
