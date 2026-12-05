# Project Echo — The Memory That Never Forgets

An AI-powered Organizational Memory System built for **TRIVORA 2026**. Echo ingests documents, meeting transcripts, emails, and cloud files into a centralized, searchable memory—answering questions with verified citations, tracking how decisions and technologies evolve over time, detecting contradictions, mapping a Living Knowledge Graph, and proactively surfacing forgotten historical solutions before you ask.

---

## Complete System Architecture

```mermaid
flowchart TB
  subgraph Client["Frontend (React + Vite + TypeScript + Tailwind)"]
    UI["5-View Workspace: Home · Knowledge · Ask Echo · Discoveries · Insights"]
    GraphUI["Living Knowledge Graph (react-force-graph-2d) & OAuth Connectors"]
    AuthUI["Supabase Auth Login (Demo Admin & Demo Member)"]
  end

  subgraph API["Backend (Python 3.12 + FastAPI + Pydantic)"]
    Auth["JWT Verification (HS256 / Cached JWKS) + Org/Role Guard"]
    Ingest["Ingestion Pipeline: Extract -> Sanitize -> Chunk -> Embed -> Analyze"]
    GraphSvc["Living Knowledge Graph: Entity Resolution, Supersession, Inference"]
    DiscSvc["Forgotten Knowledge Discovery (Trigger A Auto + Trigger B Manual)"]
    RagSvc["Ask Echo RAG: Graph Expansion + Vector Search + Citation Verifier"]
    ConnSvc["Google OAuth 2.0 Connectors (Gmail & Google Drive Sync)"]
  end

  subgraph AI["Google Gemini API (google-genai SDK)"]
    Gen["gemini-3.5-flash-lite (Extraction, RAG, Discovery & Conflict Judging)"]
    Emb["gemini-embedding-001 (768-d L2-Normalized Vectors)"]
  end

  subgraph Data["Supabase (PostgreSQL + pgvector + Storage + Auth)"]
    PG["Relational Tables + HNSW Cosine Indexes + RLS Policies"]
    RPC["SQL RPCs: match_chunks, match_problems, match_entities"]
    Bucket["Private Storage Bucket: echo-documents"]
  end

  Client -->|Bearer JWT + REST| Auth
  Auth --> Ingest & GraphSvc & DiscSvc & RagSvc & ConnSvc
  Ingest --> Gen & Emb & PG & Bucket
  GraphSvc --> Gen & Emb & PG & RPC
  DiscSvc --> Gen & Emb & PG & RPC
  RagSvc --> Gen & Emb & PG & RPC
  ConnSvc -->|OAuth 2.0 + Gmail/Drive API| Ingest
```

### Core Subsystems

1. **Ingestion & Single-Pass Extraction (`backend/app/services/ingestion_service.py`, `text_processor.py`, `extraction_service.py`)**
   - Accepts multi-file uploads (`PDF`, `DOCX`, `TXT`, `MD`), pasted text/transcripts, and synced **Gmail / Google Drive** items.
   - Deduplicates by SHA-256 `content_hash`, sanitizes untrusted text against prompt-injection patterns, and chunks by page/heading structure (~500–800 tokens).
   - Batch-embeds chunks with `gemini-embedding-001` (`768` dimensions, L2-normalized) into `pgvector` HNSW indexes.
   - Runs a single schema-enforced Gemini call (`DocumentExtractionResult`) to populate `decisions`, `problems`, `historical_events`, `facts`, `entities`, and `relationships`.

2. **Forgotten Knowledge Discovery (`backend/app/services/discovery_service.py`)**
   - **Trigger A (Automatic):** At ingestion, each extracted problem is matched against historical problems and chunks across other projects/dates.
   - **Trigger B (Manual):** Users describe current problems on the **Discoveries** page (multi-problem inputs are split into individual cards).
   - Outputs plain-English cards (*What happened before*, *What fixed it* starting with *"Previously documented approach to consider:"*, *Why it may help*, *What may be different*) with source links and `Useful` / `Not relevant` feedback.

