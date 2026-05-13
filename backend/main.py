import os
import json
import asyncio
import shutil
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, HTTPException, UploadFile, File, BackgroundTasks, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, PlainTextResponse
from dotenv import load_dotenv

load_dotenv()

import database
import models
import ingestion
import categorization
import embeddings
import export as export_module
import discovery as discovery_module
import watcher as watcher_module
import explanation as explanation_module

database.init_db()

app = FastAPI(title="Research Paper Manager")

from fastapi import Request
from fastapi.responses import JSONResponse
import traceback as _traceback

@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    tb = _traceback.format_exc()
    print(f"[UNHANDLED ERROR] {exc}\n{tb}")
    return JSONResponse(status_code=500, content={"detail": str(exc), "traceback": tb})


@app.on_event("startup")
async def startup():
    watcher_module.set_event_loop(asyncio.get_event_loop())
    watcher_module.start_observer()
    # Ingest any PDFs already sitting in /papers on boot
    await watcher_module.scan_existing_pdfs()


@app.on_event("shutdown")
async def shutdown():
    watcher_module.stop_observer()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:5173", "http://localhost:8777"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

STORAGE_PDF = Path(__file__).parent.parent / "papers"
STORAGE_PDF.mkdir(parents=True, exist_ok=True)


# --- Background task: embed + categorize ---

async def _post_ingest(paper_id: int, title: str, abstract: str, pdf_path: str = None, authors: list = None):
    try:
        await embeddings.embed_paper(paper_id, title, abstract or "")
    except Exception as e:
        print(f"[embed] Error for paper {paper_id}: {e}")

    try:
        topics = await categorization.categorize_paper(title, abstract or "")
        database.set_paper_ai_tags(paper_id, topics)
        database.update_paper(paper_id, {"categorization_status": "done"})
    except Exception as e:
        print(f"[categorize] Error for paper {paper_id}: {e}")
        database.update_paper(paper_id, {"categorization_status": "done"})

    try:
        await explanation_module.generate_and_store(
            paper_id, title, authors or [], abstract or "", pdf_path
        )
    except Exception as e:
        print(f"[explanation] Error for paper {paper_id}: {e}")


async def _delayed_unmark(filename: str, delay: float = 6.0):
    """
    Keep a file marked as app-managed for `delay` seconds after it lands on disk,
    so the watchdog's 1-second sleep always fires while the file is still guarded.
    Without this delay, unmark() can complete before the watchdog thread wakes up,
    causing the watcher to race in and create a duplicate record.
    """
    await asyncio.sleep(delay)
    watcher_module.unmark_app_managed(filename)
    print(f"[app] Unmarked app-managed: {filename}")


# --- Papers folder info ---

@app.get("/folder/status")
async def folder_status():
    """Return info about the /papers watch folder."""
    pdfs = list(STORAGE_PDF.glob("*.pdf"))
    all_papers = database.get_papers(limit=50000)
    # Compare by filename only — path-independent
    tracked_names = {Path(p["pdf_path"]).name for p in all_papers if p.get("pdf_path")}
    untracked = [f.name for f in pdfs if f.name not in tracked_names]
    return {
        "folder": str(STORAGE_PDF),
        "total_pdfs": len(pdfs),
        "tracked": len(pdfs) - len(untracked),
        "untracked": untracked,
    }


# --- Paper endpoints ---

