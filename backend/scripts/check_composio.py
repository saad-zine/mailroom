"""Check the Composio side of Gmail intake, without touching hosted data.

    python backend/scripts/check_composio.py
    python backend/scripts/check_composio.py --connect-workspace ws-demo

Verifies, in order: the project key, the managed Gmail auth config (creating it
if the project has none), a Connect Link for a workspace, and the webhook
subscription that delivers new-mail events.

This never prints the API key or the webhook secret.
"""
import argparse
import os
import sys

import httpx
from dotenv import load_dotenv

BACKEND = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, BACKEND)
load_dotenv(os.path.join(BACKEND, ".env"))

from app import composio_client  # noqa: E402
from app.config import settings  # noqa: E402

h = {"x-api-key": settings.composio_api_key, "Content-Type": "application/json"}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--connect-workspace", default="",
                        help="create a real Gmail Connect Link for this workspace id")
    args = parser.parse_args()

    if not settings.composio_api_key:
        print("FAIL: COMPOSIO_API_KEY is empty in backend/.env")
        return 1
    print("1. api key            ok")

    config_id = composio_client.auth_config_id()
    print(f"2. gmail auth config  {config_id} (Composio-managed)")

    if args.connect_workspace:
        link = composio_client.connect_link(
            args.connect_workspace, "https://example.com/app?view=settings")
        print(f"3. connect link       {link.get('redirect_url')}")
        print(f"   account           {link.get('connected_account_id')}")
    else:
        print("3. connect link       skipped (pass --connect-workspace)")

    subs = httpx.get("https://backend.composio.dev/api/v3.1/webhook_subscriptions",
                     headers=h, timeout=30).json().get("items", [])
    if subs:
        sub = subs[0]
        print(f"4. webhook            {sub['webhook_url']}")
        print(f"   events             {', '.join(sub.get('enabled_events', []))}")
    else:
        print("4. webhook            none yet - set it after the app is deployed:")
        print("   POST /api/v3.1/webhook_subscriptions {webhook_url:")
        print("   https://<app>/api/webhooks/composio, version: V3}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
