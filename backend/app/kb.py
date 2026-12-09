"""Knowledge base: chunking, storage and keyword retrieval.

Chunks live in kb_chunks (doc_id, chunk_text, source); kb_docs.chunks is the
count. Retrieval here is a keyword-overlap retriever over those chunks so
RAG works with no API keys. When GOOGLE_API_KEY is set, the live LangGraph
agents use a Chroma vector store instead (see agent/agents.py); this module
is the always-available fallback.
"""
import re
from pathlib import Path

from .config import settings
from .db import connect, utcnow_iso

CHUNK_SIZE = 300
CHUNK_OVERLAP = 50
STOPWORDS = {
    "the", "a", "an", "and", "or", "of", "to", "in", "on", "for", "with",
    "is", "are", "was", "were", "it", "its", "you", "your", "we", "our",
    "how", "what", "does", "do", "can", "i", "me", "my", "this", "that",
    "about", "please", "hello", "hi", "thanks", "thank",
}


def chunk_text(text: str, chunk_size: int = CHUNK_SIZE,
               overlap: int = CHUNK_OVERLAP) -> list[str]:
    """Split text into overlapping chunks, preferring paragraph boundaries."""
    text = re.sub(r"\r\n?", "\n", text).strip()
    if not text:
        return []
    # Split on blank lines first, then pack paragraphs into chunks.
    paras = [p.strip() for p in text.split("\n\n") if p.strip()]
    chunks: list[str] = []
    current = ""
    for para in paras:
        if len(current) + len(para) + 2 <= chunk_size:
            current = f"{current}\n\n{para}".strip()
        else:
            if current:
                chunks.append(current)
            if len(para) > chunk_size:
                # Hard-split a very long paragraph with overlap.
                start = 0
                while start < len(para):
                    chunks.append(para[start:start + chunk_size])
                    start += chunk_size - overlap
                current = ""
            else:
                current = para
    if current:
        chunks.append(current)
    return chunks


def _insert_doc(conn, name: str, text: str, source: str | None,
                workspace: str) -> dict:
    chunks = chunk_text(text)
    src = source or name
    row = conn.execute(
        "INSERT INTO kb_docs(workspace_id, name, chunks, content, created_at) "
        "VALUES (?, ?, ?, ?, ?) RETURNING id",
        (workspace, name, len(chunks), text, utcnow_iso()),
    ).fetchone()
    doc_id = row[0]
    for chunk in chunks:
        conn.execute(
            "INSERT INTO kb_chunks(workspace_id, doc_id, chunk_text, source) "
            "VALUES (?, ?, ?, ?)",
            (workspace, doc_id, chunk, src),
        )
    return {"id": doc_id, "name": name, "chunks": len(chunks)}


def add_doc(name: str, text: str, source: str | None = None,
            workspace: str = "local") -> dict:
    """Store a doc and its chunks. Returns {id, name, chunks}."""
    with connect() as conn:
        return _insert_doc(conn, name, text, source, workspace)


def delete_doc(doc_id: int, workspace: str = "local") -> bool:
    with connect() as conn:
        # Chunks first: kb_chunks.doc_id has a foreign key to kb_docs, so
        # deleting the parent first fails with "FOREIGN KEY constraint
        # failed" (the old order made every Delete in the UI a 500).
        conn.execute(
            "DELETE FROM kb_chunks WHERE doc_id = ? AND workspace_id=?",
            (doc_id, workspace),
        )
        cur = conn.execute(
            "DELETE FROM kb_docs WHERE id = ? AND workspace_id=?", (doc_id, workspace)
        )
        return cur.rowcount > 0


def list_docs(workspace: str = "local") -> list[dict]:
    with connect() as conn:
        rows = conn.execute(
            "SELECT id, name, chunks, created_at FROM kb_docs "
            "WHERE workspace_id=? ORDER BY id",
            (workspace,),
        ).fetchall()
    return [dict(r) for r in rows]


def _tokens(text: str) -> set[str]:
    words = re.findall(r"[a-z0-9]+", text.lower())
    return {w for w in words if w not in STOPWORDS and len(w) > 2}


def retrieve(query: str, k: int = 3, workspace: str = "local") -> list[dict]:
    """Keyword-overlap retrieval. Returns [{chunk, source}].

    The source is the document name (e.g. 'Livraison'). The demo marker
    lives in the run and draft records, not in the source field.
    """
    query_tokens = _tokens(query)
    with connect() as conn:
        rows = conn.execute(
            "SELECT chunk_text, source FROM kb_chunks WHERE workspace_id=?",
            (workspace,),
        ).fetchall()
    scored = []
    for row in rows:
        overlap = len(query_tokens & _tokens(row["chunk_text"]))
        if overlap:
            scored.append((overlap, row["chunk_text"], row["source"]))
    scored.sort(key=lambda x: -x[0])
    return [
        {"chunk": chunk, "source": source}
        for _, chunk, source in scored[:k]
    ]


def seed_kb(workspace: str = "local") -> None:
    """Seed the demo KB (mock mode only) on first use (idempotent).

    Live workspaces start with an empty knowledge base; the user uploads
    their own documents. Seeding a fictional business into a real
    workspace would be invented data.
    """
    if list_docs(workspace):
        return
    if settings.mode != "mock":
        return
    demo_dir = settings.base_dir / "demo_kb"
    if not demo_dir.is_dir():
        return
    for path in sorted(demo_dir.glob("*.txt")):
        name = path.stem.replace("-", " ").title()
        add_doc(
            name,
            path.read_text(encoding="utf-8"),
            source=name,
            workspace=workspace,
        )


def reindex(workspace: str = "local") -> list[dict]:
    """Rebuild this workspace's chunks from its stored documents.

    The database is the source of truth: Vercel's function bundle is
    read-only, and scanning the filesystem would mix other workspaces'
    uploads into this one. Legacy rows without `content` are rebuilt from
    their existing chunks once, then stored back.
    """
    with connect() as conn:
        rows = conn.execute(
            "SELECT id, name, content FROM kb_docs "
            "WHERE workspace_id=? ORDER BY id",
            (workspace,),
        ).fetchall()
        pending: list[tuple[str, str]] = []
        for row in rows:
            content = row["content"] or ""
            if not content:
                chunks = conn.execute(
                    "SELECT chunk_text FROM kb_chunks "
                    "WHERE workspace_id=? AND doc_id=? ORDER BY id",
                    (workspace, row["id"]),
                ).fetchall()
                content = "\n\n".join(
                    c["chunk_text"] for c in chunks if c["chunk_text"]
                )
            if content.strip():
                pending.append((row["name"], content))
        conn.execute(
            "DELETE FROM kb_chunks WHERE workspace_id=?", (workspace,)
        )
        conn.execute(
            "DELETE FROM kb_docs WHERE workspace_id=?", (workspace,)
        )
        return [
            _insert_doc(conn, name, content, name, workspace)
            for name, content in pending
        ]
