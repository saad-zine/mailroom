"""Composio-backed Gmail connection (managed OAuth).

Why this exists: a public product cannot ask users to hold Google restricted
scopes under our own OAuth client without Google verification plus an annual
security assessment (CASA). Composio registers and maintains the Google OAuth
app instead, so a normal user gets a one-click "Connect Gmail" link and we
never hold a Google refresh token.

Verified 2026-12-07 against docs.composio.dev:
- Gmail toolkit: OAUTH2, Composio-managed auth available, 2 triggers.
- GMAIL_NEW_GMAIL_MESSAGE supports webhooks on managed auth (no Pub/Sub setup).
- Hobby plan: 100k tool calls/month, of which 20k may use managed OAuth apps.
  Source: https://composio.dev/pricing/platform

We deliberately do NOT store credentials: Composio keeps the refresh token and
injects it server-side. Our table only maps a workspace to its connected
account so the UI can show "Connected as ...".

REST v3.1 only; no SDK dependency (httpx is already required).
"""
import base64
import hashlib
import hmac
import json
import time

import httpx

from .config import settings
from .db import connect, utcnow_iso

BASE = "https://backend.composio.dev/api/v3.1"
TOOLKIT = "gmail"
TOOLKIT_UPPER = "GMAIL"
TIMEOUT = 20.0


def configured() -> bool:
    """True when the deployment has a Composio project key."""
    return bool(settings.composio_api_key)


_TABLES_READY = False


def ensure_tables() -> None:
    """Create the Composio table for callers that used an older DB file.

    init_db() runs at app startup, but the scripts and a fresh clone's SQLite
    volume can predate this table. Cheap, idempotent, once per process.
    """
    global _TABLES_READY
    if _TABLES_READY:
        return
    from .db import init_db

    init_db()
    _TABLES_READY = True


def _headers() -> dict:
    return {"x-api-key": settings.composio_api_key,
            "Content-Type": "application/json"}


def _request(method: str, path: str, **kwargs) -> dict:
    url = f"{BASE}{path}"
    try:
        resp = httpx.request(method, url, headers=_headers(),
                             timeout=TIMEOUT, **kwargs)
    except httpx.HTTPError as exc:
        raise RuntimeError(f"Composio request failed: {exc}") from exc
    if resp.status_code >= 400:
        detail = ""
        try:
            payload = resp.json()
            error = payload.get("error") if isinstance(payload, dict) else None
            if isinstance(error, dict):
                detail = error.get("message") or ""
            elif isinstance(error, str):
                detail = error
        except Exception:
            detail = resp.text[:200]
        raise RuntimeError(
            f"Composio {method} {path} -> {resp.status_code}: {detail}".strip())
    if resp.status_code == 204 or not resp.content:
        return {}
    return resp.json()


def auth_config_id() -> str:
    """The Gmail auth config to use, managed by Composio by default.

    COMPOSIO_GMAIL_AUTH_CONFIG_ID pins a specific config (e.g. one with your
    own OAuth client); otherwise the project's enabled managed config is used,
    and created on first use so a fresh deploy works without dashboard steps.
    """
    if settings.composio_gmail_auth_config_id:
        return settings.composio_gmail_auth_config_id
    payload = _request(
        "GET", "/auth_configs",
        params={"toolkit_slug": TOOLKIT, "is_composio_managed": "true"})
    items = payload.get("items") or []
    for item in items:
        if item.get("status") == "ENABLED":
            return item["id"]
    if items:
        return items[0]["id"]
    created = _request("POST", "/auth_configs", json={
        "toolkit": {"slug": TOOLKIT},
        "auth_config": {"type": "use_composio_managed_auth", "credentials": {}},
    })
    return created["auth_config"]["id"]
    raise RuntimeError(
        "No Gmail auth config found in this Composio project. Create one in "
        "the Composio dashboard (Auth Configs -> Gmail) or set "
        "COMPOSIO_GMAIL_AUTH_CONFIG_ID.")


# ------------------------------------------------------------------ storage
def connection(workspace: str) -> dict | None:
    with connect() as conn:
        row = conn.execute(
            "SELECT * FROM composio_connections WHERE workspace_id=?",
            (workspace,)).fetchone()
    return dict(row) if row else None


def save_connection(workspace: str, account_id: str, email: str | None,
                    status: str = "ACTIVE") -> None:
    """Record which Composio account belongs to this workspace.

    Upsert, not delete+insert: the trigger id and the alert state must survive
    a status refresh, otherwise every page load would try to recreate the
    Gmail trigger.
    """
    ensure_tables()
    with connect() as conn:
        existing = conn.execute(
            "SELECT id FROM composio_connections WHERE workspace_id=?",
            (workspace,)).fetchone()
        if existing:
            conn.execute(
                "UPDATE composio_connections SET connected_account_id=?, "
                "email_address=?, status=? WHERE workspace_id=?",
                (account_id, email or "", status, workspace))
        else:
            conn.execute(
                "INSERT INTO composio_connections(workspace_id, "
                "connected_account_id, email_address, status, created_at) "
                "VALUES (?, ?, ?, ?, ?)",
                (workspace, account_id, email or "", status, utcnow_iso()))

