"""Measure real Groq usage for one live email.

Runs the actual LangGraph workflow (no mocks) against a throwaway SQLite
database, so it never touches the app's data. Prints the per-call token
usage Groq reports, which is what the daily cap in docs/DECISIONS.md is
based on.

Usage:
    cd backend
    python scripts/measure_live.py

Requires GROQ_API_KEY in backend/.env (loaded by app.config).
"""
import os
import shutil
import sys
import tempfile
from pathlib import Path

# Windows consoles default to cp1252; the drafts are French/Arabic.
sys.stdout.reconfigure(encoding="utf-8", errors="replace")

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))

# Throwaway DB + checkpoints before app.config is imported.
work = Path(tempfile.gettempdir()) / "mailroom-measure"
shutil.rmtree(work, ignore_errors=True)
work.mkdir(parents=True)
os.environ["MAILROOM_DB_PATH"] = str(work / "mailroom.db")
os.environ["MAILROOM_CHECKPOINTS_PATH"] = str(work / "checkpoints.db")
os.environ.setdefault("MAILROOM_MODE", "live")

from dotenv import load_dotenv  # noqa: E402

load_dotenv(BACKEND / ".env")

from agent.usage import usage  # noqa: E402
from app import kb  # noqa: E402
from app.config import settings  # noqa: E402
from app.db import connect, init_db, utcnow_iso  # noqa: E402
from app.graph_runner import create_run, run_workflow  # noqa: E402

SAMPLE = {
    "sender": "salma.elfassi@example.com",
    "subject": "Délais et frais de livraison à Casablanca",
    "body": (
        "Bonjour,\n\n"
        "Je souhaite commander le vase Atlas. Quels sont les délais de "
        "livraison à Casablanca et les frais de port ? Livrez-vous le "
        "samedi ?\n\nMerci,\nSalma"
    ),
}


def main() -> int:
    if not settings.llm_available:
        print("GROQ_API_KEY is not set — nothing to measure.")
        return 1
    print(f"mode={settings.mode} model={settings.model}")

    init_db()
    kb.add_doc(
        "Livraison",
        (BACKEND / "demo_kb" / "livraison.txt").read_text(encoding="utf-8"),
        source="Livraison",
    )
    with connect() as conn:
        row = conn.execute(
            """INSERT INTO emails(workspace_id, thread_id, sender, subject, snippet,
                   body, category, status, received_at, source)
               VALUES ('local', ?, ?, ?, ?, ?, '', 'new', ?, 'paste') RETURNING id""",
            ("measure-thread", SAMPLE["sender"], SAMPLE["subject"],
             " ".join(SAMPLE["body"].split())[:140], SAMPLE["body"],
             utcnow_iso()),
        ).fetchone()
        email_id = row[0]

    run = create_run("local")
    run_workflow(run["id"], "local")
    # run_workflow resets usage at the start; history holds this run's calls.
    stats = usage.snapshot()
    history = list(usage.history)

    with connect() as conn:
        steps = conn.execute(
            "SELECT node, detail, status FROM run_steps WHERE run_id=? ORDER BY seq",
            (run["id"],)).fetchall()
        draft = conn.execute(
            "SELECT category, body FROM drafts WHERE workspace_id='local' "
            "ORDER BY id DESC LIMIT 1").fetchone()

    print("\n--- run steps ---")
    for step in steps:
        print(f"{step['node']:<24} {step['status']:<7} {step['detail']}")

    print("\n--- Groq calls (tokens) ---")
    for index, call in enumerate(history, 1):
        print(f"{index}: in={call['input_tokens']:<6} out={call['output_tokens']:<5} "
              f"(reasoning {call['reasoning_tokens']}) total={call['total_tokens']}")
    print(f"\nTOTAL for 1 email: {stats['calls']} calls, "
          f"{stats['total_tokens']} tokens "
          f"({stats['input_tokens']} in / {stats['output_tokens']} out, "
          f"{stats['reasoning_tokens']} reasoning)")

    if draft:
        print(f"\ncategory={draft['category']}\n")
        print(draft["body"])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
