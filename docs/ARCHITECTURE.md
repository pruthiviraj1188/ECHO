# Architecture — Project Echo

## System Diagram

```mermaid
flowchart LR
  U[User Browser<br/>React + Vite + Tailwind] -->|Supabase Auth JWT| FE[Vercel Frontend]
  FE -->|REST + Bearer JWT| API[Render FastAPI Backend]
  API -->|Embed & Structured Extract| GEM[Google Gemini API<br/>gemini-3.5-flash-lite & gemini-embedding-001]
  API -->|SQL + pgvector + Storage| SB[(Supabase<br/>Postgres + pgvector + Storage + Auth)]
```

## Components & Data Flow
1. **Frontend (`frontend/`)**: React + Vite + TypeScript SPA with 5 calm views (Home, Knowledge, Ask Echo, Discoveries, Insights) and Supabase Auth login (including Demo ID quick-login).
2. **Backend (`backend/`)**: FastAPI service verifying Supabase JWTs on every request, enforcing `org_id` and `role` (`admin` / `member`) filtering, running background ingestion, RAG retrieval, Forgotten Knowledge Discovery, and Conflict Detection.
3. **Data Layer (`supabase/`)**: PostgreSQL with `pgvector` (`vector(768)` + HNSW cosine index), private `echo-documents` Storage bucket, and Row Level Security enabled on all tenant tables.
4. **Living Knowledge Graph (`backend/app/services/graph_service.py`, `backend/app/api/graph.py`)**: Additive schema (`knowledge_entities`, `knowledge_relationships`, `entity_mentions`, `entity_merge_candidates`, `match_entities`) supporting non-destructive entity resolution, chronological supersession by `document_date`, inferred cross-project links (`SIMILAR_TO`, `POTENTIALLY_RELEVANT_TO`, `RELATED_PROJECT`), and time-travel (`as_of`) graph queries.

## Technology Justification

| Layer | Choice | Justification |
|---|---|---|
| Frontend | React + Vite + TypeScript + Tailwind | Fast build, strict typing, minimal bundle, clean Notion/Linear aesthetic |
| Charts | Recharts | Lightweight declarative React charts matching single-hue design |
| Backend | Python 3.12 + FastAPI + Pydantic | Native async background tasks, strong schema validation, first-class Gemini SDK support |
| Database & Auth | Supabase (Postgres + pgvector + Storage + Auth) | Unified auth, object storage, and vector search in one free-tier platform |
| AI Models | Gemini (`gemini-3.5-flash-lite`, `gemini-embedding-001`) | Fast structured JSON extraction, grounded RAG, and 768-d Matryoshka embeddings |

## Reliability, Scalability & Cost Decisions
- **Free-tier realities**: Render free tier spins down after inactivity; the frontend displays a friendly `"Waking up the server…"` status during `/health` cold starts. Supabase free tier auto-pauses after 7 days of inactivity and can be resumed from the Supabase dashboard.
- **Rate limits & batching**: `gemini_service.py` batches embedding calls (20 chunks/batch) and retries 429/503 responses with exponential backoff.
- **Dimension choice**: `gemini-embedding-001` is truncated to `768` dimensions via `output_dimensionality` and L2-normalized, fitting comfortably inside pgvector's HNSW 2000-dimension limit while keeping storage and memory usage ~4x smaller than 3072-d.
- **Scaling path**: At higher volume, move background ingestion from FastAPI `BackgroundTasks` to a dedicated worker queue (e.g., Celery/Cloud Tasks) and upgrade Supabase/Render tiers for dedicated compute and zero cold starts.
