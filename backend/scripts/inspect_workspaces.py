import sys

sys.path.insert(0, r"C:\Users\zines\projects\mailroom\backend")
sys.stdout.reconfigure(encoding="utf-8", errors="replace")

from dotenv import load_dotenv

load_dotenv(r"C:\Users\zines\projects\mailroom\backend\.env")

from app.db import connect

with connect() as conn:
    print("runs by workspace:")
    for row in conn.execute(
            "SELECT workspace_id, COUNT(*) n, MIN(started_at) first, MAX(started_at) last "
            "FROM runs GROUP BY workspace_id"):
        print(" ", dict(row))
    print("emails by workspace:")
    for row in conn.execute(
            "SELECT workspace_id, COUNT(*) n FROM emails GROUP BY workspace_id"):
        print(" ", dict(row))
    print("kb by workspace:")
    for row in conn.execute(
            "SELECT workspace_id, COUNT(*) n FROM kb_docs GROUP BY workspace_id"):
        print(" ", dict(row))
