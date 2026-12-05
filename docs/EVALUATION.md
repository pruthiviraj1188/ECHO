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

## Living Knowledge Graph Evaluation (`evaluation/graph_eval.py`)
Evaluated on `01_project_alpha_technical_report.md`, `05_organizational_decision_records.md`, `07_project_mercury_latency_report.pdf`, and `08_orion_api_latency_review.pdf` with `gemini-3.5-flash-lite`:

| Metric | Measured Result | Notes |
|---|---|---|
| Entity Recall | **1.00 (12/12)** | Alpha (4/4), ADR-014 (3/3), Mercury (3/3), Orion (2/2) |
| Entity Precision | **0.80** | Includes additional valid entities such as teams/problems |
| Relationship Type Recall | **1.00 (8/8)** | `USES_TECHNOLOGY`, `ENCOUNTERED`, `RESOLVED_BY` matched across all 4 docs |
| Quote Verification Rate | **0.75 (6/8)** | `verify_quote_in_chunks()` rejected 2 paraphrased quotes as designed |
