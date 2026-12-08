"""Composio Gmail intake: signature verification, dedupe, and workspace lookup.

These run without any network access: the webhook path is exercised directly
with a signed body, and Composio itself is never called.
"""
import base64
import hashlib
import hmac
import json
import time

import pytest

from app import composio_client, composio_webhook, inbound
from app.config import settings


def _sign(body: bytes, secret: str = "test-secret") -> dict:
    webhook_id = "msg_test"
    timestamp = str(int(time.time()))
    signing_string = f"{webhook_id}.{timestamp}.".encode() + body
    signature = base64.b64encode(
        hmac.new(secret.encode(), signing_string, hashlib.sha256).digest()
    ).decode()
    return {
        "webhook-id": webhook_id,
        "webhook-timestamp": timestamp,
        "webhook-signature": f"v1,{signature}",
    }


def _envelope(account_id: str, message_id: str = "m1",
              sender: str = "customer@example.com") -> bytes:
    return json.dumps({
        "id": f"evt_{message_id}",
        "type": "composio.trigger.message",
        "metadata": {
            "trigger_slug": "GMAIL_NEW_GMAIL_MESSAGE",
            "connected_account_id": account_id,
            "user_id": "ws-1",
        },
        "data": {
            "sender": sender,
            "subject": "Where is my order?",
            "message_text": "Hello, my order has not arrived.",
            "message_id": message_id,
            "thread_id": f"t-{message_id}",
        },
        "timestamp": "2026-12-07T10:00:00Z",
    }).encode()


@pytest.fixture
def composio_secret(monkeypatch):
    monkeypatch.setattr(settings, "composio_api_key", "test-key")
    monkeypatch.setattr(settings, "composio_webhook_secret", "test-secret")
    yield


def test_signature_round_trip(monkeypatch):
    monkeypatch.setattr(settings, "composio_webhook_secret", "test-secret")
    body = _envelope("ca_1")
    assert composio_client.verify_signature(_sign(body), body)
    assert not composio_client.verify_signature(_sign(body, "other"), body)
    assert not composio_client.verify_signature({}, body)


def test_missing_secret_rejects_everything(monkeypatch):
    monkeypatch.setattr(settings, "composio_webhook_secret", "")
    body = _envelope("ca_1")
    assert not composio_client.verify_signature(_sign(body), body)


def test_stale_timestamp_is_rejected(monkeypatch):
    monkeypatch.setattr(settings, "composio_webhook_secret", "test-secret")
    body = _envelope("ca_1")
    headers = _sign(body)
    headers["webhook-timestamp"] = str(int(time.time()) - 3600)
    assert not composio_client.verify_signature(headers, body)


def test_unsigned_delivery_is_refused(composio_secret, client):
    resp = client.post("/api/webhooks/composio", json={})
    assert resp.status_code == 401


def test_disabled_webhook_is_503(client, monkeypatch):
    monkeypatch.setattr(settings, "composio_api_key", "")
    resp = client.post("/api/webhooks/composio", content=b"{}")
    assert resp.status_code == 503


def test_unknown_account_is_acknowledged_and_dropped(composio_secret):
    body = _envelope("ca_does_not_exist")
    result = composio_webhook.handle(_sign(body), body)
    assert result["ok"] is True
    assert result.get("ignored") is True


def test_known_account_stores_message_once(composio_secret):
    workspace = "ws-composio-test"
    composio_client.save_connection(workspace, "ca_test_1", "owner@example.com",
                                    "ACTIVE")
    body = _envelope("ca_test_1", message_id="msg-abc")

    first = composio_webhook.handle(_sign(body), body)
    assert first["ok"] is True
    assert first["workspace_id"] == workspace

    # At-least-once delivery: the same message is not stored twice.
    second = composio_webhook.handle(_sign(body), body)
    assert second.get("duplicate") is True

    with __import__("app.db", fromlist=["connect"]).connect() as conn:
        rows = conn.execute(
            "SELECT id, source FROM emails WHERE workspace_id=? AND "
            "provider_message_id=?", (workspace, "msg-abc")).fetchall()
    assert len(rows) == 1
    assert rows[0]["source"] == "gmail"
    composio_client.clear(workspace)