@app.post("/papers/upload", response_model=models.PaperOut)
async def upload_pdf(background_tasks: BackgroundTasks, file: UploadFile = File(...)):
    import tempfile, traceback as _tb
    try:
        content = await file.read()
    except Exception as e:
        raise HTTPException(400, f"Failed to read file: {e}")

    # Write temp to /tmp — never touches papers/ so watcher won't fire
    with tempfile.NamedTemporaryFile(suffix=".pdf", delete=False) as tmp:
        tmp.write(content)
        temp_path = Path(tmp.name)

    try:
        pdf_data = ingestion.extract_pdf_text(str(temp_path))
        extracted = ingestion.extract_metadata_from_pdf_text(pdf_data["text"])
    except Exception as e:
        temp_path.unlink(missing_ok=True)
        raise HTTPException(500, f"PDF text extraction failed: {e}")

    title = extracted.get("title") or Path(file.filename).stem.replace("-", " ").replace("_", " ").title()

    paper = database.create_paper({"title": title, "authors": [], "abstract": "", "pdf_path": None})
    paper_id = paper["id"]

    final_filename = f"{paper_id}.pdf"
    final_path = STORAGE_PDF / final_filename

    # Mark BEFORE the file lands in papers/; unmark is delayed 6 s so the
    # watchdog's 1-second sleep always fires while the guard is still active.
    watcher_module.mark_app_managed(final_filename)
    try:
        shutil.move(str(temp_path), str(final_path))   # shutil.move works across filesystems
    except Exception as e:
        database.delete_paper(paper_id)
        watcher_module.unmark_app_managed(final_filename)
        raise HTTPException(500, f"Failed to save PDF: {e}")

    database.update_paper(paper_id, {"pdf_path": final_filename})
    background_tasks.add_task(_delayed_unmark, final_filename)   # unmark after 6 s

    paper = database.get_paper(paper_id)
    background_tasks.add_task(_post_ingest, paper_id, paper["title"], paper.get("abstract", ""), paper.get("pdf_path"), paper.get("authors", []))
    return paper


@app.post("/papers/arxiv", response_model=models.PaperOut)
async def add_by_arxiv(body: models.ArxivIngest, background_tasks: BackgroundTasks):
    arxiv_id = body.arxiv_id.strip()
    existing = database.get_papers()
    for p in existing:
        if p.get("arxiv_id") == arxiv_id:
            raise HTTPException(400, "Paper with this arXiv ID already exists")

    try:
        meta = await ingestion.fetch_arxiv_metadata(arxiv_id)
    except Exception as e:
        raise HTTPException(400, f"Failed to fetch arXiv metadata: {e}")

    citation_count = await ingestion.fetch_semantic_scholar_citations(arxiv_id=arxiv_id)
    meta["citation_count"] = citation_count

    paper = database.create_paper(meta)
    paper_id = paper["id"]

    final_filename = f"{paper_id}.pdf"
    watcher_module.mark_app_managed(final_filename)
    pdf_path = await ingestion.download_arxiv_pdf(arxiv_id, paper_id)
    if pdf_path:
        database.update_paper(paper_id, {"pdf_path": Path(pdf_path).name})
    background_tasks.add_task(_delayed_unmark, final_filename)   # unmark after 6 s

    paper = database.get_paper(paper_id)
    background_tasks.add_task(_post_ingest, paper_id, paper["title"], paper.get("abstract", ""), paper.get("pdf_path"), paper.get("authors", []))
    return paper


@app.post("/papers/doi", response_model=models.PaperOut)
async def add_by_doi(body: models.DOIIngest, background_tasks: BackgroundTasks):
    doi = body.doi.strip()

    try:
        meta = await ingestion.fetch_doi_metadata(doi)
    except Exception as e:
        raise HTTPException(400, f"Failed to fetch DOI metadata: {e}")

    citation_count = await ingestion.fetch_semantic_scholar_citations(
        arxiv_id=meta.get("arxiv_id"), doi=doi
    )
    meta["citation_count"] = citation_count

    paper = database.create_paper(meta)
    paper_id = paper["id"]

    if meta.get("arxiv_id"):
        final_filename = f"{paper_id}.pdf"
        watcher_module.mark_app_managed(final_filename)
        pdf_path = await ingestion.download_arxiv_pdf(meta["arxiv_id"], paper_id)
        if pdf_path:
            database.update_paper(paper_id, {"pdf_path": Path(pdf_path).name})
        background_tasks.add_task(_delayed_unmark, final_filename)   # unmark after 6 s

    paper = database.get_paper(paper_id)
    background_tasks.add_task(_post_ingest, paper_id, paper["title"], paper.get("abstract", ""), paper.get("pdf_path"), paper.get("authors", []))
    return paper


