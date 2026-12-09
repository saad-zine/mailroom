"""Mailroom backend tests (FastAPI TestClient).

The session client runs in explicit mock mode (see conftest.py) so the
workflow, approval gate and KB are covered end to end with the demo
engine. The live-mode tests below assert the opposite: with no key the
app is honest about it — live mode reports the missing key, refuses to
run, and never seeds fake mail.
"""
import io
import tempfile
import time
from pathlib import Path

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from jwt import PyJWK

from app import kb
from app.config import settings
from app.mock_engine import categorize


def test_tests_never_touch_the_hosted_database(client):
    # conftest blanks DATABASE_URL/SUPABASE_URL even when backend/.env has
    # a real project; a green suite must not have touched hosted data.
    assert settings.database_url == ""
    assert settings.auth_enabled is False


def test_health_returns_200_mode_mock(client):
    resp = client.get("/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["mode"] == "mock"
    assert data["demo"] is True
    assert data["gmail_connected"] is False


def test_mock_categorize_routing_all_four_categories(client):
    assert categorize("Quels sont les délais de livraison et les frais de "
                      "port ?") == "product_enquiry"
    assert categorize("Deux bols sont arrivés cassés, je veux un "
                      "remboursement") == "customer_complaint"
    assert categorize("Bravo pour l'emballage, continuez comme ça") \
        == "customer_feedback"
    assert categorize("CONGRATULATIONS you won a crypto lottery prize, "
                      "claim your reward") == "unrelated"
    # The seeded inbox itself covers all four categories.
    resp = client.get("/api/emails?limit=50")
    assert resp.status_code == 200
    cats = {e["category"] for e in resp.json()["emails"]}
    assert cats == {"product_enquiry", "customer_complaint",
                    "customer_feedback", "unrelated"}


def test_mock_run_completes_end_to_end_and_produces_pending_drafts(client):
    run = client.get(f"/api/runs/{client.run_id}").json()
    assert run["status"] == "completed"
    nodes = {s["node"] for s in run["steps"]}
    # The 9-node workflow ran: load, categorize, RAG for product mail,
    # writer, proofreader, queue.
    for expected in ("load_inbox_emails", "categorize_email",
                     "construct_rag_queries", "retrieve_from_rag",
                     "email_writer", "email_proofreader", "send_email"):
        assert expected in nodes, f"missing node {expected} in {nodes}"
    drafts = client.get("/api/drafts?status=pending").json()["drafts"]
    # 8 seeded emails minus 1 unrelated (skipped) = 7 pending drafts.
    assert len(drafts) == 7, drafts
    assert all(d["status"] == "pending" for d in drafts)
    assert all(d["proofreader_feedback"] for d in drafts)
    assert all("Maison Nour" in d["body"] for d in drafts)


def test_approve_records_decision_and_second_approve_409(client):
    drafts = client.get("/api/drafts?status=pending").json()["drafts"]
    draft_id = drafts[0]["id"]
    resp = client.post(f"/api/drafts/{draft_id}/approve",
                       json={"note": "looks good"})
    assert resp.status_code == 200, resp.text
    assert resp.json()["draft"]["status"] == "approved"
    # Decision recorded.
    stats = client.get("/api/stats").json()
    assert stats["approved"] >= 1
    # Second approve must fail.
    resp2 = client.post(f"/api/drafts/{draft_id}/approve", json={})
    assert resp2.status_code == 409


def test_reject_blocks_sending(client):
    drafts = client.get("/api/drafts?status=pending").json()["drafts"]
    draft_id = drafts[0]["id"]
    resp = client.post(f"/api/drafts/{draft_id}/reject",
                       json={"reason": "wrong tone, do not send"})
    assert resp.status_code == 200, resp.text
    assert resp.json()["draft"]["status"] == "rejected"
    # A rejected draft can NEVER be approved afterwards.
    resp2 = client.post(f"/api/drafts/{draft_id}/approve", json={})
    assert resp2.status_code == 409
    assert client.get(f"/api/drafts/{draft_id}").json()["draft"]["status"] \
        == "rejected"
    # No Gmail draft was created (mock mode, Gmail not connected).
    assert client.get("/health").json()["gmail_connected"] is False


def test_kb_upload_and_retrieve_returns_seed_content(client):
    # Seed content is retrievable: the demo KB is seeded in mock mode.
    hits = kb.retrieve("retour 14 jours article cassé", k=5)
    assert hits, "KB retrieve returned nothing for a returns query"
    assert any("14 jours" in h["chunk"] for h in hits), hits
    assert any(h["source"] == "Retours" for h in hits), hits
    # Upload a new doc, then retrieve it.
    resp = client.post(
        "/api/kb/upload",
        files={"file": ("support-note.txt",
                        io.BytesIO(b"Zebra support note: the refund window "
                                   b"is thirty days for Pro plan customers."),
                        "text/plain")},
    )
    assert resp.status_code == 200, resp.text
    assert resp.json()["chunks"] >= 1
    hits = kb.retrieve("refund window thirty days zebra")
    assert any("Zebra support note" in h["chunk"] for h in hits), hits
    docs = client.get("/api/kb").json()["docs"]
    assert any(d["name"] == "support-note.txt" for d in docs)


def test_kb_reindex_works_from_stored_text(client):
    # Re-index must rebuild from the database, not the filesystem: Vercel's
    # function bundle is read-only and a filesystem scan could pull in other
    # workspaces' uploads.
    resp = client.post("/api/kb/reindex")
    assert resp.status_code == 200, resp.text
    docs = client.get("/api/kb").json()["docs"]
    assert any(d["name"] == "support-note.txt" for d in docs), docs
    hits = kb.retrieve("refund window thirty days zebra")
    assert any("Zebra support note" in h["chunk"] for h in hits), hits


def test_kb_reindex_is_workspace_isolated():
    workspace_a = "__kb_iso_a__"
    workspace_b = "__kb_iso_b__"
    kb.add_doc(
        "private-a.txt",
        "zqxprivate only workspace A should ever retrieve this.",
        workspace=workspace_a,
    )
    kb.add_doc(
        "private-b.txt",
        "zqxprivate B document stays in workspace B.",
        workspace=workspace_b,
    )
    try:
        rebuilt_b = kb.reindex(workspace_b)
        assert [d["name"] for d in rebuilt_b] == ["private-b.txt"]
        assert kb.retrieve("zqxprivate", workspace=workspace_a), \
            "re-indexing B must not remove A's document"
        # A's private text must not leak into B.
        assert not any(
            "workspace A" in hit["chunk"]
            for hit in kb.retrieve("zqxprivate", workspace=workspace_b)
        )
    finally:
        for workspace in (workspace_a, workspace_b):
            for doc in kb.list_docs(workspace):
                kb.delete_doc(doc["id"], workspace)


def test_kb_delete_removes_doc_and_chunks(client):
    # Regression: deleting the doc before its chunks hit the FK and
    # returned 500, so the Knowledge page's Delete button never worked.
    resp = client.post(
        "/api/kb/upload",
        files={"file": ("delete-me.txt",
                        io.BytesIO(b"zqxdelete marker for the delete test"),
                        "text/plain")},
    )
    assert resp.status_code == 200, resp.text
    doc_id = resp.json()["id"]
    assert kb.retrieve("zqxdelete")

    resp = client.delete(f"/api/kb/{doc_id}")
    assert resp.status_code == 200, resp.text
    docs = client.get("/api/kb").json()["docs"]
    assert not any(d["id"] == doc_id for d in docs)
    assert not kb.retrieve("zqxdelete")


def test_edit_draft_while_pending(client):
    drafts = client.get("/api/drafts?status=pending").json()["drafts"]
    draft_id = drafts[0]["id"]
    resp = client.put(f"/api/drafts/{draft_id}",
                      json={"body": "Dear Customer,\n\nEdited body.\n\nBest regards,\nThe Maison Nour team"})
    assert resp.status_code == 200, resp.text
    assert resp.json()["draft"]["body"].startswith("Dear Customer")


def test_stats_shape(client):
    stats = client.get("/api/stats").json()
    assert stats["total_emails"] == 8
    assert stats["by_category"]["product_enquiry"] == 3
    assert stats["by_category"]["customer_complaint"] == 2
    assert stats["by_category"]["customer_feedback"] == 2
    assert stats["by_category"]["unrelated"] == 1
    assert stats["pending_drafts"] + stats["approved"] + stats["rejected"] == 7


# ---------------------------------------------------------------- live mode
# These tests flip the (module-level) settings to live with no key and
# assert the app is honest about it instead of silently faking results.
# monkeypatch restores the settings after each test, so the mock-mode
# session client above is unaffected.

def test_live_mode_without_key_reports_setup(client, monkeypatch):
    monkeypatch.setattr(settings, "mode_setting", "live")
    monkeypatch.setattr(settings, "groq_api_key", "")
    health = client.get("/health").json()
    assert health["mode"] == "live"
    assert health["llm_available"] is False
    assert "GROQ_API_KEY" in health["missing_keys"]
    assert health["setup_hint"] and "GROQ_API_KEY" in health["setup_hint"]
    assert health["demo"] is False
    cfg = client.get("/api/settings").json()
    assert cfg["mode"] == "live"
    assert cfg["llm_available"] is False


def test_live_mode_without_key_refuses_runs(client, monkeypatch):
    monkeypatch.setattr(settings, "mode_setting", "live")
    monkeypatch.setattr(settings, "groq_api_key", "")
    resp = client.post("/api/runs")
    assert resp.status_code == 503, resp.text
    assert "GROQ_API_KEY" in resp.json()["detail"]


def test_seed_all_skips_mock_emails_in_live_mode(monkeypatch):
    from app import seed as seed_mod

    calls: list[int] = []

    def _counting_seed() -> int:
        calls.append(1)
        return 7

    monkeypatch.setattr(seed_mod, "seed_emails", _counting_seed)
    monkeypatch.setattr(settings, "mode_setting", "live")
    seed_mod.seed_all()
    assert calls == [], "live mode must not seed fake inbox emails"
    monkeypatch.setattr(settings, "mode_setting", "mock")
    seed_mod.seed_all()
    assert calls == [1], "explicit mock mode still seeds the demo inbox"


def test_nodes_raise_clear_error_without_llm_in_live_mode():
    """A node with no LLM chain and no fallback raises a setup error
    naming the missing key — it never silently produces a template draft."""
    from agent.nodes import Nodes
    from agent.state import Email

    nodes = Nodes(fallback=None)  # live mode: no mock fallback
    assert nodes.agents.categorize_email is None  # no GROQ_API_KEY here
    email = Email(
        id="1", threadId="t", messageId="", references="",
        sender="a@example.com", subject="Pricing?",
        body="What does the Pro plan cost?")
    state = {
        "emails": [email],
        "current_email": email,
        "email_category": "product_enquiry",
        "generated_email": "",
        "rag_queries": [],
        "retrieved_documents": "",
        "writer_messages": [],
        "sendable": False,
        "trials": 0,
    }
    with pytest.raises(RuntimeError, match="GROQ_API_KEY"):
        nodes.categorize_email(state)
    with pytest.raises(RuntimeError, match="GROQ_API_KEY"):
        nodes.write_draft_email(state)


# ---------------------------------------------------------------- paste intake
# Phase 2 starts here: an email can enter without Gmail. These run after
# the seeded-inbox assertions above, so the totals they change do not
# affect them.

def test_transaction_pooler_disables_prepared_statements():
    from app.db import _is_transaction_pooler

    assert _is_transaction_pooler(
        "postgresql://postgres.abc:secret@aws-0-eu-west-3.pooler.supabase.com:6543/postgres")
    assert not _is_transaction_pooler(
        "postgresql://postgres:secret@db.abc.supabase.co:5432/postgres")
    assert not _is_transaction_pooler("not a url")


def test_checkpoints_use_tmp_on_vercel(monkeypatch):
    # The Vercel function bundle is read-only; writing checkpoints next to
    # the app would fail. Vercel sets VERCEL=1.
    from app.config import _checkpoints_path

    monkeypatch.delenv("MAILROOM_CHECKPOINTS_PATH", raising=False)
    monkeypatch.setenv("VERCEL", "1")
    path = _checkpoints_path()
    assert path.parent == Path(tempfile.gettempdir())
    monkeypatch.delenv("VERCEL", raising=False)
    assert _checkpoints_path().name == "checkpoints.db"


def test_bearer_token_without_backend_auth_is_refused(client, monkeypatch):
    # Frontend configured with Supabase, backend not: accepting the token
    # would put every user in the shared 'local' workspace.
    monkeypatch.setattr(settings, "supabase_url", "")
    monkeypatch.setattr(settings, "auth_enabled", False)
    resp = client.get("/api/emails", headers={"Authorization": "Bearer anything"})
    assert resp.status_code == 503
    assert "SUPABASE_URL" in resp.json()["detail"]


def test_gmail_connect_says_when_oauth_is_not_configured(client, monkeypatch):
    monkeypatch.setattr(settings, "google_client_id", "")
    monkeypatch.setattr(settings, "google_client_secret", "")
    monkeypatch.setattr(settings, "gmail_redirect_uri", "")
    resp = client.get("/api/gmail/connect")
    assert resp.status_code == 503
    assert "not configured" in resp.json()["detail"]


def test_gmail_connect_refuses_without_token_encryption_key(client, monkeypatch):
    monkeypatch.setattr(settings, "google_client_id", "client-id")
    monkeypatch.setattr(settings, "google_client_secret", "client-secret")
    monkeypatch.setattr(settings, "gmail_redirect_uri", "http://localhost/api/gmail/callback")
    monkeypatch.setattr(settings, "token_encryption_key", "")
    resp = client.get("/api/gmail/connect")
    assert resp.status_code == 503
    assert "MAILROOM_TOKEN_KEY" in resp.json()["detail"]


def test_gmail_callback_returns_to_the_app_settings_view(client, monkeypatch):
    monkeypatch.setattr(settings, "app_url", "https://example.test")
    resp = client.get("/api/gmail/callback?error=access_denied",
                      follow_redirects=False)
    assert resp.status_code == 302
    assert resp.headers["location"] == (
        "https://example.test/app?view=settings&gmail=error")


def test_forward_address_is_unique_and_round_trips(client, monkeypatch):
    from app import inbound

    monkeypatch.setattr(settings, "inbound_domain", "inbound.example.test")
    monkeypatch.setattr(settings, "inbound_secret", "forward-secret")
    first = inbound.address_for("workspace-a")
    second = inbound.address_for("workspace-a")
    other = inbound.address_for("workspace-b")
    assert first == second
    assert first != other
    assert first.endswith("@inbound.example.test")
    assert inbound.workspace_for_address(first) == "workspace-a"


def test_inbound_webhook_rejects_bad_secret_and_unknown_address(client, monkeypatch):
    from app import inbound

    monkeypatch.setattr(settings, "inbound_domain", "inbound.example.test")
    monkeypatch.setattr(settings, "inbound_secret", "forward-secret")
    address = inbound.address_for("workspace-forward")
    payload = {"to": address, "from": "customer@example.com",
               "subject": "Question", "text": "Bonjour"}
    assert client.post("/api/inbound/email", json=payload).status_code == 401
    assert client.post("/api/inbound/email", json=payload,
                       headers={"X-Inbound-Secret": "wrong"}).status_code == 401
    unknown = dict(payload, to="abcdef1234@inbound.example.test")
    assert client.post("/api/inbound/email", json=unknown,
                       headers={"X-Inbound-Secret": "forward-secret"}).status_code == 404


def test_inbound_webhook_stores_and_processes_a_forwarded_email(client, monkeypatch):
    from app import inbound

    monkeypatch.setattr(settings, "inbound_domain", "inbound.example.test")
    monkeypatch.setattr(settings, "inbound_secret", "forward-secret")
    address = inbound.address_for("workspace-forward")
    response = client.post(
        "/api/inbound/email",
        headers={"X-Inbound-Secret": "forward-secret"},
        json={
            "to": address,
            "from": "Salma <salma@example.com>",
            "subject": "Délais de livraison à Casablanca",
            "text": "Bonjour, quels sont les délais de livraison à Casablanca ?",
        },
    )
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["workspace_id"] == "workspace-forward"
    assert body["processed"] is True

    from app.db import connect as db_connect

    with db_connect() as conn:
        row = conn.execute(
            "SELECT source, status FROM emails WHERE id=?", (body["id"],)).fetchone()
        draft = conn.execute(
            "SELECT status, category FROM drafts WHERE email_id=?",
            (body["id"],)).fetchone()
    assert row["source"] == "forward"
    assert row["status"] == "drafted"
    assert draft["status"] == "pending"
    assert draft["category"] == "product_enquiry"


def test_paste_email_rejects_missing_body(client):
    resp = client.post("/api/emails", json={
        "sender": "salma@example.com", "subject": "Question", "body": "   "})
    assert resp.status_code == 422, resp.text
    resp = client.post("/api/emails", json={
        "sender": "not-an-address", "subject": "Question", "body": "Bonjour"})
    assert resp.status_code == 422, resp.text


_TEST_SECRET = "test-secret-0123456789abcdef0123456789abcdef"


def _token(sub: str, email: str) -> str:
    return jwt.encode(
        {"sub": sub, "email": email, "aud": "authenticated"},
        _TEST_SECRET,
        algorithm="HS256",
    )


def test_tenant_isolation_with_two_signed_tokens(client, monkeypatch):
    # The Phase 1 acceptance criterion: two users must not see each
    # other's data. HS256 keeps this test independent of a live Supabase
    # project; the hosted path verifies the same claims via JWKS.
    monkeypatch.setattr(settings, "supabase_url", "https://test.supabase.co")
    monkeypatch.setattr(settings, "supabase_jwt_secret", _TEST_SECRET)
    monkeypatch.setattr(settings, "auth_enabled", True)
    alice = {"Authorization": f"Bearer {_token('user-alice', 'alice@example.com')}"}
    bob = {"Authorization": f"Bearer {_token('user-bob', 'bob@example.com')}"}

    # No token: every data route refuses.
    assert client.get("/api/emails").status_code == 401
    assert client.post("/api/emails", json={
        "sender": "x@example.com", "subject": "x", "body": "x"}).status_code == 401

    created = client.post("/api/emails", headers=alice, json={
        "sender": "salma@example.com",
        "subject": "Livraison à Casablanca",
        "body": "Bonjour, quels sont les délais de livraison à Casablanca ?",
    })
    assert created.status_code == 201, created.text
    email_id = created.json()["email"]["id"]
    assert client.get("/api/me", headers=alice).json()["id"] == "user-alice"

    # Bob sees none of Alice's mail and cannot fetch it by id.
    assert client.get("/api/emails", headers=bob).json()["emails"] == []
    assert client.get(f"/api/emails/{email_id}", headers=bob).status_code == 404

    # Alice can process it; Bob still sees no drafts.
    run = client.post("/api/runs", headers=alice)
    assert run.status_code == 200, run.text
    drafts = client.get("/api/drafts?status=", headers=alice).json()["drafts"]
    assert any(d["email_id"] == email_id for d in drafts), drafts
    assert client.get("/api/drafts?status=", headers=bob).json()["drafts"] == []
    draft_id = next(d["id"] for d in drafts if d["email_id"] == email_id)
    assert client.get(f"/api/drafts/{draft_id}", headers=bob).status_code == 404


def test_hosted_token_verification_accepts_es256(monkeypatch):
    # New Supabase projects sign with ES256 (P-256), not RS256. The old
    # hardcoded RS256 rejected every hosted login. Sign an ES256 token
    # whose JWKS contains the public key and verify the claims.
    from app import auth

    key = ec.generate_private_key(ec.SECP256R1())
    public = PyJWK.from_dict({
        "kty": "EC",
        "crv": "P-256",
        "x": jwt.utils.base64url_encode(
            key.public_key().public_numbers().x.to_bytes(32, "big")).decode(),
        "y": jwt.utils.base64url_encode(
            key.public_key().public_numbers().y.to_bytes(32, "big")).decode(),
        "alg": "ES256",
        "kid": "test-kid",
    })
    now = int(time.time())
    token = jwt.encode(
        {
            "sub": "user-1", "email": "user@example.com", "aud": "authenticated",
            "iss": "https://test.supabase.co/auth/v1", "iat": now, "exp": now + 300,
        },
        key,
        algorithm="ES256",
        headers={"kid": "test-kid"},
    )

    class _Client:
        def __init__(self, url):
            self.url = url

        def get_signing_key_from_jwt(self, _token):
            return public

    monkeypatch.setattr(settings, "supabase_url", "https://test.supabase.co")
    monkeypatch.setattr(settings, "supabase_jwt_secret", "")
    monkeypatch.setattr(auth.jwt, "PyJWKClient", _Client)
    claims = auth.verify_token(token)
    assert claims["sub"] == "user-1"


def test_paste_email_joins_the_queue_and_gets_a_draft(client):
    before = client.get("/api/stats").json()["total_emails"]
    resp = client.post("/api/emails", json={
        "sender": "salma.elfassi@example.com",
        "subject": "Délais de livraison à Casablanca",
        "body": "Bonjour, quels sont les délais de livraison à Casablanca ? "
                "Livrez-vous le samedi ? Merci, Salma",
    })
    assert resp.status_code == 201, resp.text
    email = resp.json()["email"]
    assert email["sender"] == "salma.elfassi@example.com"
    assert email["status"] == "new"
    assert client.get("/api/stats").json()["total_emails"] == before + 1

    # The pasted email is processed by the same workflow as synced mail.
    run = client.post("/api/runs")
    assert run.status_code == 200, run.text
    detail = client.get(f"/api/emails/{email['id']}").json()
    assert detail["draft"] is not None
    assert detail["draft"]["status"] == "pending"
    assert detail["draft"]["category"] == "product_enquiry"
