import sqlite3
import json
from pathlib import Path
from datetime import datetime
from typing import Optional, Any

DB_PATH = Path(__file__).parent / "storage" / "papers.db"


def get_db() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH), detect_types=sqlite3.PARSE_DECLTYPES)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


def init_db():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = get_db()
    c = conn.cursor()

    c.executescript("""
        CREATE TABLE IF NOT EXISTS papers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            authors TEXT NOT NULL DEFAULT '[]',
            year INTEGER,
            venue TEXT,
            abstract TEXT,
            pdf_path TEXT,
            arxiv_id TEXT UNIQUE,
            doi TEXT UNIQUE,
            added_at TEXT NOT NULL,
            read_status TEXT NOT NULL DEFAULT 'unread',
            citation_count INTEGER DEFAULT 0,
            starred INTEGER NOT NULL DEFAULT 0,
            categorization_status TEXT NOT NULL DEFAULT 'pending',
            explanation TEXT,
            explanation_status TEXT NOT NULL DEFAULT 'pending'
        );

        CREATE TABLE IF NOT EXISTS tags (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL UNIQUE,
            source TEXT NOT NULL DEFAULT 'manual',
            color TEXT
        );

        CREATE TABLE IF NOT EXISTS paper_tags (
            paper_id INTEGER NOT NULL REFERENCES papers(id) ON DELETE CASCADE,
            tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
            PRIMARY KEY (paper_id, tag_id)
        );

        CREATE TABLE IF NOT EXISTS notes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            paper_id INTEGER NOT NULL REFERENCES papers(id) ON DELETE CASCADE,
            content TEXT NOT NULL,
            highlight_text TEXT,
            page_number INTEGER,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS collections (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            description TEXT,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS collection_papers (
            collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
            paper_id INTEGER NOT NULL REFERENCES papers(id) ON DELETE CASCADE,
            PRIMARY KEY (collection_id, paper_id)
        );

        CREATE TABLE IF NOT EXISTS paper_relations (
            paper_id INTEGER NOT NULL REFERENCES papers(id) ON DELETE CASCADE,
            related_id INTEGER NOT NULL REFERENCES papers(id) ON DELETE CASCADE,
            relation_type TEXT NOT NULL DEFAULT 'manual',
            PRIMARY KEY (paper_id, related_id)
        );

        CREATE VIRTUAL TABLE IF NOT EXISTS papers_fts USING fts5(
            paper_id UNINDEXED,
            title,
            abstract,
            note_content,
            content=''
        );
    """)

    conn.commit()

    # ── Migrations: add columns that may not exist in older DBs ──────────────
    _migrate(conn)

    conn.close()


def _migrate(conn: sqlite3.Connection):
    """Add new columns to existing databases that predate schema changes."""
    existing = {row[1] for row in conn.execute("PRAGMA table_info(papers)").fetchall()}
    to_add = [
        ("explanation", "TEXT"),
        ("explanation_status", "TEXT NOT NULL DEFAULT 'pending'"),
    ]
    for col, typedef in to_add:
        if col not in existing:
            conn.execute(f"ALTER TABLE papers ADD COLUMN {col} {typedef}")
    conn.commit()


def _paper_row_to_dict(row: sqlite3.Row) -> dict:
    d = dict(row)
    if isinstance(d.get("authors"), str):
        try:
            d["authors"] = json.loads(d["authors"])
        except Exception:
            d["authors"] = []
    d["starred"] = bool(d.get("starred", 0))
    return d


# --- Papers ---

