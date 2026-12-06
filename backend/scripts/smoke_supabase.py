import sys

sys.path.insert(0, r"C:\Users\zines\projects\mailroom\backend")

from dotenv import load_dotenv

load_dotenv(r"C:\Users\zines\projects\mailroom\backend\.env")

from app.db import connect, init_db, utcnow_iso

init_db()
workspace = "__smoke__"
with connect() as conn:
    conn.execute(
        "DELETE FROM kb_chunks WHERE workspace_id=?", (workspace,))
    conn.execute(
        "DELETE FROM kb_docs WHERE workspace_id=?", (workspace,))
    row = conn.execute(
        "INSERT INTO kb_docs(workspace_id, name, chunks, created_at) "
        "VALUES (?, ?, ?, ?) RETURNING id",
        (workspace, "smoke.txt", 1, utcnow_iso()),
    ).fetchone()
    doc_id = row[0]
    conn.execute(
        "INSERT INTO kb_chunks(workspace_id, doc_id, chunk_text, source) "
        "VALUES (?, ?, ?, ?)",
        (workspace, doc_id, "pooler smoke test", "smoke.txt"),
    )

with connect() as conn:
    found = conn.execute(
        "SELECT chunk_text FROM kb_chunks WHERE workspace_id=? AND doc_id=?",
        (workspace, doc_id),
    ).fetchone()
    print("read back:", found[0])

with connect() as conn:
    conn.execute("DELETE FROM kb_chunks WHERE workspace_id=?", (workspace,))
    conn.execute("DELETE FROM kb_docs WHERE workspace_id=?", (workspace,))
    left = conn.execute(
        "SELECT COUNT(*) FROM kb_docs WHERE workspace_id=?", (workspace,)
    ).fetchone()[0]
print("cleaned up:", left == 0)
