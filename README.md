# Project Echo — The Memory That Never Forgets

An AI organizational memory that ingests documents and transcripts, answers questions with grounded citations, tracks how knowledge evolves, flags contradictions, and proactively surfaces forgotten historical solutions before you ask.

## Prerequisites
- Python 3.12+
- Node.js 20+
- A Supabase project (Postgres + `pgvector` + Auth + Storage)
- A Google Gemini API key

## Environment Variables
Copy the templates and fill in your credentials:
- `backend/.env.example` → `backend/.env`
- `frontend/.env.example` → `frontend/.env`

Key variables:
- Backend: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-3.5-flash-lite`, `GEMINI_EMBED_MODEL=gemini-embedding-001`, `EMBEDDING_DIM=768`
- Frontend: `VITE_API_BASE_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_DEMO_EMAIL`, `VITE_DEMO_PASSWORD`

## Database Setup & Seed
1. Run `supabase/migrations/001_initial_schema.sql`, `002_storage_bucket.sql`, and `003_match_problems.sql` in the Supabase SQL Editor.
2. Seed the demo organization and demo users (`demo@echo.local` / `EchoDemo2026!` and `member@echo.local` / `EchoMember2026!`):
   ```bash
   cd backend
   .venv/bin/python ../supabase/seed.py
   ```

## Running Locally
1. **Backend**:
   ```bash
   cd backend
   .venv/bin/uvicorn app.main:app --reload --port 8000
   ```
2. **Frontend**:
   ```bash
   cd frontend
   npm run dev
   ```
3. Open `http://localhost:5173` and click **Sign in with Demo ID (Admin)**.

## Testing & Evaluation
- Unit tests: `cd backend && .venv/bin/pytest -q`
- Gemini extraction & retrieval evaluation: `cd backend && .venv/bin/python ../evaluation/run_eval.py --mode=gemini-local`

## Documentation
- [Architecture](docs/ARCHITECTURE.md)
- [AI Implementation](docs/AI_IMPLEMENTATION.md)
- [Evaluation](docs/EVALUATION.md)
- [Requirements Checklist](docs/REQUIREMENTS_CHECKLIST.md)
- [Demo Walkthrough](docs/DEMO_WALKTHROUGH.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
- [Third-Party Disclosures](THIRD_PARTY.md)
