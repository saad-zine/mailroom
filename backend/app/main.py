"""Mailroom FastAPI app.

API contract (frozen — a frontend is building against it):
  GET  /health, /api/emails, /api/emails/{id}, /api/runs/{id},
       /api/drafts, /api/drafts/{id}, /api/kb, /api/stats, /api/settings,
       /api/cron/poll
  POST /api/runs, /api/drafts/{id}/approve, /api/drafts/{id}/reject,
       /api/kb/upload, /api/kb/reindex
  PUT  /api/drafts/{id}
  DELETE /api/kb/{id}

Rules enforced here:
- A draft can be approved only while pending. A second approve -> 409.
- A rejected draft can NEVER be approved afterwards (approve -> 409).
- In LIVE mode, approve creates the Gmail draft via GmailTools; in mock
  mode it only marks the draft approved locally (labelled mock) — nothing
  is ever sent without a human approving first.
"""
import uuid
from contextlib import asynccontextmanager
from datetime import datetime
from pathlib import Path

from fastapi import Depends, FastAPI, File, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse

from . import gmail_cloud, gmail_webhook, inbound, kb, mock_engine
from . import composio_client, composio_webhook
from .auth import current_workspace, require_cron_secret
from .config import VERSION, settings
from .db import connect, from_json, to_json, utcnow_iso, init_db
from .gmail_client import create_gmail_draft, gmail_connected
from .graph_runner import create_run, run_workflow
from .models import DraftApprove, DraftEdit, DraftReject, EmailIn
from .seed import seed_all


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    seed_all()
    yield


app = FastAPI(title="Mailroom — AI email copilot for customer support",
              version=VERSION, lifespan=lifespan)
# Belt and braces: the tables must exist even if a caller never runs the
# lifespan (e.g. TestClient used without a context manager).
init_db()
app.include_router(inbound.router)
app.include_router(composio_webhook.router)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------- helpers
def _email_row(row: dict, workspace: str = "local") -> dict:
    with connect() as conn:
        has_draft = conn.execute(
            "SELECT 1 FROM drafts WHERE email_id = ? AND workspace_id=?",
            (row["id"], row.get("workspace_id") or workspace),
        ).fetchone() is not None
    return {
        "id": row["id"],
        "thread_id": row.get("thread_id"),
        "sender": row.get("sender"),
        "subject": row.get("subject"),
        "snippet": row.get("snippet"),
        "body": row.get("body"),
        "category": row.get("category"),
        "status": row.get("status"),
        "received_at": row.get("received_at"),
        "has_draft": has_draft,
    }


def _draft_row(row: dict) -> dict:
    return {
        "id": row["id"],
        "email_id": row.get("email_id"),
        "sender": row.get("sender"),
        "subject": row.get("subject"),
        "category": row.get("category"),
        "body": row.get("body"),
        "proofreader_feedback": row.get("proofreader_feedback"),
        "status": row.get("status"),
        "created_at": row.get("created_at"),
        "decided_by": row.get("decided_by"),
        "decision_note": row.get("decision_note"),
    }


def _get_draft_or_404(draft_id: int, workspace: str = "local") -> dict:
    with connect() as conn:
        row = conn.execute(
            "SELECT * FROM drafts WHERE id = ? AND workspace_id=?",
            (draft_id, workspace),
        ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="draft not found")
    return dict(row)


def _start_run(workspace: str = "local") -> dict:
    # Live mode without an LLM key: refuse with a clear setup message
    # instead of starting a run that cannot do real work.
    if settings.mode == "live" and not settings.llm_available:
        raise HTTPException(
            status_code=503,
            detail=settings.setup_hint or "GROQ_API_KEY is not set.")
    run = create_run(workspace)
    # Synchronous: the workflow runs inside this request and finishes
    # before we return. A detached thread is unreliable on serverless —
    # the platform may freeze the instance once the response is sent,
    # so the run would die halfway. The frontend polls
    # GET /api/runs/{id} and sees the final status right away.
    run_workflow(run["id"], workspace)
    with connect() as conn:
        row = conn.execute(
            "SELECT status FROM runs WHERE id = ? AND workspace_id=?",
            (run["id"], workspace)).fetchone()
    return {"run_id": run["id"],
            "status": row["status"] if row else "completed"}


