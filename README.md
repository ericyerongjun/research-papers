# PaperBase — Research Paper Manager

A full-stack research paper management system with AI-powered topic categorization, semantic search, and a knowledge graph.

## Stack
- **Backend**: FastAPI (Python) + SQLite FTS5
- **Frontend**: React + Tailwind CSS (Vite)
- **Vector Search**: ChromaDB + sentence-transformers (all-MiniLM-L6-v2)
- **PDF Parsing**: pdfplumber
- **AI Categorization**: DeepSeek API (OpenAI-compatible)

## Quick Start

### Option 1: `start.sh` (recommended)
```bash
# Set your DeepSeek API key first:
echo 'DEEPSEEK_API_KEY=your_key_here' > backend/.env

bash start.sh
```
Opens at http://localhost:3000

### Option 2: Docker Compose
```bash
docker-compose up --build
```

### Option 3: Manual
```bash
# Backend
cd backend
python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000

# Frontend (separate terminal)
cd frontend
npm install && npm run dev -- --port 3000
```

## Seed Demo Data
```bash
cd backend
source venv/bin/activate
python ../seed.py
```
Adds 3 papers: MemGPT, Mamba, and LoRA — each with metadata, PDF download, embeddings, and AI categorization.

## Configuration
Edit `backend/.env`:
```
DEEPSEEK_API_KEY=your_deepseek_key
```
If no key is set, keyword-based fallback categorization is used automatically.

## Features

### Paper Ingestion
- **arXiv ID** — fetches metadata + PDF automatically
- **DOI** — fetches via CrossRef API
- **PDF Upload** — extract metadata from file

### Organization
- Manual & AI-generated topic tags (✦ sparkle icon)
- Collections (group papers into projects)
- Read status: unread / reading / read / archived
- Star/bookmark papers

### Search
- **Full-text search** (SQLite FTS5) over title, abstract, notes
- **Semantic search** (ChromaDB embeddings) by natural language

### Views
- **Library** — grid/list toggle with filters
- **Paper Detail** — metadata, PDF viewer, notes, related papers
- **Dashboard** — stats, topic donut chart, tag cloud, reading list
- **Knowledge Graph** — force-directed graph (react-force-graph-2d)
- **Collections** — group & export papers

### Export
- **BibTeX** — full library or per-collection
- **Markdown** — notes for any paper

## AI Topic Taxonomy
Agent Memory, Self-Evolving Agent, RAG, Multi-Agent Systems, Transformers,
Diffusion Models, Mamba / SSM, KV Cache, Model Acceleration, Graph Neural Networks,
Reinforcement Learning, LLM Fine-Tuning, Convex Optimization, High-Dimensional Statistics,
Probability Theory, Linear Algebra, Real Analysis, Functional Analysis,
Mathematical Models, Numerical Methods, Computer Vision, NLP, Multimodal

## Project Structure
```
research-papers/
├── backend/
│   ├── main.py           # FastAPI app + all routes
│   ├── database.py       # SQLite schema, FTS5, queries
│   ├── embeddings.py     # ChromaDB + sentence-transformers
│   ├── ingestion.py      # arXiv, DOI, PDF parsing
│   ├── categorization.py # DeepSeek + keyword fallback
│   ├── export.py         # BibTeX + Markdown export
│   ├── models.py         # Pydantic schemas
│   ├── requirements.txt
│   ├── .env              # DEEPSEEK_API_KEY
│   └── storage/
│       ├── pdfs/         # Local downloaded PDFs (gitignored)
│       └── chroma/       # ChromaDB vector store
├── frontend/
│   └── src/
│       ├── pages/        # Dashboard, Library, PaperDetail, Graph, ...
│       ├── components/   # Sidebar, PaperCard, TagBadge, NoteEditor, ...
│       └── api/          # axios clients
├── seed.py               # Demo data loader
├── start.sh              # One-command startup
└── docker-compose.yml
```

Paper PDFs in `papers/` and `backend/storage/pdfs/` stay local and are not committed.
