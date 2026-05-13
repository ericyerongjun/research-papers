import re
import time
import json
import asyncio
import httpx
import pdfplumber
from pathlib import Path
from typing import Optional

STORAGE_PDF = Path(__file__).parent.parent / "papers"
STORAGE_PDF.mkdir(parents=True, exist_ok=True)


async def fetch_arxiv_metadata(arxiv_id: str, retries: int = 3) -> dict:
    clean_id = arxiv_id.strip().replace("https://arxiv.org/abs/", "").split("v")[0]
    url = f"https://export.arxiv.org/api/query?id_list={clean_id}"

    for attempt in range(retries):
        try:
            async with httpx.AsyncClient(timeout=30) as client:
                resp = await client.get(url)
                resp.raise_for_status()
                text = resp.text

            import xml.etree.ElementTree as ET
            ns = {
                "atom": "http://www.w3.org/2005/Atom",
                "arxiv": "http://arxiv.org/schemas/atom",
            }
            root = ET.fromstring(text)
            entry = root.find("atom:entry", ns)
            if entry is None:
                raise ValueError(f"No entry found for arXiv ID: {clean_id}")

            title_el = entry.find("atom:title", ns)
            title = title_el.text.strip().replace("\n", " ") if title_el is not None else "Unknown"

            abstract_el = entry.find("atom:summary", ns)
            abstract = abstract_el.text.strip().replace("\n", " ") if abstract_el is not None else ""

            authors = []
            for author_el in entry.findall("atom:author", ns):
                name_el = author_el.find("atom:name", ns)
                if name_el is not None:
                    authors.append(name_el.text.strip())

            published_el = entry.find("atom:published", ns)
            year = None
            if published_el is not None:
                try:
                    year = int(published_el.text[:4])
                except Exception:
                    pass

            journal_ref_el = entry.find("arxiv:journal_ref", ns)
            venue = journal_ref_el.text.strip() if journal_ref_el is not None else None

            doi_el = entry.find("arxiv:doi", ns)
            doi = doi_el.text.strip() if doi_el is not None else None

            pdf_link = None
            for link in entry.findall("atom:link", ns):
                if link.get("title") == "pdf":
                    pdf_link = link.get("href")
                    break

            return {
                "title": title,
                "authors": authors,
                "year": year,
                "venue": venue,
                "abstract": abstract,
                "arxiv_id": clean_id,
                "doi": doi,
                "pdf_url": pdf_link,
            }
        except Exception as e:
            if attempt < retries - 1:
                await asyncio.sleep(2 ** attempt)
            else:
                raise RuntimeError(f"Failed to fetch arXiv metadata: {e}")


async def download_arxiv_pdf(arxiv_id: str, paper_id: int) -> Optional[str]:
    clean_id = arxiv_id.strip().split("v")[0]
    pdf_url = f"https://arxiv.org/pdf/{clean_id}"
    dest = STORAGE_PDF / f"{paper_id}.pdf"

    try:
        async with httpx.AsyncClient(timeout=60, follow_redirects=True) as client:
            resp = await client.get(pdf_url)
            resp.raise_for_status()
            dest.write_bytes(resp.content)
        return str(dest)
    except Exception:
        return None


async def fetch_doi_metadata(doi: str) -> dict:
    url = f"https://api.crossref.org/works/{doi}"
    headers = {"User-Agent": "ResearchPaperManager/1.0 (mailto:user@example.com)"}

    async with httpx.AsyncClient(timeout=20) as client:
        resp = await client.get(url, headers=headers)
        resp.raise_for_status()
        data = resp.json()

    work = data.get("message", {})

    title_list = work.get("title", [])
    title = title_list[0] if title_list else "Unknown"

    authors = []
    for author in work.get("author", []):
        given = author.get("given", "")
        family = author.get("family", "")
        full = f"{given} {family}".strip()
        if full:
            authors.append(full)

    year = None
    date_parts = work.get("published-print", work.get("published-online", {})).get("date-parts", [[]])
    if date_parts and date_parts[0]:
        try:
            year = int(date_parts[0][0])
        except Exception:
            pass

    venue = None
    container = work.get("container-title", [])
    if container:
        venue = container[0]

    abstract = work.get("abstract", "")
    if abstract:
        abstract = re.sub(r"<[^>]+>", "", abstract).strip()

    citation_count = work.get("is-referenced-by-count", 0)

    arxiv_id = None
    for link in work.get("link", []):
        url_val = link.get("URL", "")
        if "arxiv" in url_val.lower():
            match = re.search(r"(\d{4}\.\d{4,5})", url_val)
            if match:
                arxiv_id = match.group(1)
                break

    return {
        "title": title,
        "authors": authors,
        "year": year,
        "venue": venue,
        "abstract": abstract,
        "doi": doi,
        "arxiv_id": arxiv_id,
        "citation_count": citation_count,
    }


async def fetch_semantic_scholar_citations(arxiv_id: Optional[str] = None, doi: Optional[str] = None) -> int:
    if not arxiv_id and not doi:
        return 0
    try:
        if arxiv_id:
            paper_id = f"ARXIV:{arxiv_id}"
        else:
            paper_id = f"DOI:{doi}"
        url = f"https://api.semanticscholar.org/graph/v1/paper/{paper_id}?fields=citationCount"
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.get(url)
            if resp.status_code == 200:
                return resp.json().get("citationCount", 0)
    except Exception:
        pass
    return 0


def extract_pdf_text(pdf_path: str) -> dict:
    result = {"text": "", "page_count": 0}
    try:
        with pdfplumber.open(pdf_path) as pdf:
            result["page_count"] = len(pdf.pages)
            pages_text = []
            for page in pdf.pages[:30]:
                text = page.extract_text()
                if text:
                    pages_text.append(text)
            result["text"] = "\n".join(pages_text)
    except Exception:
        pass
    return result


def extract_metadata_from_pdf_text(text: str) -> dict:
    metadata = {}
    lines = [l.strip() for l in text.split("\n") if l.strip()]

    if lines:
        candidate = lines[0]
        if len(candidate) > 10 and len(candidate) < 300:
            metadata["title"] = candidate

    return metadata


async def save_uploaded_pdf(file_content: bytes, paper_id: int) -> str:
    dest = STORAGE_PDF / f"{paper_id}.pdf"
    dest.write_bytes(file_content)
    return str(dest)