# ---------------------------------------------------------------- account + Gmail
@app.get("/api/me")
def get_me(request: Request, workspace: str = Depends(current_workspace)):
    claims = getattr(request.state, "claims", {}) or {}
    return {
        "id": workspace,
        "workspace_id": workspace,
        "email": claims.get("email"),
        "authenticated": settings.auth_enabled,
    }


@app.get("/api/gmail/connect")
def gmail_connect(workspace: str = Depends(current_workspace)):
    if not settings.gmail_oauth_configured:
        raise HTTPException(status_code=503, detail="Gmail OAuth is not configured")
    if not settings.token_encryption_key:
        raise HTTPException(
            status_code=503,
            detail="Gmail OAuth needs MAILROOM_TOKEN_KEY to encrypt refresh tokens.")
    return {"url": gmail_cloud.authorize_url(workspace)}


# ---------------------------------------------------------------- Composio Gmail
@app.get("/api/composio/status")
def composio_status(workspace: str = Depends(current_workspace)):
    """Whether this workspace has a live Gmail connection, and as whom."""
    if not settings.composio_enabled:
        return {"available": False, "connected": False, "email": None,
                "watching": False}
    row = composio_client.connection(workspace)
    if not row:
        return {"available": True, "connected": False, "email": None,
                "watching": False}
    refreshed = composio_client.refresh_status(workspace)
    return {"available": True, "connected": refreshed["connected"],
            "email": refreshed["email"], "status": refreshed["status"],
            "scope_missing": refreshed.get("scope_missing", False),
            "watching": bool(row.get("trigger_id")) and refreshed["connected"],
            "trigger_error": row.get("trigger_error")}


@app.get("/api/composio/connect")
def composio_connect(workspace: str = Depends(current_workspace)):
    """Start Gmail consent. The returned URL is opened by the browser."""
    if not settings.composio_enabled:
        raise HTTPException(
            status_code=503,
            detail="Gmail is not configured on this deployment.")
    base = settings.app_url.rstrip("/") if settings.app_url else ""
    callback = f"{base}/app?view=settings"
    try:
        payload = composio_client.connect_link(workspace, callback)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    return {"url": payload.get("redirect_url"),
            "connected_account_id": payload.get("connected_account_id")}


@app.post("/api/composio/verify")
def composio_verify(workspace: str = Depends(current_workspace)):
    """Called by Settings after the callback: confirm the account is live.

    The callback's query string is not proof of ownership, so the account id
    stored when the link was created is re-read from Composio instead.
    """
    if not settings.composio_enabled:
        raise HTTPException(status_code=503,
                            detail="Gmail is not configured on this deployment.")
    try:
        refreshed = composio_client.refresh_status(workspace)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    if refreshed["connected"]:
        try:
            composio_client.start_trigger(workspace)
        except Exception as exc:
            # Drafting and replying still work without intake; report it
            # instead of pretending the inbox is watched.
            print(f"[composio] trigger setup failed for {workspace}: {exc}")
            composio_client.set_trigger(workspace, None, str(exc))
    return refreshed


@app.post("/api/composio/disconnect")
def composio_disconnect(workspace: str = Depends(current_workspace)):
    if not settings.composio_enabled:
        raise HTTPException(status_code=503,
                            detail="Gmail is not configured on this deployment.")
    composio_client.stop_trigger(workspace)
    composio_client.disconnect(workspace)
    return {"disconnected": True}


