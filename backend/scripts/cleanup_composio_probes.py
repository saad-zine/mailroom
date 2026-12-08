"""One-off: remove the throwaway Composio probes created while verifying.

Deletes every connected account that belongs to a workspace starting with
"ws-probe", and leaves the webhook subscription alone (it is reused).
"""
import os

import httpx
from dotenv import load_dotenv

BACKEND = r"C:\Users\zines\projects\mailroom\backend"
load_dotenv(os.path.join(BACKEND, ".env"))

h = {"x-api-key": os.environ["COMPOSIO_API_KEY"]}

resp = httpx.get("https://backend.composio.dev/api/v3.1/connected_accounts",
                 headers=h, params={"toolkit_slugs": "gmail"}, timeout=30)
accounts = resp.json().get("items", [])
print("found:", [(a["id"], a["status"]) for a in accounts])

for account in accounts:
    listed = httpx.get(
        f"https://backend.composio.dev/api/v3.1/connected_accounts/{account['id']}",
        headers=h, timeout=30).json()
    # user_id is redacted from the list call but not from this one.
    if str(listed.get("user_id", "")).startswith("ws-probe"):
        gone = httpx.delete(
            f"https://backend.composio.dev/api/v3.1/connected_accounts/{account['id']}",
            headers=h, timeout=30)
        print("deleted", account["id"], gone.status_code)
    else:
        print("kept", account["id"], "user_id:", listed.get("user_id"))
