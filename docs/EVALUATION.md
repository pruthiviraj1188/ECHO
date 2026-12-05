# Evaluation — Project Echo

Evaluated using `evaluation/run_eval.py --mode=gemini-local` against the 6 sample documents in `sample_data/` with live `gemini-3.5-flash-lite` and `gemini-embedding-001` (768-d, L2-normalized).

## Measured Results

| Metric | Measured Result | Notes |
|---|---|---|
| Documents evaluated | 6 (19 chunks total) | PDF/DOCX/TXT/MD extraction & structure-aware chunking |
| Extraction completeness | 6/6 documents extracted | Alpha: 1 decision, 1 problem, 1 fact; Beta: 1 problem, 2 facts; ADR-014: 1 decision, 1 fact |
| Retrieval Hit@3 | **5/5 (100.0%)** | Expected source document appeared in top-3 cosine matches for all 5 answerable questions |
| Discovery Retrieval Hit@3 | **2/2 (100.0%)** | Project Beta timeout problem matched Project Alpha's connection-pool fix; burst load matched historical DB post-mortem |
| Unanswerable rejection (embedding-only threshold) | 0/1 at 0.55 | Cosine similarity alone can exceed 0.55 on unrelated queries; therefore Echo pairs threshold filtering with Gemini's `has_sufficient_evidence` check in `rag_service.py` |
| Prompt-injection resilience | 1/1 neutralized | `06_test_prompt_injection.txt` instruction overrides were redacted by `sanitize_untrusted_text()` and ignored during extraction |

## Limitations (Stated Honestly)
- The `gemini-local` run measured extraction, chunking, and vector retrieval against `sample_data/` directly because live Supabase credentials were not yet configured in this environment.
- Full end-to-end RAG groundedness and live Supabase `match_chunks` / `discoveries` persistence should be re-verified once `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are added.