@app.get("/api/gmail/callback")
def gmail_callback(code: str | None = None, state: str | None = None,
                   error: str | None = None):
    # The SPA shell lives at /app; /settings is not a server route, so the
    # old redirect landed on a 404. Return to the app with the settings view.
    base = settings.app_url.rstrip("/") if settings.app_url else ""
    target = f"{base}/app?view=settings"
    if error or not code or not state:
        return RedirectResponse(url=f"{target}&gmail=error", status_code=302)
    try:
        gmail_cloud.exchange_code(code, state)
    except Exception as exc:
        print(f"[gmail] oauth callback failed: {exc}")
        return RedirectResponse(url=f"{target}&gmail=error", status_code=302)
    return RedirectResponse(url=f"{target}&gmail=connected", status_code=302)


@app.get("/api/gmail/status")
def gmail_status(workspace: str = Depends(current_workspace)):
    return gmail_cloud.status(workspace)


@app.post("/api/gmail/disconnect")
def gmail_disconnect(workspace: str = Depends(current_workspace)):
    gmail_cloud.disconnect(workspace)
    return {"disconnected": True}


@app.post("/api/gmail/webhook")
async def gmail_webhook(request: Request):
    gmail_webhook.verify_google_jwt(request)
    payload = await request.json()
    return gmail_webhook.handle_push(payload)


@app.get("/api/cron/renew-watches")
def renew_watches(request: Request):
    require_cron_secret(request)
    renewed = 0
    with connect() as conn:
        workspaces = [
            r[0] for r in conn.execute(
                "SELECT workspace_id FROM gmail_connections WHERE status='connected'"
            ).fetchall()
        ]
    for workspace in workspaces:
        try:
            gmail_cloud.start_watch(workspace)
            renewed += 1
        except Exception as exc:
            print(f"[cron] watch renewal failed for {workspace}: {exc}")
    return {"renewed": renewed}


# ---------------------------------------------------------------- health/settings
@app.get("/health")
def health():
    return {
        "status": "ok",
        "mode": settings.mode,
        "provider": settings.provider,
        "model": settings.model,
        "gmail_connected": gmail_connected(),
        "demo": settings.demo_mode,
        "llm_available": settings.llm_available,
        "vector_rag_available": settings.vector_rag_available,
        "missing_keys": settings.missing_keys,
        "setup_hint": settings.setup_hint,
        "auth": settings.auth_enabled,
        "composio": settings.composio_enabled,
    }


@app.get("/api/settings")
def get_settings(workspace: str = Depends(current_workspace)):
    return {
        "mode": settings.mode,
        "provider": settings.provider,
        "model": settings.model,
        "gmail_connected": gmail_connected(),
        "demo_mode": settings.demo_mode,
        "llm_available": settings.llm_available,
        "vector_rag_available": settings.vector_rag_available,
        "missing_keys": settings.missing_keys,
        "setup_hint": settings.setup_hint,
        "auth": settings.auth_enabled,
        "inbound_enabled": settings.inbound_enabled,
        "inbound_address": (inbound.address_for(workspace)
                            if settings.inbound_enabled else None),
        "composio": settings.composio_enabled,
        "version": VERSION,
    }