def test_connection_maps_back_to_workspace(composio_secret):
    workspace = "ws-composio-map"
    composio_client.save_connection(workspace, "ca_map_1", "owner@example.com",
                                    "ACTIVE")
    assert composio_client.connection(workspace)["connected_account_id"] == "ca_map_1"
    assert composio_client.workspace_for_account("ca_map_1") == workspace
    composio_client.clear(workspace)
    assert composio_client.workspace_for_account("ca_map_1") is None


def test_forward_store_rejects_empty_message():
    assert inbound.store_forward("local", "", "s", "b", "forward") is None
    assert inbound.store_forward("local", "a@b.c", "s", "  ", "forward") is None


# --- Gmail scope check -------------------------------------------------------
# Google's granular consent starts every Gmail checkbox unchecked. An account
# can therefore be ACTIVE with no mailbox access; it must not read as connected.

def _account(scopes: str, status: str = "ACTIVE") -> dict:
    return {"status": status,
            "state": {"val": {"scope": scopes,
                              "displayName": "owner@example.com"}}}


def test_sign_in_scopes_alone_are_not_gmail_access():
    account = _account("openid https://www.googleapis.com/auth/userinfo.email "
                       "https://www.googleapis.com/auth/userinfo.profile")
    assert composio_client.access_missing(account) is True
    assert composio_client.has_mail_access(account) is False


def test_mail_google_com_counts_as_access():
    account = _account("openid https://mail.google.com/")
    assert composio_client.has_mail_access(account) is True
    assert composio_client.access_missing(account) is False


def test_gmail_readonly_counts_as_access():
    account = _account("https://www.googleapis.com/auth/gmail.readonly")
    assert composio_client.has_mail_access(account) is True


def test_gmail_modify_alone_is_not_enough_to_read():
    # gmail.modify is not the scope we ask for; treat it as unverified rather
    # than assuming it implies read access.
    account = _account("https://www.googleapis.com/auth/gmail.modify")
    assert composio_client.access_missing(account) is True


def test_scope_list_form_is_understood():
    account = {"status": "ACTIVE",
               "state": {"val": {"scope": ["https://mail.google.com/"]}}}
    assert composio_client.has_mail_access(account) is True


def test_no_scopes_reported_is_not_a_missing_scope_claim():
    # If Composio does not report scopes we cannot assert they are missing;
    # the trigger attempt is what will fail, not this check.
    account = {"status": "ACTIVE", "state": {"val": {}}}
    assert composio_client.access_missing(account) is False


def test_status_reports_missing_scope_as_not_connected(monkeypatch):
    workspace = "ws-scope-test"
    composio_client.save_connection(workspace, "ca_scope_1", "owner@example.com")
    monkeypatch.setattr(
        composio_client, "account_status",
        lambda account_id: _account(
            "openid https://www.googleapis.com/auth/userinfo.email"))
    refreshed = composio_client.refresh_status(workspace)
    assert refreshed["connected"] is False
    assert refreshed["status"] == "MISSING_GMAIL_SCOPE"
    assert refreshed["scope_missing"] is True
    composio_client.clear(workspace)


def test_status_is_connected_with_mail_scope(monkeypatch):
    workspace = "ws-scope-test-2"
    composio_client.save_connection(workspace, "ca_scope_2", "owner@example.com")
    monkeypatch.setattr(
        composio_client, "account_status",
        lambda account_id: _account("openid https://mail.google.com/"))
    refreshed = composio_client.refresh_status(workspace)
    assert refreshed["connected"] is True
    assert refreshed["scope_missing"] is False
    assert refreshed["email"] == "owner@example.com"
    composio_client.clear(workspace)