def set_status(workspace: str, status: str) -> None:
    with connect() as conn:
        conn.execute(
            "UPDATE composio_connections SET status=? WHERE workspace_id=?",
            (status, workspace))


def set_trigger(workspace: str, trigger_id: str | None,
                error: str | None = None) -> None:
    with connect() as conn:
        conn.execute(
            "UPDATE composio_connections SET trigger_id=?, trigger_error=? "
            "WHERE workspace_id=?",
            (trigger_id, error, workspace))


def start_trigger(workspace: str) -> dict:
    """Watch the connected mailbox for new mail.

    Managed auth delivers Gmail changes by webhook when the project has a
    webhook subscription, and falls back to polling (2 min) otherwise. Both
    paths land in composio_trigger_payload(), so the app works either way.
    """
    row = connection(workspace)
    if not row or row["status"] != "ACTIVE":
        raise RuntimeError("Connect Gmail before watching the inbox")
    if row.get("trigger_id"):
        return {"trigger_id": row["trigger_id"], "created": False}
    payload = _request(
        "POST", f"/trigger_instances/{TOOLKIT_UPPER}_NEW_GMAIL_MESSAGE/upsert",
        json={"user_id": workspace,
              "connected_account_id": row["connected_account_id"],
              "trigger_config": {}})
    trigger_id = payload.get("trigger_id")
    set_trigger(workspace, trigger_id)
    return {"trigger_id": trigger_id, "created": True,
            "type": payload.get("type"),
            "fallback_reason": payload.get("fallback_reason")}


def stop_trigger(workspace: str) -> None:
    row = connection(workspace)
    if not row or not row.get("trigger_id"):
        return
    try:
        _request("DELETE",
                 f"/trigger_instances/manage/{row['trigger_id']}")
    except Exception as exc:
        print(f"[composio] trigger delete failed for {workspace}: {exc}")
    set_trigger(workspace, None)


def clear(workspace: str) -> None:
    with connect() as conn:
        conn.execute(
            "DELETE FROM composio_connections WHERE workspace_id=?", (workspace,))


def workspace_for_account(account_id: str) -> str | None:
    with connect() as conn:
        row = conn.execute(
            "SELECT workspace_id FROM composio_connections WHERE connected_account_id=?",
            (account_id,)).fetchone()
    return row[0] if row else None


# ------------------------------------------------------------------ connect
def _account_display_name(payload: dict) -> str | None:
    """The connected mailbox address, when Composio exposes it.

    Composio redacts credentials; state.val carries profile fields such as
    displayName. Anything else stays None rather than being invented.
    """
    state = payload.get("state") or {}
    val = state.get("val") or {}
    for key in ("email", "displayName", "emailAddress"):
        value = val.get(key)
        if isinstance(value, str) and "@" in value:
            return value
    return None


# Google's granular consent lets a user approve the sign-in scopes while
# leaving each Gmail permission unchecked. The connection then reports ACTIVE
# while carrying no mailbox access at all (verified 2026-12-08: granted scope
# was only userinfo.email/profile/openid, and trigger creation failed with
# ACCESS_TOKEN_SCOPE_INSUFFICIENT). "Connected" must mean "can read mail".
GMAIL_SCOPE = "https://mail.google.com/"
GMAIL_READ_SCOPES = (GMAIL_SCOPE, "https://www.googleapis.com/auth/gmail.readonly")


def granted_scopes(payload: dict) -> list[str]:
    state = payload.get("state") or {}
    val = state.get("val") or {}
    scope = val.get("scope") or ""
    if isinstance(scope, list):
        return [str(part) for part in scope]
    return str(scope).split()


def has_mail_access(payload: dict) -> bool:
    """True only when the grant actually includes read access to Gmail."""
    granted = granted_scopes(payload)
    return any(scope in granted for scope in GMAIL_READ_SCOPES)


def access_missing(payload: dict) -> bool:
    """Connected, but without mailbox access: the user skipped the Gmail box."""
    scopes = granted_scopes(payload)
    return bool(scopes) and not has_mail_access(payload)


def connect_link(workspace: str, callback_url: str) -> dict:
    """Create a Composio Connect Link for this workspace's Gmail."""
    payload = _request("POST", "/connected_accounts/link", json={
        "auth_config_id": auth_config_id(),
        "user_id": workspace,
        "callback_url": callback_url,
    })
    account_id = payload.get("connected_account_id")
    if account_id:
        # Status is INITIATED until the user finishes consent; we store it so
        # the callback can be checked against the attempt we started.
        save_connection(workspace, account_id, None, "INITIATED")
    return payload


def account_status(account_id: str) -> dict:
    return _request("GET", f"/connected_accounts/{account_id}")


