# Project Echo — The Memory That Never Forgets

An AI-powered **Organizational Memory System** built for **TRIVORA 2026**. Project Echo ingests documents, meeting transcripts, emails, and cloud files into a centralized, citation-grounded organizational memory—answering natural-language questions with verified sources, tracking how decisions and technologies evolve over time, detecting contradictions, mapping a Living Knowledge Graph, and proactively surfacing forgotten historical solutions before you ask.

### Live Deployment
- **Web App (Vercel):** https://frontend-eight-kappa-95.vercel.app
- **Backend API (Render):** https://echo-2-b2pg.onrender.com ([Health Check](https://echo-2-b2pg.onrender.com/health))

---

## System Architecture

### High-Level Platform Architecture

```mermaid
flowchart TB
  subgraph Client["Frontend (React 19 · Vite · TypeScript · Tailwind CSS v4)"]
    AuthUI["Supabase Auth Login (Demo Admin & Demo Member)"]
    HomeUI["Home Dashboard (Metrics · Top Discoveries · Recent Decisions & Activity)"]
    KnowUI["Knowledge Base (Upload · Paste · Preview Drawer · Open Original File)"]
    AskUI["Ask Echo (Grounded RAG Chat · Citations · Living Memory Sphere)"]
    DiscUI["Discoveries (Auto Trigger A & Manual Trigger B Problem Matching)"]
    InsUI["Insights (Liquid Glass Scroll Timeline · Conflicts · Knowledge Graph · Analytics)"]
  end

  subgraph Gateway["Backend API (Python 3.12 · FastAPI · Pydantic)"]
    Auth["Auth & Guard (JWT HS256 / JWKS + Org Isolation + Admin/Member Visibility)"]
    DocAPI["Documents API (/api/documents, /upload, /paste, /{id}/file)"]
    AskAPI["Ask API (/api/ask, /conversations)"]
    DiscAPI["Discoveries API (/api/discoveries, /analyze, /feedback)"]
    InsAPI["Insights & Graph API (/api/insights/*, /api/graph/*)"]
    ConnAPI["Connectors API (/api/connectors/google/*)"]
  end

  subgraph Services["Core AI & Memory Services"]
    Ingest["Ingestion Pipeline (Extract -> Sanitize -> Chunk -> Embed -> Analyze)"]
    Rag["Ask Echo RAG (Query Rewrite -> Graph Expansion -> Vector Search -> Citation Verifier)"]
    GraphSvc["Living Knowledge Graph (Entity Resolution -> Quote Verification -> Supersession -> Inference)"]
    DiscSvc["Forgotten Knowledge Discovery (Problem Extraction -> Historical Match -> Cards)"]
    ConfSvc["Conflict Detector (Cross-Document Contradiction Judge)"]
  end

  subgraph AI["Google Gemini API (google-genai SDK)"]
    Gen["gemini-3.5-flash-lite (Extraction · RAG · Discovery · Conflict Judging)"]
    Emb["gemini-embedding-001 (768-dim L2-Normalized Embeddings)"]
  end

  subgraph Data["Supabase Platform"]
    PG["PostgreSQL + pgvector (HNSW Cosine Indexes + RLS)"]
    RPC["SQL RPCs (match_chunks · match_problems · match_entities)"]
    Storage["Private Storage Bucket (echo-documents)"]
  end

  Client -->|Bearer JWT + REST| Auth
  Auth --> DocAPI & AskAPI & DiscAPI & InsAPI & ConnAPI
  DocAPI --> Ingest
  AskAPI --> Rag
  DiscAPI --> DiscSvc
  InsAPI --> GraphSvc & ConfSvc
  ConnAPI -->|OAuth 2.0 Gmail & Drive| Ingest

  Ingest --> Gen & Emb & PG & Storage
  Rag --> Gen & Emb & PG & RPC
  GraphSvc --> Gen & Emb & PG & RPC
  DiscSvc --> Gen & Emb & PG & RPC
  ConfSvc --> Gen & PG
```

---

### End-to-End Data & Intelligence Flows

```mermaid
sequenceDiagram
  autonumber
  actor User
  participant FE as Frontend (React)
  participant API as FastAPI Backend
  participant Gemini as Google Gemini API
  participant DB as Supabase (Postgres + pgvector + Storage)

  Note over User,DB: 1. Ingestion & Proactive Discovery Flow
  User->>FE: Upload PDF/DOCX/TXT/MD or paste transcript
  FE->>API: POST /api/documents/upload (Bearer JWT)
  API->>DB: Store original bytes in private echo-documents bucket
  API->>Gemini: Embed chunks (gemini-embedding-001) & single-pass extraction
  API->>DB: Save chunks, decisions, problems, events, entities & relationships
  API->>DB: Run Trigger A discovery & cross-document conflict check

  Note over User,DB: 2. Grounded Ask Echo RAG Flow
  User->>FE: Ask natural-language question
  FE->>API: POST /api/ask
  API->>Gemini: Rewrite follow-up query in conversation context
  API->>DB: Expand 1-2 hops in Knowledge Graph + match_chunks vector search
  API->>Gemini: Generate answer separating Facts vs Interpretation
  API->>API: Verify every [n] citation against retrieved chunks
  API-->>FE: Return grounded answer + clickable citations (or log gap)
```

