"""
Paper discovery: arXiv topic search + HuggingFace daily papers.
"""
import asyncio
import os
import xml.etree.ElementTree as ET
from typing import Optional
import httpx
from dotenv import load_dotenv

load_dotenv()

# --- Topic → arXiv search query mapping ---

TOPIC_QUERIES = {
    "Agent Memory":             "ti_abs:\"agent memory\" OR ti_abs:\"memory augmented agent\" OR ti_abs:\"memory-augmented\"",
    "Self-Evolving Agent":      "ti_abs:\"self-evolving\" OR ti_abs:\"self-improvement\" OR ti_abs:\"self-refine\" OR ti_abs:\"autonomous agent improvement\"",
    "RAG":                      "ti_abs:\"retrieval augmented generation\" OR ti_abs:\"retrieval-augmented generation\" OR ti_abs:\"RAG\"",
    "Multi-Agent Systems":      "ti_abs:\"multi-agent\" OR ti_abs:\"multiagent\" OR ti_abs:\"multi agent system\"",
    "Transformers":             "ti_abs:\"transformer\" AND ti_abs:\"attention\" AND cat:cs.LG",
    "Diffusion Models":         "ti_abs:\"diffusion model\" OR ti_abs:\"score matching\" OR ti_abs:\"denoising diffusion\"",
    "Mamba / SSM":              "ti_abs:\"mamba\" OR ti_abs:\"state space model\" OR ti_abs:\"selective state space\"",
    "KV Cache":                 "ti_abs:\"kv cache\" OR ti_abs:\"key-value cache\" OR ti_abs:\"attention cache\"",
    "Model Acceleration":       "ti_abs:\"model compression\" OR ti_abs:\"quantization\" OR ti_abs:\"pruning\" OR ti_abs:\"knowledge distillation\" OR ti_abs:\"inference acceleration\"",
    "Graph Neural Networks":    "ti_abs:\"graph neural network\" OR ti_abs:\"GNN\" OR ti_abs:\"graph convolutional\"",
    "Reinforcement Learning":   "ti_abs:\"reinforcement learning\" OR ti_abs:\"policy gradient\" OR ti_abs:\"RLHF\"",
    "LLM Fine-Tuning":          "ti_abs:\"fine-tuning\" AND ti_abs:\"language model\" OR ti_abs:\"LoRA\" OR ti_abs:\"instruction tuning\" OR ti_abs:\"PEFT\"",
    "Convex Optimization":      "ti_abs:\"convex optimization\" OR ti_abs:\"convex programming\"",
    "High-Dimensional Statistics": "ti_abs:\"high-dimensional\" AND ti_abs:\"statistics\" OR ti_abs:\"high dimensional statistics\"",
    "Probability Theory":       "ti_abs:\"probability theory\" OR ti_abs:\"stochastic process\" OR ti_abs:\"martingale\"",
    "Linear Algebra":           "ti_abs:\"linear algebra\" OR ti_abs:\"matrix decomposition\" OR ti_abs:\"eigenvalue\"",
    "Real Analysis":            "ti_abs:\"real analysis\" OR ti_abs:\"measure theory\" OR ti_abs:\"functional analysis\"",
    "Functional Analysis":      "ti_abs:\"functional analysis\" OR ti_abs:\"Banach space\" OR ti_abs:\"Hilbert space\"",
    "Mathematical Models":      "ti_abs:\"mathematical model\" OR ti_abs:\"mathematical modeling\"",
    "Numerical Methods":        "ti_abs:\"numerical method\" OR ti_abs:\"finite element\" OR ti_abs:\"numerical analysis\"",
    "Computer Vision":          "ti_abs:\"computer vision\" OR ti_abs:\"image recognition\" OR ti_abs:\"object detection\" OR ti_abs:\"semantic segmentation\"",
    "NLP":                      "ti_abs:\"natural language processing\" OR ti_abs:\"text classification\" OR ti_abs:\"named entity recognition\"",
    "Multimodal":               "ti_abs:\"multimodal\" OR ti_abs:\"vision language\" OR ti_abs:\"vision-language model\"",
}

ARXIV_NS = {
    "atom": "http://www.w3.org/2005/Atom",
    "arxiv": "http://arxiv.org/schemas/atom",
    "opensearch": "http://a9.com/-/spec/opensearch/1.1/",
}


