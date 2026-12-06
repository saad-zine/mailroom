import sys

sys.path.insert(0, r"C:\Users\zines\projects\mailroom\backend")
sys.stdout.reconfigure(encoding="utf-8", errors="replace")

from dotenv import load_dotenv

load_dotenv(r"C:\Users\zines\projects\mailroom\backend\.env")

from app.db import connect

with connect() as conn:
    rows = conn.execute(
        "SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname='public' "
        "AND tablename IN ('emails','drafts','decisions','kb_docs','kb_chunks',"
        "'runs','run_steps','gmail_connections','jobs','processed_messages',"
        "'audit_logs') ORDER BY tablename").fetchall()
    for row in rows:
        print(row["tablename"], "RLS:", row["rowsecurity"])
    policies = conn.execute(
        "SELECT tablename, policyname FROM pg_policies "
        "WHERE schemaname='public' ORDER BY tablename").fetchall()
    print("policies:", [(p["tablename"], p["policyname"]) for p in policies])
