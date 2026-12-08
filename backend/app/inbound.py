"""Forward-to-address intake (Phase 2).

Public intake without Gmail scopes: each workspace gets a unique address at
INBOUND_DOMAIN, the user forwards a customer message to it, and the
provider's inbound webhook posts the parsed message here. The message is
stored with source='forward' and enters the same workflow as pasted mail.

Provider contract (kept deliberately small so any provider can satisfy it):
    POST /api/inbound/email
    X-Inbound-Secret: <INBOUND_SECRET>
    {"to": "user+token@inbound.example", "from": "...", "subject": "...",
     "text": "..."}
Cloudflare Email Workers, Postmark inbound, Mailgun routes and SendGrid
inbound parse can all be adapted to this with a small forwarder.
"""
import re
import secrets

from fastapi import APIRouter, Header, HTTPException, Request
from pydantic import BaseModel, Field

from .config import settings
from .db import connect, utcnow_iso

router = APIRouter()


class InboundEmail(BaseModel):
    to: str = Field(min_length=3, max_length=320)
    sender: str | None = Field(default=None, max_length=320)
    from_: str | None = Field(default=None, alias="from", max_length=320)
    subject: str = Field(default="", max_length=500)
    text: str = Field(default="", max_length=50_000)
    body: str = Field(default="", max_length=50_000)


def address_for(workspace: str) -> str:
    """The workspace's unique forwarding address, creating it on first use."""
    with connect() as conn:
        row = conn.execute(
            "SELECT token FROM inbound_addresses WHERE workspace_id=?",
            (workspace,)).fetchone()
        if row:
            token = row[0]
        else:
            token = secrets.token_hex(5)
            conn.execute(
                "INSERT INTO inbound_addresses(workspace_id, token, created_at) "
                "VALUES (?, ?, ?)",
                (workspace, token, utcnow_iso()),
            )
    return f"{token}@{settings.inbound_domain}"


def workspace_for_address(address: str) -> str | None:
    match = re.match(r"^([0-9a-f]{6,})@", address.strip().lower())
    if not match:
        return None
    with connect() as conn:
        row = conn.execute(
            "SELECT workspace_id FROM inbound_addresses WHERE token=?",
            (match.group(1),)).fetchone()
    return row[0] if row else None


def store(workspace: str, payload: InboundEmail) -> dict:
    body = (payload.text or payload.body or "").strip()
    return store_forward(
        workspace,
        sender=(payload.sender or payload.from_ or "").strip(),
        subject=payload.subject.strip(),
        body=body,
        source="forward",
    )


def store_forward(workspace: str, sender: str, subject: str, body: str,
                  source: str, provider_message_id: str = "",
                  thread_id: str = "") -> dict | None:
    """Store one incoming message and log it. Shared by forward + Gmail intake.

    Returns None when the message does not carry enough to answer (no sender
    or no body), so webhook callers can acknowledge without inventing data.
    """
    sender = sender.strip()
    body = body.strip()
    if not sender or not body:
        return None
    subject = subject.strip() or "(no subject)"
    thread = thread_id or f"{source}-{secrets.token_hex(6)}"
    with connect() as conn:
        row = conn.execute(
            """INSERT INTO emails(workspace_id, thread_id, sender, subject, snippet,
                   body, category, status, received_at, source, provider_message_id)
               VALUES (?, ?, ?, ?, ?, ?, '', 'new', ?, ?, ?) RETURNING id""",
            (workspace, thread, sender, subject,
             " ".join(body.split())[:140], body, utcnow_iso(), source,
             provider_message_id or None),
        ).fetchone()
        email_id = row[0]
        conn.execute(
            "INSERT INTO audit_logs(workspace_id, action, actor, detail, created_at) "
            "VALUES (?, ?, ?, ?, ?)",
            (workspace, f"email_{source}", "email",
             f"Incoming email #{email_id}: {subject}", utcnow_iso()),
        )
    return {"id": email_id, "workspace_id": workspace}


@router.post("/api/inbound/email", status_code=201)
async def inbound_email(
    payload: InboundEmail,
    request: Request,
    x_inbound_secret: str | None = Header(default=None),
):
    if not settings.inbound_enabled:
        raise HTTPException(
            status_code=503, detail="Forward-to-address intake is not configured")
    if not x_inbound_secret or not secrets.compare_digest(
            x_inbound_secret, settings.inbound_secret):
        raise HTTPException(status_code=401, detail="Invalid inbound secret")
    workspace = workspace_for_address(payload.to)
    if not workspace:
        raise HTTPException(status_code=404, detail="Unknown forwarding address")
    stored = store(workspace, payload)
    if not stored:
        raise HTTPException(
            status_code=422, detail="A forwarded email needs a sender and a body.")
    # Process immediately when the provider waits for a response; a run is
    # bounded and synchronous, so this stays inside a serverless invocation.
    try:
        from .graph_runner import create_run, run_workflow
        run = create_run(workspace)
        run_workflow(run["id"], workspace, [stored["id"]])
        stored["run_id"] = run["id"]
        stored["processed"] = True
    except Exception:
        stored["processed"] = False
    return stored