def _parse_arxiv_entry(entry: ET.Element) -> dict:
    def text(tag):
        el = entry.find(tag, ARXIV_NS)
        return el.text.strip() if el is not None and el.text else ""

    title = text("atom:title").replace("\n", " ").replace("  ", " ")
    abstract = text("atom:summary").replace("\n", " ").replace("  ", " ")
    published = text("atom:published")
    year = int(published[:4]) if published else None

    authors = [
        n.text.strip()
        for a in entry.findall("atom:author", ARXIV_NS)
        if (n := a.find("atom:name", ARXIV_NS)) is not None and n.text
    ]

    arxiv_id = ""
    id_el = entry.find("atom:id", ARXIV_NS)
    if id_el is not None and id_el.text:
        arxiv_id = id_el.text.strip().split("/abs/")[-1].split("v")[0]

    doi = text("arxiv:doi")
    journal_ref = text("arxiv:journal_ref") or None

    return {
        "arxiv_id": arxiv_id,
        "title": title,
        "authors": authors,
        "year": year,
        "abstract": abstract,
        "venue": journal_ref,
        "doi": doi or None,
    }


async def search_arxiv_by_topics(
    topics: list[str],
    custom_query: str = "",
    max_results: int = 20,
    sort_by: str = "submittedDate",   # submittedDate | relevance | lastUpdatedDate
) -> list[dict]:
    """
    Build a combined arXiv search query from selected topics and/or a free-text query.
    Returns a list of paper dicts ready for display (not yet imported).
    """
    parts = []

    if topics:
        topic_parts = []
        for t in topics:
            if t in TOPIC_QUERIES:
                topic_parts.append(f"({TOPIC_QUERIES[t]})")
        if topic_parts:
            parts.append(" OR ".join(topic_parts))

    if custom_query.strip():
        parts.append(f"ti_abs:\"{custom_query.strip()}\"")

    if not parts:
        return []

    query = " OR ".join(parts)

    params = {
        "search_query": query,
        "start": 0,
        "max_results": max_results,
        "sortBy": sort_by,
        "sortOrder": "descending",
    }

    try:
        async with httpx.AsyncClient(timeout=20) as client:
            resp = await client.get("https://export.arxiv.org/api/query", params=params)
            resp.raise_for_status()
            text = resp.text

        root = ET.fromstring(text)
        entries = root.findall("atom:entry", ARXIV_NS)
        return [_parse_arxiv_entry(e) for e in entries]
    except Exception as e:
        raise RuntimeError(f"arXiv search failed: {e}")


# --- HuggingFace Daily Papers ---

async def fetch_hf_daily_papers(date: Optional[str] = None) -> list[dict]:
    """
    Fetch HuggingFace daily papers from the HF API.
    date format: YYYY-MM-DD (defaults to today / latest).
    Returns normalized paper dicts.
    """
    url = "https://huggingface.co/api/daily_papers"
    params = {}
    if date:
        params["date"] = date

    hf_token = os.getenv("HF_TOKEN", "")
    headers = {"User-Agent": "PaperBase/1.0"}
    if hf_token:
        headers["Authorization"] = f"Bearer {hf_token}"

    try:
        async with httpx.AsyncClient(timeout=20, headers=headers) as client:
            resp = await client.get(url, params=params)
            resp.raise_for_status()
            data = resp.json()
    except Exception as e:
        raise RuntimeError(f"HuggingFace API error: {e}")

    papers = []
    for item in data:
        paper = item.get("paper", {})
        arxiv_id = paper.get("id", "")
        title = paper.get("title", "").replace("\n", " ").strip()
        abstract = paper.get("summary", "").replace("\n", " ").strip()
        authors_raw = paper.get("authors", [])
        authors = [a.get("name", "") for a in authors_raw if a.get("name")]
        published = paper.get("publishedAt", "")
        year = int(published[:4]) if published else None
        upvotes = item.get("numComments", 0) + item.get("totalScore", 0)
        thumbnail = item.get("thumbnail", None)

        papers.append({
            "arxiv_id": arxiv_id,
            "title": title,
            "authors": authors,
            "year": year,
            "abstract": abstract,
            "venue": None,
            "doi": None,
            "upvotes": upvotes,
            "thumbnail": thumbnail,
            "hf_page": f"https://huggingface.co/papers/{arxiv_id}" if arxiv_id else None,
            "published_at": published,
        })

    return papers
