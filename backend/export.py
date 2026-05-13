import json
import re
from typing import Optional
import database


def _make_cite_key(paper: dict) -> str:
    authors = paper.get("authors", [])
    first_author = ""
    if authors:
        name = authors[0] if isinstance(authors[0], str) else str(authors[0])
        parts = name.split()
        first_author = parts[-1].lower() if parts else "unknown"
    year = paper.get("year", "0000")
    title = paper.get("title", "")
    title_word = re.sub(r"[^a-z]", "", title.lower().split()[0]) if title.split() else "paper"
    key = f"{first_author}{year}{title_word}"
    return re.sub(r"[^a-z0-9]", "", key)


def _paper_to_bibtex(paper: dict) -> str:
    cite_key = _make_cite_key(paper)
    authors = paper.get("authors", [])
    author_str = " and ".join(authors) if authors else "Unknown"
    title = paper.get("title", "Unknown").replace("{", "").replace("}", "")
    year = paper.get("year", "")
    venue = paper.get("venue", "")
    abstract = paper.get("abstract", "").replace("{", "").replace("}", "")
    arxiv_id = paper.get("arxiv_id", "")
    doi = paper.get("doi", "")

    entry_type = "inproceedings" if venue else "article"
    venue_field = "booktitle" if venue else "journal"

    lines = [f"@{entry_type}{{{cite_key},"]
    lines.append(f'  author = {{{author_str}}},')
    lines.append(f'  title = {{{{{title}}}}},')
    if year:
        lines.append(f'  year = {{{year}}},')
    if venue:
        lines.append(f'  {venue_field} = {{{venue}}},')
    if abstract:
        lines.append(f'  abstract = {{{abstract[:500]}}},')
    if arxiv_id:
        lines.append(f'  eprint = {{{arxiv_id}}},')
        lines.append('  archivePrefix = {arXiv},')
    if doi:
        lines.append(f'  doi = {{{doi}}},')
    lines.append("}")
    return "\n".join(lines)


def export_bibtex(collection_id: Optional[int] = None) -> str:
    if collection_id is not None:
        col = database.get_collection(collection_id)
        papers = col["papers"] if col else []
    else:
        papers = database.get_papers(limit=10000)

    entries = [_paper_to_bibtex(p) for p in papers]
    return "\n\n".join(entries)


def export_notes_markdown(paper_id: int) -> str:
    paper = database.get_paper(paper_id)
    if not paper:
        return "# Paper not found\n"

    notes = database.get_paper_notes(paper_id)
    title = paper.get("title", "Unknown")
    authors = paper.get("authors", [])
    year = paper.get("year", "")

    lines = [f"# Notes: {title}"]
    if authors:
        lines.append(f"**Authors:** {', '.join(authors)}")
    if year:
        lines.append(f"**Year:** {year}")
    lines.append("")

    if not notes:
        lines.append("_No notes yet._")
    else:
        for note in notes:
            if note.get("page_number"):
                lines.append(f"## Page {note['page_number']}")
            if note.get("highlight_text"):
                lines.append(f"> {note['highlight_text']}")
                lines.append("")
            lines.append(note["content"])
            lines.append(f"*{note['created_at'][:10]}*")
            lines.append("")

    return "\n".join(lines)
