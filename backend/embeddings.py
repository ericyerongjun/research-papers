import asyncio
from pathlib import Path
from typing import Optional
import chromadb
from chromadb.config import Settings
from sentence_transformers import SentenceTransformer

CHROMA_PATH = Path(__file__).parent / "storage" / "chroma"
COLLECTION_NAME = "paper_abstracts"

_model: Optional[SentenceTransformer] = None
_chroma_client: Optional[chromadb.Client] = None
_collection = None


def _get_model() -> SentenceTransformer:
    global _model
    if _model is None:
        _model = SentenceTransformer("all-MiniLM-L6-v2")
    return _model


def _get_collection():
    global _chroma_client, _collection
    if _chroma_client is None:
        CHROMA_PATH.mkdir(parents=True, exist_ok=True)
        _chroma_client = chromadb.PersistentClient(path=str(CHROMA_PATH))
    if _collection is None:
        _collection = _chroma_client.get_or_create_collection(
            name=COLLECTION_NAME,
            metadata={"hnsw:space": "cosine"},
        )
    return _collection


def embed_text(text: str) -> list[float]:
    model = _get_model()
    return model.encode(text, normalize_embeddings=True).tolist()


async def embed_paper(paper_id: int, title: str, abstract: str):
    text = f"{title}. {abstract}" if abstract else title
    loop = asyncio.get_event_loop()
    embedding = await loop.run_in_executor(None, embed_text, text)
    collection = _get_collection()
    collection.upsert(
        ids=[str(paper_id)],
        embeddings=[embedding],
        documents=[text],
        metadatas=[{"paper_id": paper_id, "title": title}],
    )


async def get_related_papers(paper_id: int, limit: int = 5) -> list[dict]:
    collection = _get_collection()
    try:
        existing = collection.get(ids=[str(paper_id)], include=["embeddings"])
        if not existing["embeddings"]:
            return []
        embedding = existing["embeddings"][0]
        results = collection.query(
            query_embeddings=[embedding],
            n_results=limit + 1,
            include=["metadatas", "distances"],
        )
        related = []
        for i, meta in enumerate(results["metadatas"][0]):
            pid = int(results["ids"][0][i])
            if pid == paper_id:
                continue
            distance = results["distances"][0][i]
            related.append({
                "paper_id": pid,
                "similarity": round(1 - distance, 4),
            })
        return related[:limit]
    except Exception:
        return []


async def semantic_search(query: str, limit: int = 10) -> list[dict]:
    loop = asyncio.get_event_loop()
    embedding = await loop.run_in_executor(None, embed_text, query)
    collection = _get_collection()
    try:
        results = collection.query(
            query_embeddings=[embedding],
            n_results=limit,
            include=["metadatas", "distances"],
        )
        hits = []
        for i, meta in enumerate(results["metadatas"][0]):
            distance = results["distances"][0][i]
            hits.append({
                "paper_id": int(results["ids"][0][i]),
                "similarity": round(1 - distance, 4),
            })
        return hits
    except Exception:
        return []


def delete_paper_embedding(paper_id: int):
    try:
        collection = _get_collection()
        collection.delete(ids=[str(paper_id)])
    except Exception:
        pass