@app.get("/api/stats")
def get_stats(workspace: str = Depends(current_workspace)):
    with connect() as conn:
        total = conn.execute(
            "SELECT COUNT(*) FROM emails WHERE workspace_id=?", (workspace,)
        ).fetchone()[0]
        by_cat = {c: 0 for c in mock_engine.CATEGORIES}
        for r in conn.execute(
                "SELECT category, COUNT(*) n FROM emails WHERE workspace_id=? "
                "GROUP BY category", (workspace,)):
            if r["category"]:
                by_cat[r["category"]] = r["n"]
        pending = conn.execute(
            "SELECT COUNT(*) FROM drafts WHERE status='pending' AND workspace_id=?",
            (workspace,),
        ).fetchone()[0]
        approved = conn.execute(
            "SELECT COUNT(*) FROM drafts WHERE status='approved' AND workspace_id=?",
            (workspace,),
        ).fetchone()[0]
        rejected = conn.execute(
            "SELECT COUNT(*) FROM drafts WHERE status='rejected' AND workspace_id=?",
            (workspace,),
        ).fetchone()[0]
        pairs = conn.execute(
            """SELECT e.received_at AS received, d.created_at AS created
               FROM drafts d JOIN emails e ON e.id = d.email_id
               WHERE d.workspace_id=?""", (workspace,),
        ).fetchall()
    decided = approved + rejected
    approval_rate = (approved / decided) if decided else 0.0
    deltas = []
    for p in pairs:
        try:
            r = datetime.fromisoformat(p["received"])
            c = datetime.fromisoformat(p["created"])
            deltas.append((c - r).total_seconds() / 60.0)
        except (ValueError, TypeError):
            continue
    avg = (sum(deltas) / len(deltas)) if deltas else None
    return {
        "total_emails": total,
        "by_category": by_cat,
        "pending_drafts": pending,
        "approved": approved,
        "rejected": rejected,
        "approval_rate": round(approval_rate, 3),
        "avg_first_response_min": round(avg, 1) if avg is not None else None,
    }


# ---------------------------------------------------------------- emails
@app.get("/api/emails")
def list_emails(category: str | None = Query(default=None),
                status: str | None = Query(default=None),
                limit: int = Query(default=50, ge=1, le=200),
                workspace: str = Depends(current_workspace)):
    query = "SELECT * FROM emails"
    clauses, params = ["workspace_id = ?"], [workspace]
    if category:
        clauses.append("category = ?")
        params.append(category)
    if status:
        clauses.append("status = ?")
        params.append(status)
    if clauses:
        query += " WHERE " + " AND ".join(clauses)
    query += " ORDER BY received_at DESC LIMIT ?"
    params.append(limit)
    with connect() as conn:
        rows = conn.execute(query, params).fetchall()
    return {"emails": [_email_row(dict(r), workspace) for r in rows]}


@app.post("/api/emails", status_code=201)
def add_email(payload: EmailIn, workspace: str = Depends(current_workspace)):
    """Add an email by pasting it (Phase 2 intake, no Gmail scopes).

    This is how a workspace without Gmail gets real mail into the queue:
    the operator pastes the customer message, the workflow processes it
    like any other email. The source is recorded as `paste`.
    """
    sender = payload.sender.strip()
    subject = payload.subject.strip() or "(no subject)"
    body = payload.body.strip()
    if not sender or "@" not in sender or not body:
        raise HTTPException(
            status_code=422,
            detail="An email needs a sender address and a body.")
    thread_id = f"paste-{uuid.uuid4().hex[:12]}"
    with connect() as conn:
        row = conn.execute(
            """INSERT INTO emails(workspace_id, thread_id, sender, subject, snippet,
                   body, category, status, received_at, source)
               VALUES (?, ?, ?, ?, ?, ?, '', 'new', ?, 'paste') RETURNING id""",
            (workspace, thread_id, sender, subject,
             " ".join(body.split())[:140], body, utcnow_iso()),
        ).fetchone()
        email_id = row[0]
        conn.execute(
            "INSERT INTO audit_logs(workspace_id, action, actor, detail, created_at) "
            "VALUES (?, ?, ?, ?, ?)",
            (workspace, "email_added", "human",
             f"Pasted email #{email_id}: {subject}", utcnow_iso()),
        )
        email_row = conn.execute(
            "SELECT * FROM emails WHERE id = ? AND workspace_id=?",
            (email_id, workspace)).fetchone()
    return {"email": _email_row(dict(email_row), workspace)}


