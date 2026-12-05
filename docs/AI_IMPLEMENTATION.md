# AI Implementation — Project Echo

## Models Used (Configurable via Environment Variables)
- `GEMINI_MODEL` (default: `gemini-3.5-flash-lite`): Used for single-pass structured extraction, follow-up question rewriting, grounded RAG answering, Discovery relevance judging, and Conflict detection.
- `GEMINI_EMBED_MODEL` (default: `gemini-embedding-001`) with `EMBEDDING_DIM=768`: Used with `output_dimensionality=768` and L2 normalization before storing/querying in `pgvector`.

## Single-Pass Extraction Schema
During ingestion, one Gemini call with enforced JSON schema (`DocumentExtractionResult`) extracts:
- `summary`, `project`, `document_date`
- `decisions[]`: decision, rationale ("why"), date, people, source label
- `problems[]`: description, symptoms, root_cause, solution, status, source label
- `events[]`: what happened, date, source label
- `entities[]`: people, systems, projects, technologies with relationships
- `facts[]`: subject/predicate/object_value attribute statements for conflict detection

## Living Knowledge Graph & Relationship Intelligence
- **Entity Resolution (`graph_service.py`)**: Normalizes names and version suffixes (`PostgreSQL 15` ↔ `Postgres 15`), checks aliases and `match_entities` vector similarity, and creates `entity_merge_candidates` for ambiguous people/project names instead of auto-merging.
- **Verifiable Evidence & Supersession**: `verify_quote_in_chunks()` rejects extracted relationships whose quote does not appear in source chunks. Exclusive relationships (e.g., RDBMS technology switches) are ordered by `document_date` (never upload order) so older records are marked `superseded` with `valid_to` and `superseded_by` while preserving full history.
- **Inference Pass**: Computes `SIMILAR_TO` (cross-project problems), `POTENTIALLY_RELEVANT_TO` (historical solution → new problem), and `RELATED_PROJECT` edges, always labelled `Inferred`.
- **Ask Echo Graph Expansion**: `_expand_graph_context()` in `rag_service.py` expands 1–2 hops around query entities to guide relational Q&A while keeping cited document chunks as the source of truth.

## Grounded RAG & Citation Verification
1. Follow-up questions are rewritten into standalone queries using the last 6 conversation turns.
2. Top-8 chunks are retrieved via `match_chunks` (cosine similarity, filtered by `org_id` and `allowed_visibilities`).
3. If top similarity < `RAG_SIMILARITY_THRESHOLD` (0.45) or Gemini sets `has_sufficient_evidence=false`, Echo returns `"I couldn't find supporting information in your documents."` and logs the question to `unanswered_questions`.
4. `verify_citations()` validates that every `[n]` marker in the response maps to a real retrieved chunk index (`1..k`); any invalid marker is stripped.
5. UI visually separates `"From the documents"` from `"Echo's interpretation"`.

## Forgotten Knowledge Discovery
- **Trigger A (Automatic at ingestion)**: Every extracted problem is embedded and matched against historical `problems` and `document_chunks` from other documents. Candidates above `DISCOVERY_SIMILARITY_THRESHOLD` (0.52) are judged by Gemini (`DiscoveryJudgment`) for genuine similarity, documented approach (framed as *"Previously documented approach to consider"*), relevance explanation, and differences/uncertainties.
- **Trigger B (Manual)**: Users can describe any current problem on the Discoveries page to run the same pipeline on demand.

## Prompt-Injection Safeguards
- `sanitize_untrusted_text()` strips common instruction-override patterns (`ignore previous instructions`, `<system>`, role prefixes) at extraction time.
- All document excerpts in prompts are wrapped in `<untrusted_document_content>` delimiters with explicit system instructions to treat them strictly as data.
