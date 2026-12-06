import json
import sys

sys.path.insert(0, r"C:\Users\zines\projects\mailroom\backend")
sys.stdout.reconfigure(encoding="utf-8", errors="replace")

from dotenv import load_dotenv

load_dotenv(r"C:\Users\zines\projects\mailroom\backend\.env")

from app.db import connect

with connect() as conn:
    print("runs:", [(r["id"], r["workspace_id"], r["status"])
                    for r in conn.execute("SELECT id,workspace_id,status FROM runs ORDER BY id")])
    print("usage steps:")
    for step in conn.execute(
            "SELECT run_id,node,detail FROM run_steps "
            "WHERE node='llm_usage' OR status='failed' ORDER BY run_id,seq"):
        print(" ", dict(step))
    print("drafts:", [(d["id"], d["workspace_id"], d["status"])
                      for d in conn.execute("SELECT id,workspace_id,status FROM drafts ORDER BY id")])