def create_paper(data: dict) -> dict:
    conn = get_db()
    try:
        now = datetime.utcnow().isoformat()
        authors = json.dumps(data.get("authors", []))
        c = conn.cursor()
        c.execute("""
            INSERT INTO papers (title, authors, year, venue, abstract, pdf_path,
                                arxiv_id, doi, added_at, read_status, citation_count, starred, categorization_status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            data["title"], authors, data.get("year"), data.get("venue"),
            data.get("abstract"), data.get("pdf_path"),
            data.get("arxiv_id"), data.get("doi"),
            now, data.get("read_status", "unread"),
            data.get("citation_count", 0), 0, "pending"
        ))
        paper_id = c.lastrowid
        _upsert_fts(conn, paper_id, data["title"], data.get("abstract", ""), "")
        conn.commit()
        return get_paper(paper_id)
    finally:
        conn.close()


def get_paper(paper_id: int) -> Optional[dict]:
    conn = get_db()
    try:
        row = conn.execute("SELECT * FROM papers WHERE id = ?", (paper_id,)).fetchone()
        if not row:
            return None
        paper = _paper_row_to_dict(row)
        paper["tags"] = get_paper_tags(paper_id, conn)
        return paper
    finally:
        conn.close()


def get_papers(
    search: Optional[str] = None,
    year_min: Optional[int] = None,
    year_max: Optional[int] = None,
    read_status: Optional[str] = None,
    tag_ids: Optional[list[int]] = None,
    starred: Optional[bool] = None,
    sort_by: str = "added_at",
    sort_dir: str = "desc",
    limit: int = 50,
    offset: int = 0,
) -> list[dict]:
    conn = get_db()
    try:
        params: list[Any] = []
        where_clauses = []

        if search:
            where_clauses.append("""
                p.id IN (
                    SELECT CAST(paper_id AS INTEGER) FROM papers_fts
                    WHERE papers_fts MATCH ?
                )
            """)
            params.append(search)

        if year_min is not None:
            where_clauses.append("p.year >= ?")
            params.append(year_min)
        if year_max is not None:
            where_clauses.append("p.year <= ?")
            params.append(year_max)
        if read_status:
            where_clauses.append("p.read_status = ?")
            params.append(read_status)
        if starred is not None:
            where_clauses.append("p.starred = ?")
            params.append(1 if starred else 0)
        if tag_ids:
            placeholders = ",".join("?" * len(tag_ids))
            where_clauses.append(f"""
                p.id IN (
                    SELECT paper_id FROM paper_tags WHERE tag_id IN ({placeholders})
                    GROUP BY paper_id HAVING COUNT(DISTINCT tag_id) = {len(tag_ids)}
                )
            """)
            params.extend(tag_ids)

        where_sql = ("WHERE " + " AND ".join(where_clauses)) if where_clauses else ""

        valid_sorts = {"added_at", "year", "title", "citation_count"}
        sort_col = sort_by if sort_by in valid_sorts else "added_at"
        sort_direction = "DESC" if sort_dir.lower() == "desc" else "ASC"

        rows = conn.execute(f"""
            SELECT p.* FROM papers p
            {where_sql}
            ORDER BY p.{sort_col} {sort_direction}
            LIMIT ? OFFSET ?
        """, params + [limit, offset]).fetchall()

        papers = []
        for row in rows:
            paper = _paper_row_to_dict(row)
            paper["tags"] = get_paper_tags(paper["id"], conn)
            papers.append(paper)
        return papers
    finally:
        conn.close()


def update_paper(paper_id: int, data: dict) -> Optional[dict]:
    conn = get_db()
    try:
        allowed = {"title", "read_status", "starred", "year", "venue", "abstract",
                   "citation_count", "pdf_path", "categorization_status",
                   "explanation", "explanation_status", "arxiv_id", "doi",
                   "authors", "citation_count"}
        updates = {k: v for k, v in data.items() if k in allowed}
        if not updates:
            return get_paper(paper_id)
        set_clauses = ", ".join(f"{k} = ?" for k in updates)
        conn.execute(
            f"UPDATE papers SET {set_clauses} WHERE id = ?",
            list(updates.values()) + [paper_id]
        )
        if "title" in updates or "abstract" in updates:
            row = conn.execute("SELECT title, abstract FROM papers WHERE id = ?", (paper_id,)).fetchone()
            if row:
                _upsert_fts(conn, paper_id, row["title"], row["abstract"] or "", "")
        conn.commit()
        return get_paper(paper_id)
    finally:
        conn.close()


def delete_paper(paper_id: int) -> bool:
    conn = get_db()
    try:
        c = conn.execute("DELETE FROM papers WHERE id = ?", (paper_id,))
        conn.execute("DELETE FROM papers_fts WHERE paper_id = ?", (str(paper_id),))
        conn.commit()
        return c.rowcount > 0
    finally:
        conn.close()


# --- FTS ---

def _upsert_fts(conn: sqlite3.Connection, paper_id: int, title: str, abstract: str, note_content: str):
    conn.execute("DELETE FROM papers_fts WHERE paper_id = ?", (str(paper_id),))
    conn.execute(
        "INSERT INTO papers_fts (paper_id, title, abstract, note_content) VALUES (?, ?, ?, ?)",
        (str(paper_id), title or "", abstract or "", note_content or "")
    )


def refresh_fts_notes(paper_id: int):
    conn = get_db()
    try:
        row = conn.execute("SELECT title, abstract FROM papers WHERE id = ?", (paper_id,)).fetchone()
        if not row:
            return
        notes = conn.execute(
            "SELECT content FROM notes WHERE paper_id = ?", (paper_id,)
        ).fetchall()
        note_content = " ".join(n["content"] for n in notes)
        _upsert_fts(conn, paper_id, row["title"], row["abstract"] or "", note_content)
        conn.commit()
    finally:
        conn.close()


# --- Tags ---

def get_or_create_tag(name: str, source: str = "manual", color: Optional[str] = None) -> dict:
    conn = get_db()
    try:
        row = conn.execute("SELECT * FROM tags WHERE name = ?", (name,)).fetchone()
        if row:
            return dict(row)
        c = conn.execute(
            "INSERT INTO tags (name, source, color) VALUES (?, ?, ?)",
            (name, source, color)
        )
        conn.commit()
        return {"id": c.lastrowid, "name": name, "source": source, "color": color}
    finally:
        conn.close()


def get_all_tags() -> list[dict]:
    conn = get_db()
    try:
        rows = conn.execute("SELECT * FROM tags ORDER BY name").fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


def delete_tag(tag_id: int) -> bool:
    conn = get_db()
    try:
        c = conn.execute("DELETE FROM tags WHERE id = ?", (tag_id,))
        conn.commit()
        return c.rowcount > 0
    finally:
        conn.close()


def get_paper_tags(paper_id: int, conn: Optional[sqlite3.Connection] = None) -> list[dict]:
    own_conn = conn is None
    if own_conn:
        conn = get_db()
    try:
        rows = conn.execute("""
            SELECT t.* FROM tags t
            JOIN paper_tags pt ON pt.tag_id = t.id
            WHERE pt.paper_id = ?
        """, (paper_id,)).fetchall()
        return [dict(r) for r in rows]
    finally:
        if own_conn:
            conn.close()


def add_paper_tag(paper_id: int, tag_id: int):
    conn = get_db()
    try:
        conn.execute(
            "INSERT OR IGNORE INTO paper_tags (paper_id, tag_id) VALUES (?, ?)",
            (paper_id, tag_id)
        )
        conn.commit()
    finally:
        conn.close()


def remove_paper_tag(paper_id: int, tag_id: int):
    conn = get_db()
    try:
        conn.execute(
            "DELETE FROM paper_tags WHERE paper_id = ? AND tag_id = ?",
            (paper_id, tag_id)
        )
        conn.commit()
    finally:
        conn.close()


def set_paper_ai_tags(paper_id: int, topic_names: list[str]):
    conn = get_db()
    try:
        conn.execute("""
            DELETE FROM paper_tags WHERE paper_id = ? AND tag_id IN (
                SELECT id FROM tags WHERE source = 'ai'
            )
        """, (paper_id,))
        for name in topic_names:
            row = conn.execute("SELECT id FROM tags WHERE name = ?", (name,)).fetchone()
            if row:
                tag_id = row["id"]
            else:
                c = conn.execute(
                    "INSERT INTO tags (name, source) VALUES (?, 'ai')",
                    (name,)
                )
                tag_id = c.lastrowid
            conn.execute(
                "INSERT OR IGNORE INTO paper_tags (paper_id, tag_id) VALUES (?, ?)",
                (paper_id, tag_id)
            )
        conn.commit()
    finally:
        conn.close()


# --- Notes ---

def create_note(paper_id: int, content: str, highlight_text: Optional[str] = None,
                page_number: Optional[int] = None) -> dict:
    conn = get_db()
    try:
        now = datetime.utcnow().isoformat()
        c = conn.execute(
            "INSERT INTO notes (paper_id, content, highlight_text, page_number, created_at) VALUES (?, ?, ?, ?, ?)",
            (paper_id, content, highlight_text, page_number, now)
        )
        conn.commit()
        note_id = c.lastrowid
        return dict(conn.execute("SELECT * FROM notes WHERE id = ?", (note_id,)).fetchone())
    finally:
        conn.close()


def update_note(note_id: int, content: str, highlight_text: Optional[str] = None,
                page_number: Optional[int] = None) -> Optional[dict]:
    conn = get_db()
    try:
        conn.execute(
            "UPDATE notes SET content = ?, highlight_text = ?, page_number = ? WHERE id = ?",
            (content, highlight_text, page_number, note_id)
        )
        conn.commit()
        row = conn.execute("SELECT * FROM notes WHERE id = ?", (note_id,)).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def delete_note(note_id: int) -> bool:
    conn = get_db()
    try:
        c = conn.execute("DELETE FROM notes WHERE id = ?", (note_id,))
        conn.commit()
        return c.rowcount > 0
    finally:
        conn.close()


def get_paper_notes(paper_id: int) -> list[dict]:
    conn = get_db()
    try:
        rows = conn.execute(
            "SELECT * FROM notes WHERE paper_id = ? ORDER BY created_at DESC",
            (paper_id,)
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


# --- Collections ---

def create_collection(name: str, description: Optional[str] = None) -> dict:
    conn = get_db()
    try:
        now = datetime.utcnow().isoformat()
        c = conn.execute(
            "INSERT INTO collections (name, description, created_at) VALUES (?, ?, ?)",
            (name, description, now)
        )
        conn.commit()
        cid = c.lastrowid
        return dict(conn.execute("SELECT * FROM collections WHERE id = ?", (cid,)).fetchone())
    finally:
        conn.close()


def get_collections() -> list[dict]:
    conn = get_db()
    try:
        rows = conn.execute("SELECT * FROM collections ORDER BY created_at DESC").fetchall()
        result = []
        for row in rows:
            col = dict(row)
            count = conn.execute(
                "SELECT COUNT(*) as cnt FROM collection_papers WHERE collection_id = ?",
                (col["id"],)
            ).fetchone()["cnt"]
            col["paper_count"] = count
            result.append(col)
        return result
    finally:
        conn.close()


def get_collection(collection_id: int) -> Optional[dict]:
    conn = get_db()
    try:
        row = conn.execute("SELECT * FROM collections WHERE id = ?", (collection_id,)).fetchone()
        if not row:
            return None
        col = dict(row)
        paper_rows = conn.execute("""
            SELECT p.* FROM papers p
            JOIN collection_papers cp ON cp.paper_id = p.id
            WHERE cp.collection_id = ?
        """, (collection_id,)).fetchall()
        col["papers"] = [_paper_row_to_dict(r) for r in paper_rows]
        return col
    finally:
        conn.close()


def update_collection(collection_id: int, name: str, description: Optional[str]) -> Optional[dict]:
    conn = get_db()
    try:
        conn.execute(
            "UPDATE collections SET name = ?, description = ? WHERE id = ?",
            (name, description, collection_id)
        )
        conn.commit()
        return get_collection(collection_id)
    finally:
        conn.close()


def delete_collection(collection_id: int) -> bool:
    conn = get_db()
    try:
        c = conn.execute("DELETE FROM collections WHERE id = ?", (collection_id,))
        conn.commit()
        return c.rowcount > 0
    finally:
        conn.close()


def add_paper_to_collection(collection_id: int, paper_id: int):
    conn = get_db()
    try:
        conn.execute(
            "INSERT OR IGNORE INTO collection_papers (collection_id, paper_id) VALUES (?, ?)",
            (collection_id, paper_id)
        )
        conn.commit()
    finally:
        conn.close()


def remove_paper_from_collection(collection_id: int, paper_id: int):
    conn = get_db()
    try:
        conn.execute(
            "DELETE FROM collection_papers WHERE collection_id = ? AND paper_id = ?",
            (collection_id, paper_id)
        )
        conn.commit()
    finally:
        conn.close()


# --- Stats ---

def get_stats() -> dict:
    conn = get_db()
    try:
        total = conn.execute("SELECT COUNT(*) as cnt FROM papers").fetchone()["cnt"]
        read = conn.execute(
            "SELECT COUNT(*) as cnt FROM papers WHERE read_status = 'read'"
        ).fetchone()["cnt"]
        from datetime import timedelta
        week_ago = (datetime.utcnow() - timedelta(days=7)).isoformat()
        this_week = conn.execute(
            "SELECT COUNT(*) as cnt FROM papers WHERE added_at >= ?", (week_ago,)
        ).fetchone()["cnt"]

        topic_rows = conn.execute("""
            SELECT t.name, COUNT(pt.paper_id) as cnt
            FROM tags t JOIN paper_tags pt ON pt.tag_id = t.id
            WHERE t.source = 'ai'
            GROUP BY t.id ORDER BY cnt DESC LIMIT 10
        """).fetchall()

        tag_cloud = conn.execute("""
            SELECT t.name, t.source, t.color, COUNT(pt.paper_id) as cnt
            FROM tags t JOIN paper_tags pt ON pt.tag_id = t.id
            GROUP BY t.id ORDER BY cnt DESC
        """).fetchall()

        reading_list = conn.execute("""
            SELECT * FROM papers WHERE read_status IN ('unread', 'reading')
            ORDER BY added_at DESC LIMIT 10
        """).fetchall()

        recent = conn.execute(
            "SELECT * FROM papers ORDER BY added_at DESC LIMIT 5"
        ).fetchall()

        return {
            "total_papers": total,
            "read_count": read,
            "papers_this_week": this_week,
            "topic_distribution": [dict(r) for r in topic_rows],
            "tag_cloud": [dict(r) for r in tag_cloud],
            "reading_list": [_paper_row_to_dict(r) for r in reading_list],
            "recent_papers": [_paper_row_to_dict(r) for r in recent],
        }
    finally:
        conn.close()


# --- Graph ---

def get_graph_data() -> dict:
    conn = get_db()
    try:
        papers = conn.execute("SELECT id, title, citation_count FROM papers").fetchall()
        nodes = []
        for p in papers:
            tags = get_paper_tags(p["id"], conn)
            ai_tags = [t for t in tags if t["source"] == "ai"]
            primary_topic = ai_tags[0]["name"] if ai_tags else None
            nodes.append({
                "id": p["id"],
                "title": p["title"],
                "citation_count": p["citation_count"] or 0,
                "primary_topic": primary_topic,
            })

        edges = conn.execute("""
            SELECT paper_id, related_id, relation_type FROM paper_relations
        """).fetchall()

        return {
            "nodes": nodes,
            "edges": [dict(e) for e in edges],
        }
    finally:
        conn.close()


def add_paper_relation(paper_id: int, related_id: int, relation_type: str = "manual"):
    conn = get_db()
    try:
        conn.execute(
            "INSERT OR IGNORE INTO paper_relations (paper_id, related_id, relation_type) VALUES (?, ?, ?)",
            (paper_id, related_id, relation_type)
        )
        conn.execute(
            "INSERT OR IGNORE INTO paper_relations (paper_id, related_id, relation_type) VALUES (?, ?, ?)",
            (related_id, paper_id, relation_type)
        )
        conn.commit()
    finally:
        conn.close()
