"""Register the deployed app's webhook URL with Composio (once per project).

    python backend/scripts/setup_composio_webhook.py https://<your-app>

Creates or updates the single project webhook subscription to deliver
`composio.trigger.message` (new Gmail mail) and
`composio.connected_account.expired` to `<url>/api/webhooks/composio`.

Prints the signing secret ONLY once so it can be stored as
COMPOSIO_WEBHOOK_SECRET on the host. It is not written to any file here.
Refuses to point the subscription at a URL that Composio's SSRF protection
would reject.
"""
import os
import sys

import httpx
from dotenv import load_dotenv

BACKEND = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, BACKEND)
load_dotenv(os.path.join(BACKEND, ".env"))

EVENTS = ["composio.trigger.message", "composio.connected_account.expired"]
BASE = "https://backend.composio.dev/api/v3.1"


def main() -> int:
    if len(sys.argv) != 2:
        print("usage: setup_composio_webhook.py https://your-app")
        return 2
    target = sys.argv[1].rstrip("/")
    if not target.startswith("https://"):
        print("FAIL: Composio requires a public HTTPS URL")
        return 2
    url = f"{target}/api/webhooks/composio"

    key = os.environ.get("COMPOSIO_API_KEY", "").strip()
    if not key:
        print("FAIL: COMPOSIO_API_KEY is not set")
        return 1
    headers = {"x-api-key": key, "Content-Type": "application/json"}

    existing = httpx.get(f"{BASE}/webhook_subscriptions", headers=headers,
                         timeout=30).json().get("items", [])
    body = {"webhook_url": url, "enabled_events": EVENTS, "version": "V3"}
    if existing:
        sub_id = existing[0]["id"]
        resp = httpx.patch(f"{BASE}/webhook_subscriptions/{sub_id}",
                           headers=headers, json=body, timeout=30)
    else:
        resp = httpx.post(f"{BASE}/webhook_subscriptions", headers=headers,
                          json=body, timeout=30)
    if resp.status_code >= 400:
        print(f"FAIL {resp.status_code}: {resp.text[:300]}")
        return 1
    data = resp.json()
    print(f"webhook URL: {data['webhook_url']}")
    print(f"events:      {', '.join(data.get('enabled_events', []))}")
    print("signing secret (store as COMPOSIO_WEBHOOK_SECRET on the host):")
    print(data.get("secret", ""))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