@app.get("/api/emails/{email_id}")
def get_email(email_id: int, workspace: str = Depends(current_workspace)):
    with connect() as conn:
        row = conn.execute(
            "SELECT * FROM emails WHERE id = ? AND workspace_id=?",
            (email_id, workspace)).fetchone()
        draft_row = conn.execute(
            "SELECT * FROM drafts WHERE email_id = ? AND workspace_id=? "
            "ORDER BY id DESC LIMIT 1",
            (email_id, workspace)).fetchone() if row else None
    if row is None:
        raise HTTPException(status_code=404, detail="email not found")
    email = _email_row(dict(row), workspace)
    draft = _draft_row(dict(draft_row)) if draft_row else None
    if draft_row:
        rag_context = from_json(draft_row["rag_context_json"], default=[]) or []
    else:
        rag_context = mock_engine.mock_rag(
            f"{email['subject']} {email['body']}") \
            if settings.mode == "mock" else kb.retrieve(
            f"{email['subject']} {email['body']}", 3, workspace)
    return {"email": email, "draft": draft, "rag_context": rag_context}


# ---------------------------------------------------------------- runs
def _drain_jobs(workspace: str, limit: int = 10) -> int:
    """Process queued webhook jobs in bounded batches."""
    with connect() as conn:
        jobs = conn.execute(
            "SELECT id, email_id, attempts FROM jobs WHERE workspace_id=? AND status='pending' "
            "ORDER BY id LIMIT ?", (workspace, limit),
        ).fetchall()
    processed = 0
    for job in jobs:
        try:
            run = create_run(workspace)
            run_workflow(run["id"], workspace, [job["email_id"]])
            with connect() as conn:
                conn.execute(
                    "UPDATE jobs SET status='done', attempts=attempts+1 WHERE id=?",
                    (job["id"],),
                )
            processed += 1
        except Exception as exc:
            with connect() as conn:
                conn.execute(
                    "UPDATE jobs SET status=?, attempts=attempts+1, error=? WHERE id=?",
                    ("failed" if job["attempts"] >= 2 else "pending", str(exc)[:500], job["id"]),
                )
    return processed


@app.post("/api/runs")
def start_run(workspace: str = Depends(current_workspace)):
    result = _start_run(workspace)
    result["jobs_processed"] = _drain_jobs(workspace)
    return result


@app.get("/api/cron/poll")
def cron_poll(request: Request):
    """Legacy poll endpoint — secured, processes each connected workspace."""
    require_cron_secret(request)
    with connect() as conn:
        workspaces = [
            r[0] for r in conn.execute(
                "SELECT DISTINCT workspace_id FROM gmail_connections WHERE status='connected'"
            ).fetchall()
        ]
    if not workspaces:
        workspaces = ["local"]
    results = []
    for ws in workspaces:
        try:
            result = _start_run(ws)
            result["jobs_processed"] = _drain_jobs(ws)
            results.append(result)
        except HTTPException as exc:
            results.append({"workspace_id": ws, "error": exc.detail})
    return {"runs": results}


@app.get("/api/runs/{run_id}")
def get_run(run_id: int, workspace: str = Depends(current_workspace)):
    with connect() as conn:
        run = conn.execute(
            "SELECT * FROM runs WHERE id = ? AND workspace_id=?",
            (run_id, workspace)).fetchone()
        steps = conn.execute(
            "SELECT seq, node, detail, status FROM run_steps "
            "WHERE run_id = ? ORDER BY seq", (run_id,)).fetchall() \
            if run else []
    if run is None:
        raise HTTPException(status_code=404, detail="run not found")
    return {
        "run_id": run["id"],
        "status": run["status"],
        "steps": [dict(s) for s in steps],
        "started_at": run["started_at"],
        "ended_at": run["ended_at"],
    }


# ---------------------------------------------------------------- drafts
@app.get("/api/drafts")
def list_drafts(status: str | None = Query(default="pending"),
                workspace: str = Depends(current_workspace)):
    query = "SELECT * FROM drafts WHERE workspace_id = ?"
    params: list = [workspace]
    if status:
        query += " AND status = ?"
        params.append(status)
    query += " ORDER BY created_at DESC"
    with connect() as conn:
        rows = conn.execute(query, params).fetchall()
    return {"drafts": [_draft_row(dict(r)) for r in rows]}