@app.get("/papers", response_model=list[models.PaperOut])
async def list_papers(
    search: Optional[str] = Query(None),
    year_min: Optional[int] = Query(None),
    year_max: Optional[int] = Query(None),
    read_status: Optional[str] = Query(None),
    tag_ids: Optional[str] = Query(None),
    starred: Optional[bool] = Query(None),
    sort_by: str = Query("added_at"),
    sort_dir: str = Query("desc"),
    limit: int = Query(50),
    offset: int = Query(0),
):
    tag_id_list = None
    if tag_ids:
        try:
            tag_id_list = [int(x) for x in tag_ids.split(",") if x.strip()]
        except ValueError:
            pass

    papers = database.get_papers(
        search=search,
        year_min=year_min,
        year_max=year_max,
        read_status=read_status,
        tag_ids=tag_id_list,
        starred=starred,
        sort_by=sort_by,
        sort_dir=sort_dir,
        limit=limit,
        offset=offset,
    )
    return papers


@app.get("/papers/{paper_id}", response_model=models.PaperDetailOut)
async def get_paper(paper_id: int):
    paper = database.get_paper(paper_id)
    if not paper:
        raise HTTPException(404, "Paper not found")
    paper["notes"] = database.get_paper_notes(paper_id)
    return paper


@app.put("/papers/{paper_id}", response_model=models.PaperOut)
async def update_paper(paper_id: int, body: models.PaperUpdate):
    data = {k: v for k, v in body.model_dump().items() if v is not None}
    paper = database.update_paper(paper_id, data)
    if not paper:
        raise HTTPException(404, "Paper not found")
    return paper


@app.delete("/papers/{paper_id}")
async def delete_paper(paper_id: int):
    paper = database.get_paper(paper_id)
    if not paper:
        raise HTTPException(404, "Paper not found")
    pdf_path = paper.get("pdf_path")
    if pdf_path:
        try:
            Path(pdf_path).unlink(missing_ok=True)
        except Exception:
            pass
    embeddings.delete_paper_embedding(paper_id)
    database.delete_paper(paper_id)
    return {"ok": True}


# --- Notes ---

@app.post("/papers/{paper_id}/notes", response_model=models.NoteOut)
async def add_note(paper_id: int, body: models.NoteCreate):
    if not database.get_paper(paper_id):
        raise HTTPException(404, "Paper not found")
    note = database.create_note(paper_id, body.content, body.highlight_text, body.page_number)
    database.refresh_fts_notes(paper_id)
    return note


@app.put("/papers/{paper_id}/notes/{note_id}", response_model=models.NoteOut)
async def update_note(paper_id: int, note_id: int, body: models.NoteUpdate):
    note = database.update_note(note_id, body.content, body.highlight_text, body.page_number)
    if not note:
        raise HTTPException(404, "Note not found")
    database.refresh_fts_notes(paper_id)
    return note


@app.delete("/papers/{paper_id}/notes/{note_id}")
async def delete_note(paper_id: int, note_id: int):
    deleted = database.delete_note(note_id)
    if not deleted:
        raise HTTPException(404, "Note not found")
    database.refresh_fts_notes(paper_id)
    return {"ok": True}


# --- Explanation ---

@app.get("/papers/{paper_id}/explanation")
async def get_explanation(paper_id: int):
    paper = database.get_paper(paper_id)
    if not paper:
        raise HTTPException(404, "Paper not found")
    return {
        "explanation": paper.get("explanation"),
        "explanation_status": paper.get("explanation_status", "pending"),
    }


@app.post("/papers/{paper_id}/explanation/regenerate")
async def regenerate_explanation(paper_id: int, background_tasks: BackgroundTasks):
    paper = database.get_paper(paper_id)
    if not paper:
        raise HTTPException(404, "Paper not found")
    database.update_paper(paper_id, {"explanation_status": "pending"})
    background_tasks.add_task(
        explanation_module.generate_and_store,
        paper_id,
        paper["title"],
        paper.get("authors") or [],
        paper.get("abstract") or "",
        paper.get("pdf_path"),
    )
    return {"ok": True, "status": "pending"}


# --- Related papers ---

