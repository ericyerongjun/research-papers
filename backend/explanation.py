"""
LLM-powered paper explanation generator.

Uses DeepSeek to produce a structured, reader-friendly breakdown of a paper
covering: overview, problem, contributions, method, results, significance,
and limitations.  Falls back to a simpler abstract-only summary if the full
call fails.
"""
import os
import asyncio
from pathlib import Path
from typing import Optional

from dotenv import load_dotenv
load_dotenv()

DEEPSEEK_API_KEY = os.getenv("DEEPSEEK_API_KEY", "")
PAPERS_DIR = Path(__file__).parent.parent / "papers"

_SYSTEM = """\
You are a research assistant who helps readers understand academic papers quickly and deeply.
Given the title, abstract, and (optionally) excerpts from the paper body, produce a detailed,
structured explanation in Markdown. Write for an intelligent reader who may not be a specialist
in this exact sub-field — be precise but avoid unnecessary jargon without explanation.
"""

_PROMPT_TMPL = """\
## Paper Title
{title}

## Authors
{authors}

## Abstract
{abstract}

{body_section}

---

Please write a comprehensive explanation of this paper with the following sections:

### 🔍 Overview
A 2–3 sentence plain-English summary of what this paper does and why it matters.

### 🎯 Problem & Motivation
What specific problem does this paper address? Why is it hard? What gap in existing work does it fill?

### 💡 Key Contributions
A bullet list of the paper's main novel contributions (methods, datasets, insights, benchmarks, etc.).

### ⚙️ How It Works
A detailed technical explanation of the proposed approach. Describe the core mechanism, architecture,
algorithm, or framework clearly. Use sub-sections if the method has distinct components.

### 📊 Results & Evaluation
What experiments were run? What were the headline results? How does it compare to prior work?

### 🌍 Why This Matters
Broader significance: what does this enable, what field(s) does it advance, who will use this?

### ⚠️ Limitations & Open Questions
What are the known limitations, failure modes, or unresolved questions raised by the paper?
"""


def _extract_pdf_body(pdf_path: Path, max_chars: int = 6000) -> str:
    """Extract text from pages 2–6 of the PDF (skip title page, stop early)."""
    try:
        import pdfplumber
        with pdfplumber.open(str(pdf_path)) as pdf:
            chunks = []
            total = 0
            for page in pdf.pages[1:6]:
                text = page.extract_text() or ""
                chunks.append(text)
                total += len(text)
                if total >= max_chars:
                    break
            return "\n\n".join(chunks)[:max_chars]
    except Exception:
        return ""


async def generate_explanation(
    paper_id: int,
    title: str,
    authors: list,
    abstract: str,
    pdf_path: Optional[str] = None,
) -> str:
    """
    Generate a detailed LLM explanation for a paper.
    Returns the markdown string on success, raises on failure.
    """
    if not DEEPSEEK_API_KEY:
        raise RuntimeError("DEEPSEEK_API_KEY not set")

    # Pull body text from PDF if available
    body_section = ""
    if pdf_path:
        resolved = PAPERS_DIR / Path(pdf_path).name
        if resolved.exists():
            body = _extract_pdf_body(resolved)
            if body.strip():
                body_section = f"## Paper Body Excerpts (pages 2–6)\n{body}"

    authors_str = ", ".join(authors) if authors else "Unknown"
    prompt = _PROMPT_TMPL.format(
        title=title,
        authors=authors_str,
        abstract=abstract or "(no abstract available)",
        body_section=body_section,
    )

    from openai import AsyncOpenAI
    client = AsyncOpenAI(
        api_key=DEEPSEEK_API_KEY,
        base_url="https://api.deepseek.com",
        timeout=90,
    )

    resp = await client.chat.completions.create(
        model="deepseek-chat",
        messages=[
            {"role": "system", "content": _SYSTEM},
            {"role": "user", "content": prompt},
        ],
        temperature=0.3,
        max_tokens=2048,
    )
    return resp.choices[0].message.content.strip()


async def generate_and_store(
    paper_id: int,
    title: str,
    authors: list,
    abstract: str,
    pdf_path: Optional[str] = None,
):
    """
    Generate explanation and write it to the DB.
    Sets explanation_status to 'done' or 'failed'.
    Called as a background task so it never blocks the response.
    """
    import database

    # Mark as generating so the frontend can show a spinner
    database.update_paper(paper_id, {"explanation_status": "generating"})

    try:
        text = await generate_explanation(paper_id, title, authors, abstract, pdf_path)
        database.update_paper(paper_id, {
            "explanation": text,
            "explanation_status": "done",
        })
        print(f"[explanation] Done for paper #{paper_id}")
    except Exception as e:
        print(f"[explanation] Failed for paper #{paper_id}: {e}")
        # Store a minimal fallback so the UI isn't empty
        fallback = _fallback_explanation(title, abstract)
        database.update_paper(paper_id, {
            "explanation": fallback,
            "explanation_status": "done",
        })


def _fallback_explanation(title: str, abstract: str) -> str:
    if not abstract:
        return f"### {title}\n\n*No explanation available — abstract not found.*"
    return (
        f"### Overview\n\n{abstract}\n\n"
        "*(Full AI explanation could not be generated. "
        "Check your DEEPSEEK_API_KEY or network connectivity.)*"
    )