def refresh_status(workspace: str) -> dict:
    """Re-read the account from Composio and persist the latest status."""
    row = connection(workspace)
    if not row:
        return {"connected": False, "email": None, "status": None}
    try:
        payload = account_status(row["connected_account_id"])
    except Exception:
        return {"connected": row["status"] == "ACTIVE",
                "email": row["email_address"] or None,
                "status": row["status"]}
    status = payload.get("status") or row["status"]
    email = _account_display_name(payload) or row["email_address"] or None
    # ACTIVE is not enough: without the Gmail scope the account cannot read a
    # single message, so it is not "connected" for our purposes.
    missing = access_missing(payload)
    connected = status == "ACTIVE" and not missing
    if status != row["status"] or email != (row["email_address"] or None):
        save_connection(workspace, row["connected_account_id"], email, status)
    return {"connected": connected, "email": email,
            "status": "MISSING_GMAIL_SCOPE" if missing else status,
            "scope_missing": missing,
            "granted_scopes": granted_scopes(payload)}


def disconnect(workspace: str) -> None:
    row = connection(workspace)
    if row:
        try:
            _request("DELETE",
                     f"/connected_accounts/{row['connected_account_id']}")
        except Exception as exc:
            # Revoking at the provider can fail when the grant is already
            # gone; the local mapping must still be removed.
            print(f"[composio] disconnect failed for {workspace}: {exc}")
    clear(workspace)


# ------------------------------------------------------------------ actions
def execute_tool(tool_slug: str, arguments: dict, workspace: str) -> dict:
    """Run a Gmail tool as the workspace's connected account."""
    row = connection(workspace)
    if not row or row["status"] != "ACTIVE":
        raise RuntimeError("Gmail is not connected for this workspace")
    return _request("POST", f"/tools/execute/{tool_slug}", json={
        "connected_account_id": row["connected_account_id"],
        "user_id": workspace,
        "arguments": arguments,
    })


def create_draft(workspace: str, email: dict, body: str) -> str | None:
    """Create a reply draft in the user's Gmail. Returns the draft id."""
    if not configured() or settings.mode != "live":
        return None
    row = connection(workspace)
    if not row:
        return None
    payload = account_status(row["connected_account_id"])
    if access_missing(payload):
        raise RuntimeError(
            "Gmail was connected without the Gmail permission. Reconnect and "
            "tick the Gmail checkbox on Google's consent screen.")
    arguments: dict = {"body": body, "is_html": False}
    recipient = (email.get("sender") or "").strip()
    if "@" in recipient:
        arguments["recipient_email"] = recipient
    subject = (email.get("subject") or "").strip()
    if subject:
        arguments["subject"] = (subject if subject.lower().startswith("re:")
                                else f"Re: {subject}")
    result = execute_tool("GMAIL_CREATE_EMAIL_DRAFT", arguments, workspace)
    if not result.get("successful"):
        raise RuntimeError(result.get("error") or "Gmail draft failed")
    data = result.get("data")
    if isinstance(data, dict):
        for key in ("draftId", "draft_id", "id", "messageId"):
            value = data.get(key)
            if isinstance(value, str) and value:
                return value
    return None


# ------------------------------------------------------------------ webhook
def verify_signature(headers, raw_body: bytes) -> bool:
    """Verify Composio's webhook signature.

    Signing string is `{webhook-id}.{webhook-timestamp}.{rawBody}`, HMAC-SHA256
    with the subscription secret, base64. The header may be prefixed with a
    version tag (`v1,<sig>`). 300s replay tolerance, same as the SDK.
    """
    secret = settings.composio_webhook_secret
    if not secret:
        return False
    webhook_id = headers.get("webhook-id", "")
    timestamp = headers.get("webhook-timestamp", "")
    signature = headers.get("webhook-signature", "")
    if not webhook_id or not timestamp or not signature:
        return False
    try:
        if abs(time.time() - int(timestamp)) > 300:
            return False
    except ValueError:
        return False
    signing_string = f"{webhook_id}.{timestamp}.".encode() + raw_body
    expected = base64.b64encode(
        hmac.new(secret.encode(), signing_string, hashlib.sha256).digest()
    ).decode()
    received = signature.split(",", 1)[1] if "," in signature else signature
    received = received.strip()
    return hmac.compare_digest(expected, received)


def gmail_payload(raw_body: bytes) -> dict | None:
    """Extract a Gmail trigger payload from a verified webhook envelope."""
    try:
        envelope = json.loads(raw_body.decode("utf-8"))
    except ValueError:
        return None
    if envelope.get("type") != "composio.trigger.message":
        return None
    metadata = envelope.get("metadata") or {}
    if str(metadata.get("trigger_slug", "")).upper() != "GMAIL_NEW_GMAIL_MESSAGE":
        return None
    data = envelope.get("data") or {}
    return {
        "event_id": envelope.get("id"),
        "account_id": metadata.get("connected_account_id"),
        "user_id": metadata.get("user_id"),
        "sender": data.get("sender") or data.get("from") or "",
        "subject": data.get("subject") or "(no subject)",
        "body": data.get("message_text") or data.get("messageText") or "",
        "message_id": data.get("message_id") or data.get("id") or "",
        "thread_id": data.get("thread_id") or "",
    }
