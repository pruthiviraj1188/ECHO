# Project Echo — The Memory That Never Forgets

An AI-powered **Organizational Memory System** built for **TRIVORA 2026**. Echo ingests documents, meeting transcripts, emails, and cloud files into a centralized, searchable memory—answering questions with verified citations, tracking how decisions and technologies evolve over time, detecting contradictions, mapping a Living Knowledge Graph, and proactively surfacing forgotten historical solutions before you ask.

---

## Complete System Architecture

```mermaid
flowchart TB
  subgraph Client["Frontend (React 19 + Vite + TypeScript + Tailwind CSS v4)"]
    UI["5-View Workspace: Home · Knowledge · Ask Echo · Discoveries · Insights"]
    Sphere["Ask Echo + Living Memory Sphere (SVG Reactive Core)"]
    Timeline["Insights: Liquid Glass Scroll Timeline · Conflicts · Analytics"]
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

---

## Key Features

### Frontend Experience (`frontend/`)
- **Organizational Overview (`HomePage.tsx`):** Balanced, equal-height 4-card metrics grid, full-width 3-column **New Discoveries** showcase, and aligned 50:50 **Recent Decisions** and **Recent Activity** panels.
- **Ask Echo + Living Memory Sphere (`AskPage.tsx`, `LivingMemorySphere.tsx`):** Citation-grounded conversational Q&A featuring a high-contrast, reactive SVG Living Memory Sphere (`idle`, `thinking`, `generating`, `completed`, `error` states), suggested starter questions, conversation history, and interactive `[n]` source citations.
- **Insights Workspace (`InsightsPage.tsx`):**
  - **Scroll-Activated Liquid Glass Timeline (`ScrollTimeline.tsx`):** Bidirectional scroll-tracked milestones with frosted glass elevation, synchronized burgundy dot illumination, and progress rail.
  - **Contradiction Detection:** Side-by-side comparison of older vs. newer conflicting statements with both records preserved.
  - **Living Knowledge Graph (`ConnectionsTab.tsx`):** Interactive `react-force-graph-2d` canvas, `Graph | List` toggle, type/project filters, `As of` time-travel slider, entity history drawer, and **Gmail / Google Drive** connectors.
  - **Analytics:** Recharts visualizations for knowledge added over time, top projects/topics, discovery usefulness, and unanswered information gaps.
- **Knowledge Base & Discoveries (`KnowledgePage.tsx`, `DiscoveriesPage.tsx`):** Multi-file upload (`PDF`, `DOCX`, `TXT`, `MD`), pasted text ingestion, role-scoped access, and proactive/manual problem-to-solution matching.

### Backend Subsystems (`backend/`)
1. **Ingestion & Single-Pass Extraction (`ingestion_service.py`, `text_processor.py`, `extraction_service.py`)**
   - Deduplicates by SHA-256 `content_hash`, sanitizes untrusted text against prompt-injection patterns, and chunks by page/heading structure (~500–800 tokens).
   - Batch-embeds chunks with `gemini-embedding-001` (`768` dimensions, L2-normalized) into `pgvector` HNSW indexes.
   - Runs a single schema-enforced Gemini call (`DocumentExtractionResult`) to populate `decisions`, `problems`, `historical_events`, `facts`, `entities`, and `relationships`.
2. **Forgotten Knowledge Discovery (`discovery_service.py`)**
   - **Trigger A (Automatic):** Matches newly extracted problems against historical problems and chunks across other projects/dates.
   - **Trigger B (Manual):** Splits multi-problem user inputs into individual discovery cards with source links and `Useful` / `Not relevant` feedback.
3. **Living Knowledge Graph (`graph_service.py`, `api/graph.py`)**
   - Non-destructive entity resolution with `entity_merge_candidates` admin review, quote-verified relationship extraction, chronological `document_date` supersession, and cross-project inference passes.
4. **Ask Echo Grounded RAG (`rag_service.py`)**
   - Contextual query rewriting, 1–2 hop graph expansion, top-12 `match_chunks` retrieval filtered by `org_id` and role (`admin` vs `member`), citation verification, and `unanswered_questions` gap logging.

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
│       ├── components/     # Layout, LoginPage, Toast, LivingMemorySphere, ScrollTimeline, ConnectionsTab, ui/, spatial/
│       ├── pages/          # HomePage, KnowledgePage, AskPage, DiscoveriesPage, InsightsPage
│       ├── styles/         # tokens.css (ECHO editorial design tokens)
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

Copy the environment templates:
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
   npm install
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
