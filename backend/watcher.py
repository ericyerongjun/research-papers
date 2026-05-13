"""
File watcher: monitors the /papers directory for new PDFs.
When a PDF is dropped in, it is automatically ingested, embedded, and categorized.

Deduplication strategy (three layers):
  1. _processing set  — filename-keyed; set before scheduling, cleared after ingest.
                        Blocks duplicate events for the same file arriving within seconds.
  2. _app_managed set — filenames written by the app itself (upload/import endpoints).
                        Watcher skips these entirely; the endpoint handles them.
  3. DB checks        — inside _ingest_pdf: match by filename AND by arXiv ID before
                        creating any new record.
"""
import asyncio
import re
import threading
import time
from pathlib import Path
from typing import Optional

from watchdog.events import FileSystemEventHandler
from watchdog.observers import Observer

PAPERS_DIR = Path(__file__).parent.parent / "papers"
PAPERS_DIR.mkdir(parents=True, exist_ok=True)

_loop: Optional[asyncio.AbstractEventLoop] = None
_observer: Optional[Observer] = None

# ── Layer 1: per-filename processing guard ─────────────────────────────────────
_processing: set[str] = set()
_processing_lock = threading.Lock()

# ── Layer 2: app-managed filenames (watcher must skip these) ──────────────────
_app_managed: set[str] = set()
_app_managed_lock = threading.Lock()


def mark_app_managed(filename: str):
    """Call BEFORE writing a file to papers/ from the app (upload/import)."""
    with _app_managed_lock:
        _app_managed.add(filename)


def unmark_app_managed(filename: str):
    """Call AFTER the DB record has been created for an app-managed file."""
    with _app_managed_lock:
        _app_managed.discard(filename)


def set_event_loop(loop: asyncio.AbstractEventLoop):
    global _loop
    _loop = loop


# ── arXiv ID extraction ────────────────────────────────────────────────────────

_ARXIV_RE = re.compile(r"\b(\d{4}\.\d{4,5})\b")


def _extract_arxiv_id(path: Path) -> Optional[str]:
    """Scan filename then first 3 PDF pages for an arXiv ID."""
    m = _ARXIV_RE.search(path.stem)
    if m:
        return m.group(1)
    try:
        import pdfplumber
        with pdfplumber.open(str(path)) as pdf:
            for page in pdf.pages[:3]:
                text = page.extract_text() or ""
                for line in text.split("\n"):
                    m = _ARXIV_RE.search(line)
                    if m:
                        return m.group(1)
    except Exception:
        pass
    return None


def _extract_title_from_pdf(path: Path) -> str:
    """
    Try to get the paper title from the PDF.
    Strategy: find the first line that looks like a title —
    longer than 15 chars, shorter than 200, not an author/header block.
    Falls back to the stem of the filename.
    """
    try:
        import pdfplumber
        with pdfplumber.open(str(path)) as pdf:
            if not pdf.pages:
                raise ValueError("empty PDF")
            text = pdf.pages[0].extract_text() or ""
            lines = [l.strip() for l in text.split("\n") if l.strip()]
            for line in lines:
                if len(line) < 15 or len(line) > 200:
                    continue
                # Skip lines that are mostly non-alpha (footers, emails, arXiv stamps)
                alpha_ratio = sum(c.isalpha() or c.isspace() for c in line) / len(line)
                if alpha_ratio < 0.6:
                    continue
                # Skip all-caps short strings (section headers, journal names)
                if line.isupper() and len(line) < 80:
                    continue
                # Skip lines that look like author lists (many commas, ends with digit year)
                if line.count(",") >= 3:
                    continue
                return line
    except Exception:
        pass
    return path.stem.replace("-", " ").replace("_", " ").title()


# ── Layer 3: DB-level dedup helper ────────────────────────────────────────────

def _already_in_library(fname: str, arxiv_id: Optional[str], all_papers: list) -> Optional[dict]:
    """
    Return the existing paper dict if this PDF is already tracked, else None.
    Checks: (a) same filename, (b) same arXiv ID.
    """
    for p in all_papers:
        stored = p.get("pdf_path") or ""
        if Path(stored).name == fname:
            return p
    if arxiv_id:
        for p in all_papers:
            if p.get("arxiv_id") == arxiv_id:
                return p
    return None


# ── Core ingest routine ────────────────────────────────────────────────────────

