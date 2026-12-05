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
