FROM python:3.11-slim

WORKDIR /app

# Build dependencies for chromadb / sentence-transformers
RUN apt-get update && \
    apt-get install -y --no-install-recommends gcc g++ && \
    rm -rf /var/lib/apt/lists/*

# Install Python deps first (layer cache)
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Pre-download the embedding model so first startup is fast
RUN python -c "from sentence_transformers import SentenceTransformer; SentenceTransformer('all-MiniLM-L6-v2')"

COPY . .

# /papers is the watch folder (mounted from host via docker-compose volume)
# /app/storage holds ChromaDB + SQLite
RUN mkdir -p /papers /app/storage

EXPOSE 8777
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8777"]
