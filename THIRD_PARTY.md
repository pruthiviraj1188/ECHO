# Third-Party Libraries, APIs, and AI Tools

All third-party tools, libraries, and services used in Project Echo are disclosed below:

## AI Models & APIs
- **Google Gemini API (`google-genai` SDK)**:
  - Text generation & structured extraction: `gemini-3.5-flash-lite` (configurable via `GEMINI_MODEL`)
  - Text embeddings: `gemini-embedding-001` at 768 dimensions (configurable via `GEMINI_EMBED_MODEL`, `EMBEDDING_DIM`)

## Backend (Python 3.12)
- `fastapi` — REST API framework
- `uvicorn` — ASGI server
- `pydantic` & `pydantic-settings` — schema validation and configuration
- `supabase` — official Supabase Python client (Postgres, Storage, Auth)
- `pypdf` — per-page PDF text extraction
- `python-docx` — DOCX section/paragraph extraction
- `PyJWT` & `cryptography` — Supabase JWT verification
- `numpy` — L2 vector normalization
- `pytest` — automated unit tests

## Frontend (TypeScript / React)
- `react`, `react-dom`, `react-router-dom` — SPA UI and routing
- `tailwindcss` & `@tailwindcss/vite` — styling
- `lucide-react` — consistent stroke-weight icons
- `recharts` — analytics charts
- `react-force-graph-2d` — interactive Living Knowledge Graph canvas
- `@supabase/supabase-js` — Supabase Auth client

## Cloud & Data Infrastructure
- **Supabase** — Managed PostgreSQL with `pgvector` (HNSW cosine index), Row Level Security, Storage, and Auth
- **Vercel** — Frontend hosting (recommended)
- **Render** — Backend container hosting (recommended)

## Development Assistance
- Built with assistance from Antigravity AI coding assistant.