@app.get("/papers/{paper_id}/related")
async def get_related(paper_id: int):
    if not database.get_paper(paper_id):
        raise HTTPException(404, "Paper not found")
    hits = await embeddings.get_related_papers(paper_id, limit=5)
    result = []
    for hit in hits:
        p = database.get_paper(hit["paper_id"])
        if p:
            p["similarity"] = hit["similarity"]
            result.append(p)
    return result


# --- Recategorize ---

@app.post("/papers/{paper_id}/recategorize")
async def recategorize(paper_id: int, background_tasks: BackgroundTasks):
    paper = database.get_paper(paper_id)
    if not paper:
        raise HTTPException(404, "Paper not found")
    database.update_paper(paper_id, {"categorization_status": "pending"})
    background_tasks.add_task(
        _post_ingest, paper_id, paper["title"], paper.get("abstract", ""), paper.get("pdf_path"), paper.get("authors", [])
    )
    return {"ok": True, "status": "pending"}


# --- Tags ---

@app.get("/tags")
async def list_tags():
    return database.get_all_tags()


@app.post("/tags", response_model=models.TagOut)
async def create_tag(body: models.TagCreate):
    tag = database.get_or_create_tag(body.name, source="manual", color=body.color)
    return tag


@app.delete("/tags/{tag_id}")
async def delete_tag(tag_id: int):
    deleted = database.delete_tag(tag_id)
    if not deleted:
        raise HTTPException(404, "Tag not found")
    return {"ok": True}


@app.post("/papers/{paper_id}/tags")
async def add_paper_tag(paper_id: int, body: models.TagAssign):
    if not database.get_paper(paper_id):
        raise HTTPException(404, "Paper not found")
    database.add_paper_tag(paper_id, body.tag_id)
    return {"ok": True}


@app.delete("/papers/{paper_id}/tags/{tag_id}")
async def remove_paper_tag(paper_id: int, tag_id: int):
    database.remove_paper_tag(paper_id, tag_id)
    return {"ok": True}


# --- Search ---

@app.post("/search/semantic")
async def semantic_search(body: models.SemanticSearchRequest):
    hits = await embeddings.semantic_search(body.query, limit=body.limit)
    result = []
    for hit in hits:
        p = database.get_paper(hit["paper_id"])
        if p:
            p["similarity"] = hit["similarity"]
            result.append(p)
    return result


# --- Collections ---

@app.get("/collections")
async def list_collections():
    return database.get_collections()


@app.post("/collections")
async def create_collection(body: models.CollectionCreate):
    return database.create_collection(body.name, body.description)


@app.get("/collections/{collection_id}")
async def get_collection(collection_id: int):
    col = database.get_collection(collection_id)
    if not col:
        raise HTTPException(404, "Collection not found")
    return col


@app.put("/collections/{collection_id}")
async def update_collection(collection_id: int, body: models.CollectionUpdate):
    col = database.update_collection(collection_id, body.name, body.description)
    if not col:
        raise HTTPException(404, "Collection not found")
    return col


@app.delete("/collections/{collection_id}")
async def delete_collection(collection_id: int):
    deleted = database.delete_collection(collection_id)
    if not deleted:
        raise HTTPException(404, "Collection not found")
    return {"ok": True}


@app.post("/collections/{collection_id}/papers")
async def add_paper_to_collection(collection_id: int, body: models.CollectionAddPaper):
    database.add_paper_to_collection(collection_id, body.paper_id)
    return {"ok": True}


@app.delete("/collections/{collection_id}/papers/{paper_id}")
async def remove_paper_from_collection(collection_id: int, paper_id: int):
    database.remove_paper_from_collection(collection_id, paper_id)
    return {"ok": True}


# --- Graph ---

@app.get("/graph", response_model=models.GraphResponse)
async def get_graph():
    return database.get_graph_data()


# --- Stats ---

@app.get("/stats", response_model=models.StatsResponse)
async def get_stats():
    return database.get_stats()


# --- Export ---

@app.get("/export/bibtex")
async def export_bibtex(collection_id: Optional[int] = Query(None)):
    content = export_module.export_bibtex(collection_id)
    return PlainTextResponse(content, media_type="text/plain")


