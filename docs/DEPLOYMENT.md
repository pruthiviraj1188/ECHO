# Deployment Guide — Project Echo

> **Note:** Cloud deployment requires your Supabase, Render, and Vercel accounts/credentials, which are not present in this local environment. Follow the exact steps below to deploy.

## 1. Supabase (Data, Vector Search, Auth, Storage)
1. Create a new Supabase project.
2. In the **SQL Editor**, run the three migration files in order:
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_storage_bucket.sql`
   - `supabase/migrations/003_match_problems.sql`
3. Copy your `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `SUPABASE_JWT_SECRET` from **Project Settings → API**.
4. Run the seed script locally (pointing at your Supabase project) to create the demo org and users:
   ```bash
   cd backend
   .venv/bin/python ../supabase/seed.py
   ```
5. *Free-tier note*: Supabase pauses free projects after 7 days of inactivity. Click **Restore project** in the Supabase dashboard to wake it before demos.

## 2. Render (FastAPI Backend)
1. Create a new **Web Service** on Render connected to this repo.
2. Set **Root Directory** to `backend` and **Runtime** to `Docker` (uses `backend/Dockerfile`).
3. Set environment variables:
   - `APP_ENV=production`
   - `CORS_ORIGINS=https://your-vercel-app.vercel.app`
   - `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`
   - `SUPABASE_STORAGE_BUCKET=echo-documents`
   - `GEMINI_API_KEY`
   - `GEMINI_MODEL=gemini-3.5-flash-lite`
   - `GEMINI_EMBED_MODEL=gemini-embedding-001`
   - `EMBEDDING_DIM=768`
4. Set **Health Check Path** to `/health`.

## 3. Vercel (React Frontend)
1. Import the repo in Vercel and set **Root Directory** to `frontend`.
2. Framework preset: **Vite** (`npm run build`, output `dist`).
3. Set environment variables:
   - `VITE_API_BASE_URL=https://your-render-service.onrender.com`
   - `VITE_SUPABASE_URL=https://your-project-ref.supabase.co`
   - `VITE_SUPABASE_ANON_KEY=your-supabase-anon-key`
   - `VITE_DEMO_EMAIL=demo@echo.local`
   - `VITE_DEMO_PASSWORD=EchoDemo2026!`
4. Deploy and verify `/health` shows `"Connected"` on the Login page.
