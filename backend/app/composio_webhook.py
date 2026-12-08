"""Composio webhook: new Gmail messages and connection expiry.

Contract (Composio v3.1):
    POST /api/webhooks/composio
    webhook-id / webhook-timestamp / webhook-signature headers
    V3 envelope: {type, metadata: {trigger_slug, connected_account_id,
                  user_id}, data: {...}}

Delivery is at-least-once, so the event id is the dedupe key. The message is
stored with source='gmail' and the workflow runs immediately, exactly like a
forwarded or pasted message. We never send: approval is still a human step.
"""
import secrets

from fastapi import APIRouter, HTTPException, Request

from . import composio_client, inbound
from .config import settings
from .db import connect, utcnow_iso

router = APIRouter()


@router.post("/api/webhooks/composio")
async def composio_webhook(request: Request):
    raw_body = await request.body()
    return handle(request.headers, raw_body)


def handle(headers, raw_body: bytes) -> dict:
    """Verify, dedupe, store and process one Composio delivery.

    Split from the route so the signature and dedupe path is testable without
    an ASGI client. Returns a plain dict; callers map errors to HTTP codes.
    """
    if not settings.composio_enabled or not settings.composio_webhook_secret:
        raise HTTPException(status_code=503,
                            detail="Composio webhooks are not configured")
    if not composio_client.verify_signature(headers, raw_body):
        raise HTTPException(status_code=401, detail="Invalid webhook signature")

    message = composio_client.gmail_payload(raw_body)
    if message is None:
        # Not a Gmail trigger (e.g. connection expiry): acknowledge, ignore.
        return {"ok": True, "ignored": True}

    workspace = (composio_client.workspace_for_account(message["account_id"])
                 if message["account_id"] else None)
    if not workspace:
        # An account this deployment does not know about: nothing to do, and
        # retrying will not help. Acknowledge so Composio stops resending.
        return {"ok": True, "ignored": True}

    dedupe_key = message["message_id"] or message["event_id"] or ""
    if dedupe_key:
        with connect() as conn:
            existing = conn.execute(
                "SELECT id FROM emails WHERE workspace_id=? AND "
                "provider_message_id=?", (workspace, dedupe_key)).fetchone()
        if existing:
            return {"ok": True, "duplicate": True}

    stored = inbound.store_forward(
        workspace,
        sender=message["sender"],
        subject=message["subject"],
        body=message["body"],
        source="gmail",
        provider_message_id=message["message_id"],
        thread_id=message["thread_id"],
    )
    if not stored:
        return {"ok": True, "ignored": True}

    try:
        from .graph_runner import create_run, run_workflow
        run = create_run(workspace)
        run_workflow(run["id"], workspace, [stored["id"]])
        stored["run_id"] = run["id"]
        stored["processed"] = True
    except Exception as exc:
        print(f"[composio] run failed for {workspace}: {exc}")
        stored["processed"] = False
    return {"ok": True, **stored}