@app.get("/export/notes/{paper_id}")
async def export_notes(paper_id: int):
    content = export_module.export_notes_markdown(paper_id)
    return PlainTextResponse(content, media_type="text/plain")


# --- Discovery ---

from pydantic import BaseModel as _BM

class DiscoverArxivRequest(_BM):
    topics: list[str] = []
    custom_query: str = ""
    max_results: int = 20
    sort_by: str = "submittedDate"

class ImportDiscoveredRequest(_BM):
    arxiv_id: str


@app.post("/discover/arxiv")
async def discover_arxiv(body: DiscoverArxivRequest):
    """Search arXiv by selected topics and/or custom query."""
    try:
        results = await discovery_module.search_arxiv_by_topics(
            topics=body.topics,
            custom_query=body.custom_query,
            max_results=min(body.max_results, 50),
            sort_by=body.sort_by,
        )
        # Annotate which papers are already in the library
        existing = {p.get("arxiv_id") for p in database.get_papers(limit=10000) if p.get("arxiv_id")}
        for r in results:
            r["already_imported"] = r["arxiv_id"] in existing
        return results
    except Exception as e:
        raise HTTPException(500, str(e))


@app.get("/discover/huggingface")
async def discover_huggingface(date: Optional[str] = Query(None)):
    """Fetch HuggingFace daily papers."""
    try:
        results = await discovery_module.fetch_hf_daily_papers(date=date)
        existing = {p.get("arxiv_id") for p in database.get_papers(limit=10000) if p.get("arxiv_id")}
        for r in results:
            r["already_imported"] = r.get("arxiv_id", "") in existing
        return results
    except Exception as e:
        raise HTTPException(500, str(e))


@app.post("/discover/import")
async def import_discovered(body: ImportDiscoveredRequest, background_tasks: BackgroundTasks):
    """Import a discovered paper by arXiv ID into the library."""
    arxiv_id = body.arxiv_id.strip()
    existing = database.get_papers(limit=10000)
    for p in existing:
        if p.get("arxiv_id") == arxiv_id:
            raise HTTPException(400, "Paper already in library")
    try:
        meta = await ingestion.fetch_arxiv_metadata(arxiv_id)
    except Exception as e:
        raise HTTPException(400, f"Failed to fetch metadata: {e}")
    citation_count = await ingestion.fetch_semantic_scholar_citations(arxiv_id=arxiv_id)
    meta["citation_count"] = citation_count
    paper = database.create_paper(meta)
    paper_id = paper["id"]

    final_filename = f"{paper_id}.pdf"
    watcher_module.mark_app_managed(final_filename)
    pdf_path = await ingestion.download_arxiv_pdf(arxiv_id, paper_id)
    if pdf_path:
        database.update_paper(paper_id, {"pdf_path": Path(pdf_path).name})
    background_tasks.add_task(_delayed_unmark, final_filename)   # unmark after 6 s

    paper = database.get_paper(paper_id)
    background_tasks.add_task(_post_ingest, paper_id, paper["title"], paper.get("abstract", ""), paper.get("pdf_path"), paper.get("authors", []))
    return paper


# --- PDF serving ---

@app.get("/pdfs/{paper_id}")
async def serve_pdf(paper_id: int):
    paper = database.get_paper(paper_id)
    if not paper:
        raise HTTPException(404, "Paper not found")

    stored = paper.get("pdf_path") or ""
    candidates = []

    if stored:
        # 1. Stored value is already just a filename → resolve against STORAGE_PDF
        candidates.append(STORAGE_PDF / Path(stored).name)
        # 2. In case the stored value is an absolute path that still exists
        candidates.append(Path(stored))

    # 3. Fallback: <paper_id>.pdf in the papers folder
    candidates.append(STORAGE_PDF / f"{paper_id}.pdf")

    for path in candidates:
        if path.exists():
            # Normalise: keep only the filename in DB from now on
            fname = path.name
            if stored != fname:
                database.update_paper(paper_id, {"pdf_path": fname})
            return FileResponse(str(path), media_type="application/pdf")

    raise HTTPException(404, "PDF file not found on disk")