@app.get("/api/drafts/{draft_id}")
def get_draft(draft_id: int, workspace: str = Depends(current_workspace)):
    return {"draft": _draft_row(_get_draft_or_404(draft_id, workspace))}


@app.put("/api/drafts/{draft_id}")
def edit_draft(draft_id: int, payload: DraftEdit,
               workspace: str = Depends(current_workspace)):
    draft = _get_draft_or_404(draft_id, workspace)
    if draft["status"] != "pending":
        raise HTTPException(
            status_code=409,
            detail=f"cannot edit a {draft['status']} draft")
    with connect() as conn:
        conn.execute(
            "UPDATE drafts SET body = ? WHERE id = ? AND workspace_id=?",
            (payload.body, draft_id, workspace),
        )
    return {"draft": _draft_row(_get_draft_or_404(draft_id, workspace))}


def _record_decision(draft_id: int, action: str, note: str | None,
                     decided_by: str | None, workspace: str = "local") -> None:
    with connect() as conn:
        conn.execute(
            "INSERT INTO decisions(workspace_id, draft_id, action, note, decided_by, decided_at)"
            " VALUES (?, ?, ?, ?, ?, ?)",
            (workspace, draft_id, action, note or "", decided_by or "human", utcnow_iso()),
        )
        conn.execute(
            "INSERT INTO audit_logs(workspace_id, action, actor, detail, created_at) "
            "VALUES (?, ?, ?, ?, ?)",
            (workspace, action, decided_by or "human", note or "", utcnow_iso()),
        )


@app.post("/api/drafts/{draft_id}/approve")
def approve_draft(draft_id: int, payload: DraftApprove | None = None,
                  workspace: str = Depends(current_workspace)):
    draft = _get_draft_or_404(draft_id, workspace)
    if draft["status"] == "rejected":
        raise HTTPException(
            status_code=409,
            detail="rejected drafts can never be approved or sent")
    if draft["status"] != "pending":
        raise HTTPException(
            status_code=409,
            detail=f"draft already {draft['status']}")
    note = (payload.note if payload else None) or ""
    decided_by = (payload.decided_by if payload else None) or "human"
    gmail_draft_id = None
    is_composio = settings.composio_enabled and composio_client.connection(workspace)
    is_hosted = settings.auth_enabled and gmail_cloud.connection(workspace)
    if settings.mode == "live" and is_composio:
        with connect() as conn:
            email_row = conn.execute(
                "SELECT * FROM emails WHERE id = ? AND workspace_id=?",
                (draft["email_id"], workspace),
            ).fetchone()
        try:
            gmail_draft_id = composio_client.create_draft(
                workspace, dict(email_row) if email_row else {}, draft["body"])
        except Exception as exc:
            print(f"[composio] draft failed for {workspace}: {exc}")
            gmail_draft_id = None
        note = (note + f" [gmail draft: {gmail_draft_id}]") \
            if gmail_draft_id else (note + " [gmail draft creation failed]")
    elif settings.mode == "live" and is_hosted:
        with connect() as conn:
            email_row = conn.execute(
                "SELECT * FROM emails WHERE id = ? AND workspace_id=?",
                (draft["email_id"], workspace),
            ).fetchone()
        gmail_draft_id = gmail_cloud.create_draft(
            workspace, dict(email_row) if email_row else {}, draft["body"])
        note = (note + f" [gmail draft: {gmail_draft_id}]") \
            if gmail_draft_id else (note + " [gmail draft creation failed]")
    elif settings.mode == "live" and not settings.auth_enabled and gmail_connected():
        # Self-host / personal mode only: a credentials.json on the server is
        # one person's mailbox, never a hosted workspace's.
        with connect() as conn:
            email_row = conn.execute(
                "SELECT * FROM emails WHERE id = ? AND workspace_id=?",
                (draft["email_id"], workspace),
            ).fetchone()
        gmail_draft = create_gmail_draft(
            dict(email_row) if email_row else {}, draft["body"])
        gmail_draft_id = (gmail_draft or {}).get("id")
        note = (note + f" [gmail draft: {gmail_draft_id}]") \
            if gmail_draft_id else (note + " [gmail draft creation failed]")
    elif settings.mode == "live":
        # Live mode, Gmail not connected: the approval is recorded, but
        # no Gmail draft exists yet. Say so plainly — this is not mock.
        note = (note + " [live: Gmail not connected — no Gmail draft created]") \
            if note else "[live: Gmail not connected — no Gmail draft created]"
    else:
        note = (note + " [demo: no Gmail draft created]") if note \
            else "[demo: no Gmail draft created]"
    with connect() as conn:
        conn.execute(
            "UPDATE drafts SET status='approved', decided_by=?, "
            "decision_note=? WHERE id = ? AND workspace_id=?",
            (decided_by, note, draft_id, workspace),
        )
    _record_decision(draft_id, "approved", note, decided_by, workspace)
    return {"draft": _draft_row(_get_draft_or_404(draft_id, workspace))}


