# Requirements Traceability Checklist — Project Echo

| Problem-statement item | How Echo meets it | Where it lives |
|---|---|---|
| 3.1 Ingestion: documents, reports, transcripts, text inputs | Multi-file PDF/DOCX/TXT/MD upload + Paste text/transcript tab | `backend/app/api/documents.py`, `frontend/src/pages/KnowledgePage.tsx` |
| 3.1 Searchable knowledge units | Structure-aware chunks with metadata and 768-d embeddings | `backend/app/services/text_processor.py`, `document_chunks` table |
| 3.2 Natural-language questions, citations, follow-ups | Ask Echo chat with follow-up rewriting, citation chips, history | `backend/app/services/rag_service.py`, `frontend/src/pages/AskPage.tsx` |
| 3.3 Preserve decisions, events, updates; append-only memory | Single-pass extraction + append-only timeline + conflict flagging | `backend/app/services/extraction_service.py`, `supabase/migrations/001_initial_schema.sql` |
| 3.4 Meaningful GenAI, minimal fabrication, source attribution | Grounded-only prompts, `verify_citations()`, Facts vs Interpretation | `backend/app/services/rag_service.py` |
| 3.5 Intuitive UX | 5-item Notion/Linear-style light UI with empty states & toasts | `frontend/src/components/Layout.tsx` |
| 4 Knowledge graph | Interactive Living Knowledge Graph (`Insights → Connections`), entity drawer, time-travel `as_of`, merge candidates | `backend/app/services/graph_service.py`, `backend/app/api/graph.py`, `frontend/src/components/ConnectionsTab.tsx` |
| 4 Memory evolution | Date-ordered Timeline with superseded markers | `backend/app/api/insights.py`, `frontend/src/pages/InsightsPage.tsx` |
| 4 Conflict detection | Side-by-side older vs newer fact cards, both preserved | `backend/app/services/conflict_service.py`, `frontend/src/pages/InsightsPage.tsx` |
| 4 Decision intelligence | Decisions stored with rationale ("why") and queried in Ask Echo | `decisions` table, `backend/app/services/rag_service.py` |
| 4.1 Forgotten Knowledge Discovery | Automatic Trigger A at ingestion + manual Trigger B problem box | `backend/app/services/discovery_service.py`, `frontend/src/pages/DiscoveriesPage.tsx` |
| 4 Personalized retrieval (roles & visibility) | `admin` / `member` roles + `organization` / `admins_only` visibility | `backend/app/core/auth.py`, `supabase/migrations/001_initial_schema.sql` |
| 4 Knowledge analytics & gaps | Knowledge over time, top topics, discovery usefulness, unanswered questions | `backend/app/api/insights.py`, `frontend/src/pages/InsightsPage.tsx` |
| 5.1 AI role, evaluation, responsible handling | Documented & measured with `evaluation/run_eval.py` | `docs/AI_IMPLEMENTATION.md`, `docs/EVALUATION.md` |
| 5.2 Cloud architecture, reliability, scalability, cost | Architecture diagram, free-tier handling, scaling notes | `docs/ARCHITECTURE.md`, `docs/DEPLOYMENT.md` |
| 5.3 Technology justification | Justification table | `docs/ARCHITECTURE.md` |
| 6 Deliverables 1–6 | Repo, migrations/seed, docs, evaluation, walkthrough, README | Root, `docs/`, `supabase/`, `evaluation/` |
| 7 Disclose third-party tools | Complete list of libraries, APIs, and AI tools | `THIRD_PARTY.md` |
| 7 Privacy and security | Org isolation, JWT verification, prompt-injection defense, fictional data | `backend/app/core/auth.py`, `backend/app/services/text_processor.py` |