async def _ingest_pdf(pdf_path: Path):
    import database
    import ingestion
    import embeddings
    import categorization
    import explanation as explanation_module

    fname = pdf_path.name

    # Layer 2: app-managed? watcher stays out completely
    with _app_managed_lock:
        if fname in _app_managed:
            print(f"[watcher] Skipping app-managed file: {fname}")
            return

    # Wait briefly for the file to be fully written before we inspect it
    await asyncio.sleep(0.5)

    # Layer 3a: quick filename check before any heavy work
    all_papers = database.get_papers(limit=50000)
    for p in all_papers:
        stored = p.get("pdf_path") or ""
        if Path(stored).name == fname:
            print(f"[watcher] Already in library by filename: {fname}")
            return

    print(f"[watcher] New PDF detected: {fname}")

    # ── Try to resolve full metadata via arXiv ID ─────────────────────────────
    arxiv_id = _extract_arxiv_id(pdf_path)
    paper_data: dict = {}

    if arxiv_id:
        # Layer 3b: arXiv ID already in library → just link the PDF file
        for p in all_papers:
            if p.get("arxiv_id") == arxiv_id:
                print(f"[watcher] arXiv {arxiv_id} already in library — linking file")
                database.update_paper(p["id"], {"pdf_path": fname})
                return
        try:
            print(f"[watcher] Fetching arXiv metadata for {arxiv_id}…")
            paper_data = await ingestion.fetch_arxiv_metadata(arxiv_id)
            paper_data["arxiv_id"] = arxiv_id
            citations = await ingestion.fetch_semantic_scholar_citations(arxiv_id=arxiv_id)
            paper_data["citation_count"] = citations
        except Exception as e:
            print(f"[watcher] arXiv fetch failed ({e}), using PDF extraction")
            arxiv_id = None

    if not paper_data:
        title = _extract_title_from_pdf(pdf_path)
        paper_data = {
            "title": title,
            "authors": [],
            "abstract": "",
            "year": None,
            "venue": None,
            "arxiv_id": None,
            "doi": None,
            "citation_count": 0,
        }

    # Final safety check: re-query DB in case another coroutine just created
    # a record for this arXiv ID while we were fetching metadata
    if arxiv_id:
        fresh = database.get_papers(limit=50000)
        for p in fresh:
            if p.get("arxiv_id") == arxiv_id:
                print(f"[watcher] arXiv {arxiv_id} appeared during fetch — linking only")
                database.update_paper(p["id"], {"pdf_path": fname})
                return

    paper_data["pdf_path"] = fname   # filename only — never absolute path
    paper = database.create_paper(paper_data)
    paper_id = paper["id"]
    print(f"[watcher] Created paper #{paper_id}: {paper['title'][:60]}")

    try:
        await embeddings.embed_paper(paper_id, paper["title"], paper.get("abstract", ""))
    except Exception as e:
        print(f"[watcher] Embed error: {e}")

    try:
        topics = await categorization.categorize_paper(paper["title"], paper.get("abstract", ""))
        database.set_paper_ai_tags(paper_id, topics)
        database.update_paper(paper_id, {"categorization_status": "done"})
        print(f"[watcher] Topics for #{paper_id}: {topics}")
    except Exception as e:
        print(f"[watcher] Categorize error: {e}")
        database.update_paper(paper_id, {"categorization_status": "done"})

    try:
        await explanation_module.generate_and_store(
            paper_id,
            paper["title"],
            paper.get("authors") or [],
            paper.get("abstract") or "",
            paper.get("pdf_path"),
        )
    except Exception as e:
        print(f"[watcher] Explanation error: {e}")


def _schedule(pdf_path: Path):
    fname = pdf_path.name

    # Skip temp files (app upload handler uses /tmp — this is just an extra guard)
    if fname.startswith("_temp_"):
        return

    # Layer 2 fast-path: files named purely as integers (e.g. "1.pdf", "23.pdf")
    # are always written by the app (upload / arXiv / DOI / discover import).
    # The app also sets mark_app_managed, but this catches any timing edge-cases.
    stem = Path(fname).stem
    if stem.isdigit():
        print(f"[watcher] Skipping app-written file (numeric name): {fname}")
        return

    # Layer 1: dedup by filename — only one coroutine per filename at a time
    with _processing_lock:
        if fname in _processing:
            print(f"[watcher] Already queued/processing: {fname} — skipping")
            return
        _processing.add(fname)

    if _loop is None:
        with _processing_lock:
            _processing.discard(fname)
        return

    async def _run_and_release():
        try:
            await _ingest_pdf(pdf_path)
        finally:
            with _processing_lock:
                _processing.discard(fname)

    asyncio.run_coroutine_threadsafe(_run_and_release(), _loop)


# ── Watchdog handler ──────────────────────────────────────────────────────────

class PDFHandler(FileSystemEventHandler):
    def _handle(self, path_str: str):
        path = Path(path_str)
        if path.suffix.lower() == ".pdf" and path.parent.resolve() == PAPERS_DIR.resolve():
            # Small OS-level delay so the file is fully written before we open it
            time.sleep(1.0)
            _schedule(path)

    def on_created(self, event):
        if not event.is_directory:
            self._handle(event.src_path)

    def on_moved(self, event):
        # Drag-and-drop on some OSes appears as a move
        if not event.is_directory:
            self._handle(event.dest_path)


# ── Startup scan ──────────────────────────────────────────────────────────────

async def scan_existing_pdfs():
    """Called once at server startup to ingest any pre-existing PDFs."""
    import database
    pdfs = [p for p in PAPERS_DIR.glob("*.pdf") if not p.name.startswith("_temp_")]
    if not pdfs:
        return
    print(f"[watcher] Scanning {len(pdfs)} PDF(s) in {PAPERS_DIR}…")
    all_papers = database.get_papers(limit=50000)
    tracked = {Path(p.get("pdf_path", "")).name for p in all_papers if p.get("pdf_path")}
    untracked = [p for p in pdfs if p.name not in tracked]
    if not untracked:
        print("[watcher] All PDFs already in library.")
        return
    print(f"[watcher] Ingesting {len(untracked)} untracked PDF(s)…")
    for pdf in sorted(untracked):
        await _ingest_pdf(pdf)


# ── Observer lifecycle ────────────────────────────────────────────────────────

def start_observer():
    global _observer
    handler = PDFHandler()
    _observer = Observer()
    _observer.schedule(handler, str(PAPERS_DIR), recursive=False)
    _observer.start()
    print(f"[watcher] Watching {PAPERS_DIR} for new PDFs…")


def stop_observer():
    if _observer:
        _observer.stop()
        _observer.join()
        print("[watcher] Observer stopped.")