@app.post("/api/drafts/{draft_id}/reject")
def reject_draft(draft_id: int, payload: DraftReject | None = None,
                 workspace: str = Depends(current_workspace)):
    draft = _get_draft_or_404(draft_id, workspace)
    if draft["status"] != "pending":
        raise HTTPException(
            status_code=409,
            detail=f"draft already {draft['status']}")
    reason = (payload.reason if payload else None) or (
        payload.note if payload and payload.note else "")
    decided_by = (payload.decided_by if payload else None) or "human"
    with connect() as conn:
        conn.execute(
            "UPDATE drafts SET status='rejected', decided_by=?, "
            "decision_note=? WHERE id = ? AND workspace_id=?",
            (decided_by, reason, draft_id, workspace),
        )
    _record_decision(draft_id, "rejected", reason, decided_by, workspace)
    return {"draft": _draft_row(_get_draft_or_404(draft_id, workspace))}


# ---------------------------------------------------------------- knowledge base
@app.get("/api/kb")
def list_kb(workspace: str = Depends(current_workspace)):
    return {"docs": kb.list_docs(workspace)}


@app.post("/api/kb/upload")
async def upload_kb(file: UploadFile = File(...),
                    workspace: str = Depends(current_workspace)):
    name = Path(file.filename or "").name
    if not name.lower().endswith((".txt", ".md")):
        raise HTTPException(
            status_code=400, detail="only .txt and .md files are accepted")
    content = await file.read()
    try:
        text = content.decode("utf-8")
    except UnicodeDecodeError:
        raise HTTPException(status_code=400, detail="file must be UTF-8 text")
    if not text.strip():
        raise HTTPException(status_code=400, detail="file is empty")
    # Persist the file so /api/kb/reindex can rebuild from it later.
    folder = settings.uploads_dir / workspace
    folder.mkdir(parents=True, exist_ok=True)
    (folder / name).write_text(text, encoding="utf-8")
    doc = kb.add_doc(name, text, source=name, workspace=workspace)
    return {"id": doc["id"], "name": doc["name"], "chunks": doc["chunks"]}


@app.post("/api/kb/reindex")
def reindex_kb(workspace: str = Depends(current_workspace)):
    docs = kb.reindex(workspace)
    return {"docs": docs}


@app.delete("/api/kb/{doc_id}")
def delete_kb_doc(doc_id: int, workspace: str = Depends(current_workspace)):
    if not kb.delete_doc(doc_id, workspace):
        raise HTTPException(status_code=404, detail="kb doc not found")
    return {"deleted": doc_id}
