# DocuMind Q&A — Production-Ready RAG System

A full-stack **Retrieval-Augmented Generation (RAG)** application that lets users upload internal documents (PDF, DOCX, TXT, Markdown, Confluence HTML) and ask natural-language questions. The system returns **accurate answers with source citations, evidence snippets, and confidence scores**.

---

## Table of Contents

- [Architecture Overview](#architecture-overview)
- [System Design Diagram](#system-design-diagram)
- [Design Rationale](#design-rationale)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Quick Start — Docker](#quick-start--docker)
- [Quick Start — Local Development](#quick-start--local-development)
- [API Reference](#api-reference)
- [Environment Variables](#environment-variables)
- [Sample Inputs and Outputs](#sample-inputs-and-outputs)
- [Assumptions](#assumptions)
- [Tradeoffs](#tradeoffs)
- [Failure Modes and Mitigations](#failure-modes-and-mitigations)
- [Future Improvements](#future-improvements)
- [License](#license)

---

## Architecture Overview

The system follows a standard RAG pipeline with five major stages:

### 1. Data Ingestion Pipeline
- Users upload documents via the React frontend or the REST API.
- The backend detects the file type and routes it to the appropriate parser:
  - **PDF** → `PyPDF` (page-aware extraction)
  - **DOCX** → `python-docx` (paragraph + table extraction)
  - **TXT / Markdown** → direct text read
  - **Confluence HTML** → `unstructured` library for clean text extraction

### 2. Data Cleaning and Preprocessing
- Strip invisible/control characters
- Normalize whitespace (collapse multiple spaces/newlines)
- Remove boilerplate headers and footers
- Preserve semantic structure (paragraphs, sections)

### 3. Chunking Strategy
| Parameter | Value | Rationale |
|-----------|-------|-----------|
| **Chunk Size** | 1000 characters | Fits comfortably within the 8k token context window of `gpt-4o-mini` while retaining enough context for meaningful retrieval. |
| **Chunk Overlap** | 200 characters | Preserves continuity for questions that span chunk boundaries — prevents information loss at split points. |
| **Method** | Recursive splitting on semantic boundaries (`\n\n` → `\n` → `. ` → ` ` → character) | Prioritizes natural text boundaries (paragraphs, sentences) over arbitrary character cuts. |

### 4. Embedding and Indexing
| Parameter | Value |
|-----------|-------|
| **Embedding Model** | `text-embedding-3-small` (OpenAI) |
| **Embedding Dimensions** | 1536 |
| **Token Limit** | 8191 tokens per input |
| **Vector Database** | ChromaDB (self-hosted, persistent) |
| **Indexing Strategy** | HNSW (Hierarchical Navigable Small World) for fast approximate nearest-neighbor search |

**Why a vector database instead of SQL?**
SQL databases support exact keyword matching (e.g., `LIKE`, full-text search) but cannot capture semantic meaning. A vector database stores high-dimensional embeddings and performs similarity search in latent space, enabling the system to find documents that are *semantically* related to a query even when they share no keywords.

### 5. Query and Retrieval
| Step | Details |
|------|---------|
| **Query Embedding** | Same model (`text-embedding-3-small`) — ensures the query lives in the same vector space as document chunks. |
| **Similarity Search** | Top-k retrieval (k=6) using cosine distance via ChromaDB. |
| **Threshold Filtering** | Chunks with distance > 0.30 are discarded to avoid irrelevant context. |
| **Context Assembly** | Top chunks are concatenated (respecting token limits) and injected into the LLM prompt. |
| **LLM Generation** | `gpt-4o-mini` generates an answer with inline citations `[[source.pdf, p.3]]`. |
| **Partial Answer Handling** | The prompt includes a guard: *"If the context does not contain enough information, say: I don't have enough information to answer."* |
| **Citation Extraction** | Citations are parsed from the LLM response and returned as structured metadata. |

---

## System Design Diagram

```mermaid
graph TD
    subgraph "Frontend (React + Vite)"
        UI[Web UI — Upload & Chat]
    end

    subgraph "Backend (FastAPI)"
        API[REST API]
        PARSE[Document Parser]
        CLEAN[Text Cleaner]
        CHUNK[Recursive Chunker]
        EMBED[Embedding Service]
        RAG[RAG Engine]
    end

    subgraph "AI Services (OpenAI)"
        EMB_MODEL["text-embedding-3-small"]
        LLM_MODEL["gpt-4o-mini"]
    end

    subgraph "Storage"
        CHROMA[(ChromaDB — Vector Store)]
        FILES[(File Storage — Docker Volume)]
    end

    UI -->|"POST /api/upload"| API
    UI -->|"POST /api/query"| API
    UI -->|"GET /api/documents"| API

    API --> PARSE --> CLEAN --> CHUNK
    CHUNK --> EMBED
    EMBED -->|generate embeddings| EMB_MODEL
    EMBED -->|store vectors + metadata| CHROMA
    API -->|save uploaded file| FILES

    API --> RAG
    RAG -->|embed query| EMB_MODEL
    RAG -->|similarity search| CHROMA
    RAG -->|generate answer| LLM_MODEL
    RAG -->|cited response| API --> UI
```

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| **Frontend** | React 19 + Vite |
| **Backend** | Python 3.12 + FastAPI |
| **AI / LLM** | OpenAI API (`gpt-4o-mini`, `text-embedding-3-small`) |
| **RAG Pipeline** | LangChain |
| **Vector Store** | ChromaDB (persistent, self-hosted) |
| **Document Parsing** | PyPDF, python-docx, Unstructured |
| **Containerization** | Docker + Docker Compose |
| **Reverse Proxy** | Nginx (frontend container) |

---

## Project Structure

```
DocuMind Q&A/
│
├── .env.example              # Template for environment variables
├── .gitignore
├── README.md                 # This file
├── docker-compose.yml        # Orchestrates backend + frontend containers
│
├── backend/
│   ├── Dockerfile            # Multi-stage build (builder → runtime)
│   ├── requirements.txt      # Python dependencies
│   └── app/
│       ├── __init__.py
│       ├── config.py          # Environment variables and paths
│       ├── main.py            # FastAPI app with all endpoints
│       ├── document_parser.py # PDF, DOCX, TXT, MD parsers + chunker
│       ├── vector_store.py    # ChromaDB wrapper (ingest, query, delete)
│       └── rag_engine.py      # RAG pipeline (retrieval + LLM generation)
│
└── frontend/
    ├── Dockerfile             # Node build → Nginx serve
    ├── nginx.conf             # Nginx config with API proxy
    ├── package.json
    ├── package-lock.json
    ├── vite.config.js
    ├── index.html
    └── src/
        ├── main.jsx           # React entry point
        ├── App.jsx            # Main app component
        ├── index.css          # Premium glassmorphism dark-mode styles
        └── components/
            ├── Sidebar.jsx     # Document list + upload panel
            ├── ChatWindow.jsx  # Question input + answer display
            └── CitationPanel.jsx # Source citations + evidence snippets
```

---

## Quick Start — Docker

### Prerequisites
- Docker Desktop (or Docker Engine + Compose v2)
- An OpenAI API key

### Steps

```bash
# 1. Clone the repository
git clone https://github.com/megharaj2002/DocuMind-RAG-system.git
cd DocuMind-RAG-system

# 2. Create your .env file
cp .env.example .env
# Edit .env and add your OpenAI API key:
#   OPENAI_API_KEY=sk-your-key-here

# 3. Build and start
docker compose up --build -d

# 4. Open in browser
#    Frontend:  http://localhost:8080
#    Swagger:   http://localhost:8000/docs
```

---

## Quick Start — Local Development

```bash
# --- Backend ---
cd backend
python -m venv venv
venv\Scripts\activate          # Linux/macOS: source venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

# --- Frontend (new terminal) ---
cd frontend
npm install
npm run dev                    # Vite dev server on http://localhost:5173
```

---

## API Reference

| Method | Endpoint | Payload | Response |
|--------|----------|---------|----------|
| `GET` | `/` | — | `{ status, service, version }` |
| `POST` | `/api/upload` | `multipart/form-data` with `files` field | `{ uploads: [{ filename, status, chunks_indexed, pages_detected }] }` |
| `GET` | `/api/documents` | — | `[{ filename, chunk_count, page_count }]` |
| `POST` | `/api/query` | `{ "query": "string" }` | `{ answer, citations: [{ source, page, snippet }], confidence }` |
| `DELETE` | `/api/documents/{filename}` | — | `{ success, message }` |

Full interactive documentation is available at **`/docs`** (Swagger UI) when the backend is running.

---

## Environment Variables

Copy `.env.example` to `.env` and configure:

| Variable | Default | Description |
|----------|---------|-------------|
| `OPENAI_API_KEY` | *(required)* | Your OpenAI secret key |
| `EMBEDDING_MODEL` | `text-embedding-3-small` | Model for vector embeddings |
| `LLM_MODEL` | `gpt-4o-mini` | Model for answer generation |
| `CHUNK_SIZE` | `1000` | Characters per chunk |
| `CHUNK_OVERLAP` | `200` | Overlap between adjacent chunks |
| `SIMILARITY_K` | `6` | Number of chunks retrieved per query |
| `SIMILARITY_THRESHOLD` | `0.30` | Max cosine distance to retain a chunk |

---

## Sample Inputs and Outputs

### Upload a Document

**Request:**
```bash
curl -X POST http://localhost:8000/api/upload \
     -F "files=@company_handbook.pdf"
```

**Response:**
```json
{
  "uploads": [
    {
      "filename": "company_handbook.pdf",
      "status": "success",
      "chunks_indexed": 42,
      "pages_detected": 15
    }
  ]
}
```

### Ask a Question

**Request:**
```bash
curl -X POST http://localhost:8000/api/query \
     -H "Content-Type: application/json" \
     -d '{"query": "What is the company leave policy?"}'
```

**Response:**
```json
{
  "answer": "According to the company handbook, employees are entitled to 21 days of paid leave per year, with a maximum carry-forward of 5 days [[company_handbook.pdf, p.8]]. Sick leave is provided separately at 10 days per year [[company_handbook.pdf, p.9]].",
  "citations": [
    {
      "source": "company_handbook.pdf",
      "page": 8,
      "snippet": "All full-time employees are entitled to 21 days of paid annual leave..."
    },
    {
      "source": "company_handbook.pdf",
      "page": 9,
      "snippet": "Sick leave is granted at 10 working days per calendar year..."
    }
  ],
  "confidence": 0.92
}
```

### When Information Is Insufficient

**Response:**
```json
{
  "answer": "I don't have enough information in the uploaded documents to answer that question. Please upload relevant documents and try again.",
  "citations": [],
  "confidence": null
}
```

---

## Assumptions

1. Users have a valid OpenAI API key with access to `gpt-4o-mini` and `text-embedding-3-small`.
2. Documents are in English (multilingual support is possible but not optimized).
3. Uploaded files are trusted (no malware scanning is performed).
4. Single-tenant deployment (all users share the same document collection).
5. ChromaDB is sufficient for the expected corpus size (up to ~100k chunks).

---

## Tradeoffs

| Decision | Tradeoff |
|----------|----------|
| **ChromaDB over Pinecone** | Self-hosted = no recurring SaaS cost, but requires manual scaling for very large corpora. |
| **OpenAI embeddings over open-source** | Higher quality and simpler integration, but introduces API dependency and per-token cost. |
| **Recursive character splitting over token-aware splitting** | Simpler implementation and works well for most documents, but may split mid-sentence in edge cases. |
| **Single embedding model for queries and documents** | Ensures vector space alignment, but a cross-encoder reranker could improve precision. |
| **Synchronous ingestion for small files** | Simple architecture, but large files may cause request timeouts (mitigated by background tasks). |
| **No authentication** | Simpler setup for demos, but must be added for production multi-user deployments. |

---

## Failure Modes and Mitigations

| Failure Mode | Mitigation |
|-------------|------------|
| **OpenAI API rate limit / quota exceeded** | Exponential backoff retry; queue incoming requests; fallback to cheaper model. |
| **Embedding service outage** | Cache embeddings locally; retry with backoff; alert on consecutive failures. |
| **ChromaDB corruption** | Persist DB on a Docker volume with periodic snapshots; rebuild from raw uploaded files if needed. |
| **Large document OOM** | Enforce max upload size (50 MB); stream-parse PDFs page by page. |
| **Hallucinated answers** | Guard-rail prompt ("say I don't know"); threshold-based filtering removes low-relevance chunks. |
| **Cross-chunk information loss** | Chunk overlap (200 chars) ensures boundary context is preserved. |

---

## Future Improvements

| Area | Enhancement |
|------|-------------|
| **Hybrid Retrieval** | Combine BM25 keyword scores with semantic similarity for better recall. |
| **Cross-Encoder Reranker** | Use a reranking model to improve precision of top-k results before LLM. |
| **Streaming Responses** | Server-Sent Events for token-by-token answer streaming (better UX). |
| **Authentication** | OIDC / JWT-based auth for multi-user access control. |
| **Multi-Tenant Collections** | Separate ChromaDB collections per user or team. |
| **Observability** | Prometheus metrics, Grafana dashboards, OpenTelemetry tracing. |
| **Batch Ingestion** | Celery/RQ background workers for processing large document uploads. |
| **Multilingual Support** | Use multilingual embedding models for non-English documents. |

---

## License

MIT © 2026