3. **Living Knowledge Graph & Relationship Intelligence (`backend/app/services/graph_service.py`, `backend/app/api/graph.py`)**
   - **Non-destructive Entity Resolution:** Normalizes names/versions (e.g., `PostgreSQL 15` ↔ `Postgres 15`), merges aliases, and flags ambiguous people/project names in `entity_merge_candidates` for admin review instead of auto-merging.
   - **Verifiable Evidence & Chronological Supersession:** Rejects extracted relationships whose quote cannot be verified in source chunks (`verify_quote_in_chunks()`). Orders exclusive transitions (e.g. `USES_TECHNOLOGY`) by `document_date`—not upload order—marking older records `superseded` with `valid_to` while preserving full history.
   - **Inference Pass:** Computes cross-project `SIMILAR_TO`, `POTENTIALLY_RELEVANT_TO`, and `RELATED_PROJECT` edges, always labelled `Inferred`.
   - **Connections UI (`frontend/src/components/ConnectionsTab.tsx`):** Interactive `react-force-graph-2d` canvas + `Graph | List` toggle, type/project filters, `As of` time-travel slider, entity history drawer, and **Gmail / Google Drive** data source connectors.

4. **Ask Echo Grounded RAG (`backend/app/services/rag_service.py`)**
   - Rewrites follow-up questions in conversation context, expands 1–2 hops through the Knowledge Graph (`_expand_graph_context`), and retrieves top-12 chunks via `match_chunks` filtered by `org_id` and user role (`admin` vs `member`).
   - Separates **From the documents** from **Echo's interpretation** (omitting interpretation when no unstated inference is needed), validates every `[n]` citation against retrieved chunks, and logs low-evidence queries to `unanswered_questions`.

---

## Repository Structure

```text
ECHO/
├── backend/
│   ├── app/
│   │   ├── api/            # documents, ask, discoveries, insights, graph, connectors
│   │   ├── core/           # config, logging, Supabase client, JWT + role auth
│   │   ├── models/         # Pydantic schemas
│   │   └── services/       # gemini, text_processor, extraction, ingestion, discovery, conflict, graph, rag
│   ├── tests/              # pytest unit & API tests
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   └── src/
│       ├── components/     # Layout, LoginPage, Toast, ConnectionsTab (Graph + Gmail/Drive)
│       ├── pages/          # HomePage, KnowledgePage, AskPage, DiscoveriesPage, InsightsPage
│       ├── lib/            # api.ts, supabase.ts
│       └── types/          # echo.ts
├── supabase/
│   ├── migrations/         # 001_initial_schema.sql .. 006_external_connections.sql
│   └── seed.py             # Creates Demo Org, Demo Admin, and Demo Member
├── evaluation/             # eval_dataset.json, run_eval.py, graph_eval.py
├── sample_data/            # Fictional demonstration documents & PDFs
└── docs/                   # ARCHITECTURE.md, AI_IMPLEMENTATION.md, EVALUATION.md, DEPLOYMENT.md, etc.
```

---

## Prerequisites & Environment Variables

- **Python 3.12+**
- **Node.js 20+**
- **Supabase** project (Postgres + `pgvector` + Auth + Storage)
- **Google Gemini API key**
- *(Optional)* **Google OAuth Client ID & Secret** for Gmail & Google Drive sync

Copy the templates:
- `backend/.env.example` → `backend/.env`
- `frontend/.env.example` → `frontend/.env`

---

## Local Setup & Running

1. **Apply Database Migrations:**
   Run the SQL files in `supabase/migrations/` (`001` through `006`) in order in your Supabase SQL Editor.
2. **Seed Demo Users:**
   ```bash
   cd backend
   .venv/bin/python ../supabase/seed.py
   ```
   - **Demo Admin:** `demo@echo.local` / `EchoDemo2026!`
   - **Demo Member:** `member@echo.local` / `EchoMember2026!`
3. **Start Backend:**
   ```bash
   cd backend
   .venv/bin/uvicorn app.main:app --reload --port 8010
   ```
4. **Start Frontend:**
   ```bash
   cd frontend
   npm run dev -- --port 5174
   ```
5. Open `http://localhost:5174` and click **Sign in with Demo ID (Admin)**.

---

## Testing & Evaluation

```bash
# Backend unit tests
cd backend && .venv/bin/pytest -q

# Frontend type-check & production build
cd frontend && npm run build

# RAG & Discovery evaluation
cd backend && .venv/bin/python ../evaluation/run_eval.py --mode=gemini-local

# Living Knowledge Graph evaluation
cd backend && .venv/bin/python ../evaluation/graph_eval.py
```

---

## Documentation
- [Architecture Details](docs/ARCHITECTURE.md)
- [AI Implementation](docs/AI_IMPLEMENTATION.md)
- [Evaluation Results](docs/EVALUATION.md)
- [Requirements Checklist](docs/REQUIREMENTS_CHECKLIST.md)
- [Demo Walkthrough](docs/DEMO_WALKTHROUGH.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
- [Third-Party Disclosures](THIRD_PARTY.md)
