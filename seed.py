"""
Seed script: adds 3 demo arXiv papers.
Run from /backend: python ../seed.py  (or from root: python seed.py)
"""
import asyncio
import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "backend"))

import database
import ingestion
import categorization
import embeddings

database.init_db()

PAPERS = [
    "2310.08560",  # MemGPT
    "2312.00752",  # Mamba
    "2106.09685",  # LoRA
]


async def seed():
    for arxiv_id in PAPERS:
        existing = database.get_papers()
        if any(p.get("arxiv_id") == arxiv_id for p in existing):
            print(f"[skip] {arxiv_id} already exists")
            continue

        print(f"[fetch] {arxiv_id} ...")
        try:
            meta = await ingestion.fetch_arxiv_metadata(arxiv_id)
        except Exception as e:
            print(f"  ERROR fetching metadata: {e}")
            continue

        citation_count = await ingestion.fetch_semantic_scholar_citations(arxiv_id=arxiv_id)
        meta["citation_count"] = citation_count

        paper = database.create_paper(meta)
        paper_id = paper["id"]
        print(f"  Created paper #{paper_id}: {paper['title'][:60]}")

        pdf_path = await ingestion.download_arxiv_pdf(arxiv_id, paper_id)
        if pdf_path:
            database.update_paper(paper_id, {"pdf_path": pdf_path})
            print(f"  PDF saved to {pdf_path}")
        else:
            print("  Could not download PDF")

        print(f"  Embedding ...")
        try:
            await embeddings.embed_paper(paper_id, paper["title"], paper.get("abstract", ""))
        except Exception as e:
            print(f"  Embed error: {e}")

        print(f"  Categorizing ...")
        try:
            topics = await categorization.categorize_paper(paper["title"], paper.get("abstract", ""))
            database.set_paper_ai_tags(paper_id, topics)
            database.update_paper(paper_id, {"categorization_status": "done"})
            print(f"  Topics: {topics}")
        except Exception as e:
            print(f"  Categorize error: {e}")

    print("\nSeeding complete.")


if __name__ == "__main__":
    asyncio.run(seed())