---

## Core Subsystems

### 1. Frontend Workspace (`frontend/src/`)
- **Design System (`styles/tokens.css`, `index.css`, `components/ui/`):** Warm editorial palette (`#F7F3EC` off-white background, `#FCF9F4` surface, `#E8D2B5` warm cream, `#590907` deep burgundy, `#A5A79B` muted sage, `#292522` charcoal).
- **Home (`pages/HomePage.tsx`):** Equal-height 4-card metrics grid, full-width 3-column **New Discoveries** cards, and aligned 50:50 **Recent Decisions** and **Recent Activity** panels.
- **Knowledge Base (`pages/KnowledgePage.tsx`):** Multi-file upload (`PDF`, `DOCX`, `TXT`, `MD`), pasted transcript ingestion, visibility controls (`organization` vs. `admins_only`), preview `SideDrawer` with chunk pagination, and **Open file** action streaming the original document from `/api/documents/{id}/file`.
- **Ask Echo (`pages/AskPage.tsx`, `components/LivingMemorySphere.tsx`):** Citation-grounded chat interface paired with a reactive SVG **Living Memory Sphere** (`idle`, `thinking`, `generating`, `completed`, `error` states), starter questions, conversation history, and interactive `[n]` citation inspection.
- **Discoveries (`pages/DiscoveriesPage.tsx`):** Automatic (Trigger A) and manual (Trigger B) problem-to-solution discovery cards with relevance badges and `Useful` / `Not relevant` feedback loop.
- **Insights (`pages/InsightsPage.tsx`, `components/ScrollTimeline.tsx`, `components/ConnectionsTab.tsx`):**
  - **Timeline:** Scroll-activated **liquid glass** milestone focus with bidirectional reverse-scroll transitions, synchronized burgundy dot illumination, and superseded markers.
  - **Conflicts:** Side-by-side comparison of older vs. newer statements with both historical records preserved.
  - **Connections:** Interactive `react-force-graph-2d` Living Knowledge Graph, `Graph | List` toggle, type/project filters, `As of` time-travel slider, entity history drawer, merge-candidate review, and **Gmail / Google Drive** OAuth connectors.
  - **Analytics:** Knowledge added over time, top projects/topics, discovery usefulness rate, and unanswered information gaps.

### 2. Backend Services (`backend/app/`)
- **Auth & Role Isolation (`core/auth.py`):** Verifies Supabase JWTs (`HS256` / cached `JWKS`), scopes every query by `org_id`, and enforces `admin` vs. `member` visibility (`organization` vs. `admins_only`).
- **Ingestion & Single-Pass Extraction (`services/ingestion_service.py`, `text_processor.py`, `extraction_service.py`):** SHA-256 `content_hash` deduplication, prompt-injection sanitization, structure-aware chunking (~500–800 tokens), 768-dim `pgvector` embeddings, and schema-enforced `DocumentExtractionResult` extraction.
- **Original File Serving (`api/documents.py`):** `GET /api/documents/{document_id}/file` retrieves original files from Supabase Storage (`echo-documents`) with sanitized `Content-Disposition: inline` headers and chunk-text fallback.
- **Forgotten Knowledge Discovery (`services/discovery_service.py`):** Cross-project vector + problem matching (Trigger A on upload, Trigger B on manual query).
- **Living Knowledge Graph (`services/graph_service.py`, `api/graph.py`):** Non-destructive entity resolution, quote-verified edges (`verify_quote_in_chunks()`), chronological `document_date` supersession, and cross-project `Inferred` relationship discovery.
- **Grounded RAG (`services/rag_service.py`):** Contextual query rewriting, 1–2 hop graph expansion, role-filtered `match_chunks` retrieval, Facts vs. Interpretation separation, strict citation verification, and `unanswered_questions` gap logging.

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 19, TypeScript, Vite 6, Tailwind CSS v4, React Router 7, Lucide Icons, Recharts, `react-force-graph-2d`, Three.js |
| **Backend** | Python 3.12, FastAPI, Pydantic v2, Uvicorn, PyJWT, `pypdf`, `python-docx`, `httpx` |
| **AI / Embeddings** | Google Gemini API (`google-genai` SDK): `gemini-3.5-flash-lite` + `gemini-embedding-001` (768-d) |
| **Database & Storage** | Supabase (PostgreSQL + `pgvector` HNSW indexes + Auth + Private Storage bucket) |
| **Testing & Eval** | `pytest`, `tsc -b && vite build`, `evaluation/run_eval.py`, `evaluation/graph_eval.py` |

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
│   ├── vercel.json         # SPA route rewrites for Vercel
│   └── src/
│       ├── components/     # Layout, LoginPage, Toast, LivingMemorySphere, ScrollTimeline, ConnectionsTab, ui/, spatial/
│       ├── pages/          # HomePage, KnowledgePage, AskPage, DiscoveriesPage, InsightsPage
│       ├── styles/         # tokens.css (ECHO design tokens)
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
