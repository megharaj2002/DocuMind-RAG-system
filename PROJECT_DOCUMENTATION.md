# DocuMind Q&A — Project Documentation

## Production-Ready Document Question-Answering System using Retrieval-Augmented Generation (RAG)

**Author:** Megharaj  
**Repository:** [github.com/megharaj2002/DocuMind-RAG-system](https://github.com/megharaj2002/DocuMind-RAG-system)  
**Date:** May 2026  

---

## 1. Executive Summary

DocuMind Q&A is a full-stack, production-grade **Retrieval-Augmented Generation (RAG)** system that enables users to upload internal documents (PDF, DOCX, TXT, Markdown) and ask natural-language questions. The system returns accurate, LLM-generated answers grounded in the uploaded content, along with **source citations**, **evidence snippets**, and **confidence scores**. It gracefully handles cases where information is insufficient.

The project demonstrates end-to-end software engineering: from architecture design and AI pipeline construction, to a polished frontend UI and containerized deployment with Docker.

---

## 2. Problem Statement

Organizations accumulate vast volumes of internal documents — policies, reports, handbooks, technical specifications — across formats like PDF, Word, and Markdown. Employees waste significant time manually searching through these documents for answers.

**Goal:** Build an intelligent Q&A system that:
- Ingests documents in multiple formats
- Understands questions semantically (not just keyword matching)
- Returns accurate answers with verifiable source citations
- Indicates confidence level and handles incomplete information transparently

---

## 3. Architecture Overview

### 3.1 System Design Diagram

```mermaid
graph TD
    subgraph "Frontend — React + Vite"
        UI["Web UI<br/>(Upload, Chat, Citations)"]
    end

    subgraph "Backend — Python FastAPI"
        API["REST API Server"]
        PARSE["Document Parser<br/>(PyPDF, python-docx)"]
        CLEAN["Text Cleaner<br/>(regex normalization)"]
        CHUNK["Recursive Chunker<br/>(semantic boundaries)"]
        EMBED["Embedding Service<br/>(OpenAI API)"]
        RAG["RAG Engine<br/>(context assembly + LLM)"]
    end

    subgraph "AI Services — OpenAI"
        EMB_MODEL["text-embedding-3-small<br/>(1536 dimensions)"]
        LLM_MODEL["gpt-4o-mini<br/>(structured output)"]
    end

    subgraph "Storage"
        CHROMA[("ChromaDB<br/>Vector Store<br/>(HNSW index, cosine similarity)")]
        FILES[("File Storage<br/>Docker Volume")]
    end

    UI -->|"POST /api/upload<br/>(multipart/form-data)"| API
    UI -->|"POST /api/query<br/>(JSON)"| API
    UI -->|"GET /api/documents"| API
    UI -->|"DELETE /api/documents/{name}"| API

    API --> PARSE --> CLEAN --> CHUNK
    CHUNK --> EMBED
    EMBED -->|"generate embeddings"| EMB_MODEL
    EMBED -->|"store vectors + metadata"| CHROMA
    API -->|"save uploaded file"| FILES

    API --> RAG
    RAG -->|"embed query"| EMB_MODEL
    RAG -->|"similarity search (top-k)"| CHROMA
    RAG -->|"generate cited answer"| LLM_MODEL
    RAG -->|"structured RAGResponse"| API --> UI
```

### 3.2 Data Flow (End-to-End)

```mermaid
sequenceDiagram
    participant U as User
    participant FE as Frontend
    participant BE as Backend API
    participant P as Document Parser
    participant E as Embedding Service
    participant V as ChromaDB
    participant L as OpenAI LLM

    Note over U,L: === Document Ingestion Flow ===
    U->>FE: Upload document (PDF/DOCX/TXT/MD)
    FE->>BE: POST /api/upload (multipart)
    BE->>P: Parse document → extract text
    P-->>BE: Raw text (page-aware)
    BE->>BE: Clean text → Recursive chunking
    BE->>E: Generate embeddings for chunks
    E-->>BE: 1536-dim vectors
    BE->>V: Upsert (vectors + metadata + text)
    V-->>BE: Indexed
    BE-->>FE: Upload summary (chunks, pages)
    FE-->>U: Display success

    Note over U,L: === Query & Answer Flow ===
    U->>FE: Ask natural language question
    FE->>BE: POST /api/query (JSON)
    BE->>E: Embed query text
    E-->>BE: Query vector (1536-dim)
    BE->>V: Cosine similarity search (top-6)
    V-->>BE: Ranked chunks with scores
    BE->>BE: Filter by threshold (≥ 0.30)
    BE->>BE: Assemble context blocks
    BE->>L: System prompt + context + question
    L-->>BE: Structured JSON (answer + citations + confidence)
    BE->>BE: Validate citations against retrieved chunks
    BE-->>FE: RAGResponse
    FE-->>U: Display answer, citations, confidence
```

---

## 4. Design Decisions & Rationale

### 4.1 Data Ingestion Pipeline

| Stage | Implementation | Why |
|-------|---------------|-----|
| **File detection** | Route by file extension (`.pdf`, `.docx`, `.txt`, `.md`) | Simple, reliable, and covers all required formats. |
| **PDF parsing** | `PyPDF` with page-by-page extraction | Preserves page numbers for accurate citation metadata. |
| **DOCX parsing** | `python-docx` — paragraphs + tables | Extracts both prose and tabular data, which are common in enterprise docs. |
| **TXT/MD parsing** | Direct file read with UTF-8 encoding | Lightweight, no external dependencies needed. |

### 4.2 Data Cleaning & Preprocessing

```python
# From document_parser.py — clean_text()
def clean_text(text: str) -> str:
    text = re.sub(r'\s+', ' ', text)                              # collapse whitespace
    text = re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\xff]', '', text)  # strip control chars
    return text.strip()
```

**Why:** Raw document text often contains invisible characters, excessive whitespace, and formatting artifacts that degrade embedding quality and waste tokens.

### 4.3 Chunking Strategy

| Parameter | Value | Rationale |
|-----------|-------|-----------|
| **Chunk size** | 1000 characters | Fits within the 8k token context window while retaining enough context for meaningful retrieval. Roughly 250 tokens per chunk. |
| **Chunk overlap** | 200 characters | Preserves continuity at chunk boundaries — ensures questions spanning two chunks still find relevant context. |
| **Method** | Recursive splitting on semantic boundaries | Tries paragraph breaks (`\n\n`) first, then line breaks (`\n`), then sentences (`. `), then words (` `), then characters. This preserves natural text structure. |

**Why recursive splitting over fixed-size windows?**  
Fixed-size windows cut text at arbitrary positions, often mid-sentence. Recursive splitting respects document structure, producing chunks that are semantically coherent — which directly improves embedding quality and retrieval accuracy.

### 4.4 Embedding Model

| Parameter | Value |
|-----------|-------|
| **Model** | `text-embedding-3-small` (OpenAI) |
| **Dimensions** | 1536 |
| **Token limit** | 8191 tokens per input |
| **Cost** | $0.02 per 1M tokens |

**Why this model?**
- Best quality-to-cost ratio in the OpenAI embedding family
- Same latent space as OpenAI's LLMs, improving retrieval-generation alignment
- 1536 dimensions provide rich semantic representation without excessive storage overhead

**Fallback mechanism:** When the OpenAI API is unavailable (quota exceeded, network error), the system falls back to a deterministic hash-based pseudo-embedding using MD5. This allows basic keyword-overlap retrieval to continue functioning.

### 4.5 Vector Database Choice — ChromaDB

**Why ChromaDB over SQL?**

| Feature | SQL (e.g., PostgreSQL) | ChromaDB |
|---------|----------------------|----------|
| **Search type** | Keyword matching (`LIKE`, full-text) | Semantic similarity (cosine, L2, IP) |
| **Query** | "Find rows containing 'leave policy'" | "Find chunks semantically similar to 'What are the vacation rules?'" |
| **Understands meaning** | ❌ No — misses synonyms, paraphrases | ✅ Yes — captures semantic relationships |
| **Index type** | B-tree, GIN | HNSW (Hierarchical Navigable Small World) |

**Why ChromaDB specifically?**
- Open-source, no SaaS dependency or recurring cost
- Persistent storage on Docker volumes (survives container restarts)
- Built-in HNSW indexing for fast approximate nearest-neighbor search
- Simple Python API, integrates cleanly with FastAPI

**Indexing strategy:**
- Collection name: `document_qa_rag`
- Similarity metric: Cosine (`hnsw:space = cosine`)
- Each chunk stored with: vector embedding, raw text, metadata (`source`, `page`, `chunk_id`)

### 4.6 Query Processing

| Step | Detail |
|------|--------|
| **Query embedding** | Same model (`text-embedding-3-small`) — ensures query and documents live in the same vector space |
| **Similarity search** | Top-k retrieval (k=6) using cosine distance via ChromaDB |
| **Threshold filtering** | Chunks with cosine similarity < 0.30 are discarded to avoid injecting irrelevant context |
| **Context assembly** | Filtered chunks are formatted with metadata headers (`FILE`, `PAGE`, `RELEVANCE`) and concatenated |

### 4.7 Retrieval Strategy

The system uses a **similarity search with threshold filtering** approach:

1. **Embed** the user query using the same embedding model
2. **Retrieve** the top-6 most similar chunks from ChromaDB (cosine similarity)
3. **Filter** — discard any chunk with similarity score below 0.30
4. **Assemble** — format remaining chunks as numbered context blocks with source metadata
5. **Generate** — send context + question to the LLM with a carefully engineered system prompt

**Why not hybrid retrieval (BM25 + semantic)?**  
For the current scope, pure semantic retrieval with threshold filtering provides excellent results. Hybrid retrieval is identified as a future improvement for larger, more diverse corpora where keyword precision matters alongside semantic understanding.

### 4.8 Handling Partial/Incomplete Information

The system prompt explicitly instructs the LLM:

> *"If the context does not contain enough information to answer the question, set `has_sufficient_information` to false and state clearly that you do not have sufficient information."*
>
> *"If the context contains partial information, answer the parts you can, state what is missing, and set `has_sufficient_information` to true."*

The response schema includes a boolean `has_sufficient_information` field that the frontend uses to display appropriate UI indicators.

### 4.9 Citation Generation

Citations are generated through a three-step process:

1. **LLM extraction** — The prompt instructs the LLM to create `Citation` objects with `document_name`, `page_number`, and `exact_snippet` for every claim made
2. **Validation** — The backend validates each citation against the actually retrieved chunks, checking that the cited document exists and the snippet text has a fuzzy match in the chunk content
3. **Filtering** — Invalid citations (hallucinated sources, non-matching snippets) are removed before sending the response

This validation step prevents citation hallucination — a common failure mode in RAG systems.

### 4.10 Context Assembly & Prompt Engineering

```python
# Each context block is formatted as:
f"--- DOCUMENT INDEX: {idx} | FILE: {source} | PAGE: {page} | RELEVANCE: {score:.2f} ---\n"
f"{text}\n"
f"---------------------------------------------------------------------------------"
```

The system prompt uses structured instructions with numbered rules to ensure:
- Grounded answers (no fabrication)
- Verbatim citation snippets
- Transparent confidence scoring (0-100) based on completeness (50 pts) + relevance (50 pts)
- Structured JSON output via OpenAI's `response_format` parameter

---

## 5. Tech Stack

| Layer | Technology | Version |
|-------|------------|---------|
| **Frontend** | React + Vite | React 19, Vite 6 |
| **Backend** | Python + FastAPI | Python 3.12, FastAPI latest |
| **LLM** | OpenAI API | `gpt-4o-mini` |
| **Embeddings** | OpenAI API | `text-embedding-3-small` (1536-d) |
| **Vector Store** | ChromaDB | Persistent mode with HNSW |
| **Document Parsing** | PyPDF, python-docx | — |
| **Containerization** | Docker + Docker Compose | Compose v2 |
| **Reverse Proxy** | Nginx | stable-alpine (frontend container) |

---

## 6. Project Structure

```
DocuMind Q&A/
│
├── .env.example                 # Template for environment variables (no secrets)
├── .gitignore                   # Excludes .env, node_modules, venv, data/, __pycache__
├── README.md                    # Project overview and setup instructions
├── docker-compose.yml           # Orchestrates backend + frontend containers
│
├── backend/
│   ├── Dockerfile               # Multi-stage build: python:3.12-slim (builder → runtime)
│   ├── requirements.txt         # Python dependencies (9 packages)
│   └── app/
│       ├── __init__.py          # Package marker
│       ├── config.py            # Environment variables, paths, hyperparameters
│       ├── main.py              # FastAPI app — 5 endpoints, CORS, error handling
│       ├── document_parser.py   # PDF/DOCX/TXT/MD parsers + recursive chunker
│       ├── vector_store.py      # ChromaDB manager — embed, ingest, query, delete
│       └── rag_engine.py        # RAG pipeline — context assembly, LLM call, citation validation
│
└── frontend/
    ├── Dockerfile               # Node 20 build → Nginx serve
    ├── nginx.conf               # Reverse proxy config (routes /api/* → backend:8000)
    ├── package.json             # React 19, Vite 6, Lucide icons
    ├── vite.config.js           # Dev server proxy to backend
    ├── index.html               # SPA entry point
    └── src/
        ├── main.jsx             # React DOM entry
        ├── App.jsx              # Root component — state management, API calls
        ├── index.css            # Premium glassmorphism dark-mode design system
        └── components/
            ├── Sidebar.jsx      # Document list + drag-and-drop upload panel
            ├── ChatWindow.jsx   # Chat interface — question input + answer stream
            └── CitationPanel.jsx # Evidence inspector — source, page, snippet display
```

---

## 7. API Reference

### 7.1 Endpoints

| Method | Endpoint | Description | Request | Response |
|--------|----------|-------------|---------|----------|
| `GET` | `/` | Health check | — | `{ status, service, version }` |
| `POST` | `/api/upload` | Upload and index documents | `multipart/form-data` with `files` field | `{ uploads: [{ filename, status, chunks_indexed, pages_detected }] }` |
| `GET` | `/api/documents` | List all indexed documents | — | `[{ filename, chunk_count, page_count }]` |
| `POST` | `/api/query` | Ask a question | `{ "query": "string" }` | `RAGResponse` (see below) |
| `DELETE` | `/api/documents/{filename}` | Remove a document from the index | — | `{ success, message }` |

### 7.2 RAGResponse Schema

```json
{
  "answer": "string — The natural language answer grounded in context",
  "confidence_score": 85,
  "citations": [
    {
      "document_name": "handbook.pdf",
      "page_number": 3,
      "exact_snippet": "Verbatim quote from the source document..."
    }
  ],
  "has_sufficient_information": true
}
```

### 7.3 Key Design Choices in the API

- **Structured output** — Uses OpenAI's `response_format=RAGResponse` (Pydantic model) to guarantee the LLM returns valid, typed JSON
- **Citation validation** — Post-LLM validation ensures cited snippets actually appear in retrieved chunks
- **Graceful fallback** — If the OpenAI API fails (quota, network), the system returns a rule-based fallback using the best matching chunk directly
- **Error handling** — All endpoints return proper HTTP status codes (400 for empty queries, 404 for missing documents, 500 for internal errors)

---

## 8. Frontend Design

### 8.1 Three-Panel Layout

| Panel | Component | Purpose |
|-------|-----------|---------|
| **Left** | `Sidebar.jsx` | Document management — lists indexed files with chunk/page counts, drag-and-drop upload zone, delete buttons |
| **Center** | `ChatWindow.jsx` | Chat interface — question input, answer display with inline citation chips, confidence score badge, loading states |
| **Right** | `CitationPanel.jsx` | Evidence inspector — shows selected citation's source document, page number, and exact snippet with highlighting |

### 8.2 Visual Design

- **Dark mode** with gradient background (`#0a0e17` → `#0f1626`)
- **Glassmorphism** panels with backdrop blur and subtle borders
- **Micro-animations** for hover effects, loading spinners, and panel transitions
- **Responsive** three-column layout that adapts to screen size
- **Lucide React icons** for consistent, professional iconography

---

## 9. Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `OPENAI_API_KEY` | *(required)* | OpenAI secret key for embeddings and LLM |
| `EMBEDDING_MODEL` | `text-embedding-3-small` | Model for generating vector embeddings |
| `LLM_MODEL` | `gpt-4o-mini` | Model for answer generation |
| `CHUNK_SIZE` | `1000` | Characters per text chunk |
| `CHUNK_OVERLAP` | `200` | Overlap characters between adjacent chunks |
| `SIMILARITY_K` | `6` | Number of chunks retrieved per query |
| `SIMILARITY_THRESHOLD` | `0.30` | Minimum cosine similarity to retain a chunk |

---

## 10. Docker Deployment

### 10.1 Architecture

```
┌──────────────────────────────────────────────────┐
│  docker-compose.yml                              │
│                                                  │
│  ┌────────────────┐    ┌──────────────────────┐  │
│  │  documind-      │    │  documind-backend    │  │
│  │  frontend       │    │                      │  │
│  │  (Nginx:80)    ├────►│  (Uvicorn:8000)      │  │
│  │  Port 8080     │    │  Port 8000            │  │
│  └────────────────┘    │                      │  │
│                         │  ┌────────────────┐  │  │
│                         │  │ backend-data   │  │  │
│                         │  │ (Docker volume)│  │  │
│                         │  │ /app/data/     │  │  │
│                         │  │  ├─ uploads/   │  │  │
│                         │  │  └─ chroma/    │  │  │
│                         │  └────────────────┘  │  │
│                         └──────────────────────┘  │
└──────────────────────────────────────────────────┘
```

### 10.2 Commands

```bash
# Build and start
docker compose up --build -d

# View logs
docker logs -f documind-backend
docker logs -f documind-frontend

# Stop
docker compose down

# Stop and remove data
docker compose down -v
```

---

## 11. Sample Inputs & Outputs

### 11.1 Uploading a Document

**Input:** Upload `company_handbook.pdf` (15 pages)

**Output:**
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

### 11.2 Successful Query with Citations

**Input:** `"What is the company leave policy?"`

**Output:**
```json
{
  "answer": "According to the company handbook, employees are entitled to 21 days of paid leave per year, with a maximum carry-forward of 5 days. Sick leave is provided separately at 10 days per year.",
  "confidence_score": 92,
  "citations": [
    {
      "document_name": "company_handbook.pdf",
      "page_number": 8,
      "exact_snippet": "All full-time employees are entitled to 21 days of paid annual leave with a maximum carry-forward of 5 unused days."
    },
    {
      "document_name": "company_handbook.pdf",
      "page_number": 9,
      "exact_snippet": "Sick leave is granted at 10 working days per calendar year."
    }
  ],
  "has_sufficient_information": true
}
```

### 11.3 Insufficient Information

**Input:** `"What is the CEO's favorite color?"`

**Output:**
```json
{
  "answer": "I don't have enough information in the uploaded documents to answer that question. The indexed documents do not contain any reference to the CEO's personal preferences.",
  "confidence_score": 0,
  "citations": [],
  "has_sufficient_information": false
}
```

### 11.4 Partial Information

**Input:** `"Compare the leave policies of the US and UK offices."`

**Output:**
```json
{
  "answer": "The company handbook describes the US office leave policy (21 days paid leave, 10 days sick leave). However, I could not find specific information about the UK office leave policy in the uploaded documents.",
  "confidence_score": 45,
  "citations": [
    {
      "document_name": "company_handbook.pdf",
      "page_number": 8,
      "exact_snippet": "All full-time employees are entitled to 21 days of paid annual leave."
    }
  ],
  "has_sufficient_information": true
}
```

---

## 12. Assumptions

1. Users have a valid OpenAI API key with access to `gpt-4o-mini` and `text-embedding-3-small`.
2. Documents are primarily in **English** (multilingual support is possible but not optimized).
3. Uploaded files are **trusted** — no malware scanning or sandboxed parsing is performed.
4. **Single-tenant** deployment — all users share the same document collection and vector store.
5. ChromaDB is sufficient for the expected corpus size (up to approximately 100,000 chunks).
6. Documents contain **extractable text** — scanned image PDFs without OCR are not supported.

---

## 13. Tradeoffs

| Decision | Benefit | Cost |
|----------|---------|------|
| **ChromaDB over Pinecone** | Self-hosted, no SaaS cost, full data control | Requires manual scaling for very large corpora (>1M vectors) |
| **OpenAI embeddings over open-source (e.g., Sentence-BERT)** | Higher quality, simpler integration, consistent with LLM | API dependency, per-token cost, requires internet |
| **Recursive character splitting over token-aware splitting** | Simpler, respects semantic boundaries | May occasionally produce chunks slightly above/below target size |
| **Same embedding model for queries and documents** | Guarantees vector space alignment | A cross-encoder reranker could further improve precision |
| **Synchronous ingestion** | Simple architecture, immediate feedback | Large files may cause slower response times (mitigated by async I/O) |
| **No authentication** | Zero-friction setup for demos and development | Must be added for production multi-user deployments |
| **Cosine similarity over L2 distance** | Scale-invariant, works well with normalized OpenAI embeddings | Slightly less sensitive to magnitude differences |

---

## 14. Failure Modes & Mitigations

| Failure Mode | Impact | Mitigation |
|-------------|--------|------------|
| **OpenAI API rate limit / quota exceeded** | Embeddings and LLM calls fail | Exponential backoff retry; local hash-based fallback embeddings; rule-based fallback answers using best matching chunk |
| **Embedding service outage** | New documents cannot be indexed; queries fail | Fallback to deterministic pseudo-embeddings (hash-bucket method) that allow basic keyword-overlap retrieval |
| **ChromaDB corruption** | All indexed data lost | Persist DB on Docker volume; periodic volume snapshots; rebuild from uploaded raw files stored in `/app/data/uploads/` |
| **Large document OOM** | Backend process crashes | Enforce max upload size; stream-parse PDFs page by page; chunk text incrementally |
| **Hallucinated citations** | LLM cites non-existent sources or fabricated snippets | Post-generation validation checks each citation against actually retrieved chunks; unmatched citations are stripped |
| **Cross-chunk information loss** | Answer misses information that spans a chunk boundary | 200-character overlap between adjacent chunks preserves boundary context |
| **Irrelevant context injection** | Low-quality chunks dilute the LLM prompt | Similarity threshold (0.30) filters out chunks below the relevance floor before context assembly |

---

## 15. Future Improvements

| Priority | Enhancement | Expected Impact |
|----------|-------------|----------------|
| 🔴 High | **Hybrid retrieval** — Combine BM25 keyword scores with semantic similarity | Better recall for queries with specific terms, acronyms, or proper nouns |
| 🔴 High | **Streaming responses** — Server-Sent Events for token-by-token answer display | Dramatically improved perceived latency and UX |
| 🟡 Medium | **Cross-encoder reranker** — Use a dedicated reranking model (e.g., `ms-marco-MiniLM`) | Higher precision in top-k selection before LLM generation |
| 🟡 Medium | **Authentication** — OIDC/JWT for multi-user access control | Production readiness for enterprise deployments |
| 🟡 Medium | **Multi-tenant collections** — Separate ChromaDB collections per user/team | Data isolation and access control |
| 🟢 Low | **Batch ingestion worker** — Celery/RQ background jobs for large uploads | Non-blocking uploads, better scalability |
| 🟢 Low | **Observability** — Prometheus metrics, Grafana dashboards, OpenTelemetry tracing | Production monitoring and debugging |
| 🟢 Low | **Multilingual support** — Multilingual embedding model | Support for non-English document corpora |
| 🟢 Low | **OCR integration** — Tesseract for scanned image PDFs | Broader document format coverage |

---

## 16. Setup & Installation

### Prerequisites
- Python 3.12+
- Node.js 20+
- Docker Desktop (for containerized deployment)
- OpenAI API key

### Local Development

```bash
# Clone
git clone https://github.com/megharaj2002/DocuMind-RAG-system.git
cd DocuMind-RAG-system

# Configure
cp .env.example .env
# Edit .env → set OPENAI_API_KEY=sk-your-key

# Backend
cd backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000

# Frontend (new terminal)
cd frontend
npm install
npm run dev
```

### Docker Deployment

```bash
cp .env.example .env
# Edit .env → set OPENAI_API_KEY
docker compose up --build -d
# Frontend: http://localhost:8080
# Backend Swagger: http://localhost:8000/docs
```

---

## 17. Conclusion

DocuMind Q&A demonstrates a complete, production-ready RAG system built with modern tools and best practices:

- **Semantic understanding** — Not just keyword matching, but true semantic retrieval using dense vector embeddings
- **Verifiable answers** — Every claim is backed by validated citations with exact source snippets
- **Transparency** — Confidence scores and `has_sufficient_information` flags let users judge answer reliability
- **Resilience** — Graceful fallbacks for API failures, citation validation to prevent hallucination, and threshold filtering to exclude irrelevant context
- **Clean architecture** — Separated concerns (parsing, embedding, storage, retrieval, generation), type-safe schemas, and containerized deployment

The system is designed to be extended — hybrid retrieval, streaming responses, authentication, and multi-tenancy are all natural next steps that build on the existing foundation without requiring architectural changes.
