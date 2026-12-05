"""Background ingestion pipeline: extraction, chunking, embedding, structured memory, discovery, conflicts."""

import logging
from typing import Any

from app.core.config import get_settings
from app.core.supabase_client import get_supabase_admin
from app.services.conflict_service import detect_conflicts_for_document
from app.services.discovery_service import run_discovery_for_problem
from app.services.extraction_service import extract_structured_knowledge, normalize_date_str
from app.services.gemini_service import embed_texts
from app.services.text_processor import (
    ExtractedSection,
    chunk_sections,
    extract_pasted_sections,
    extract_sections,
)

logger = logging.getLogger("echo.ingestion")


def _set_doc_status(document_id: str, status: str, error_message: str | None = None, **extra: Any) -> None:
    admin = get_supabase_admin()
    if admin is None:
        return
    payload: dict[str, Any] = {"status": status}
    if error_message is not None:
        payload["error_message"] = error_message[:500]
    payload.update(extra)
    admin.table("documents").update(payload).eq("id", document_id).execute()


def get_or_create_project(org_id: str, project_name: str | None) -> str | None:
    if not project_name or not project_name.strip():
        return None
    name = project_name.strip()[:120]
    admin = get_supabase_admin()
    if admin is None:
        return None
    existing = (
        admin.table("projects")
        .select("id")
        .eq("org_id", org_id)
        .ilike("name", name)
        .limit(1)
        .execute()
    )
    if existing.data:
        return str(existing.data[0]["id"])
    created = admin.table("projects").insert({"org_id": org_id, "name": name}).execute()
    return str(created.data[0]["id"])


def process_document_pipeline(
    document_id: str,
    org_id: str,
    user_id: str,
    title: str,
    source_type: str,
    filename: str | None,
    raw_bytes: bytes | None,
    pasted_text: str | None,
    project_id: str | None,
    project_name_hint: str | None,
    document_date_hint: str | None,
    allowed_visibilities: list[str],
) -> None:
    """Run the full ingestion pipeline in a background task."""
    admin = get_supabase_admin()
    if admin is None:
        return

    try:
        # 1. Reading
        _set_doc_status(document_id, "reading")
        sections: list[ExtractedSection]
        if source_type == "paste":
            sections = extract_pasted_sections(pasted_text or "")
        else:
            assert filename is not None and raw_bytes is not None
            sections = extract_sections(filename, raw_bytes)

        chunks = chunk_sections(sections)
        if not chunks:
            raise ValueError("No text chunks could be created from this document.")

        # 2. Indexing (embed & store chunks)
        _set_doc_status(document_id, "indexing", page_count=len(sections))
        chunk_vectors = embed_texts([c.text for c in chunks], task_type="RETRIEVAL_DOCUMENT")

        resolved_date = normalize_date_str(document_date_hint)
        chunk_rows = []
        for chunk, vec in zip(chunks, chunk_vectors):
            chunk_rows.append(
                {
                    "org_id": org_id,
                    "document_id": document_id,
                    "project_id": project_id,
                    "chunk_index": chunk.chunk_index,
                    "page_label": chunk.page_label,
                    "section_title": chunk.section_title,
                    "text": chunk.text,
                    "token_count": chunk.token_count,
                    "embedding": vec,
                    "document_date": resolved_date,
                    "metadata": {"source_title": title},
                }
            )
        admin.table("document_chunks").insert(chunk_rows).execute()

        # 3. Analyzing (single-pass structured extraction)
        _set_doc_status(document_id, "analyzing")
        extracted = extract_structured_knowledge(
            title=title,
            sections=sections,
            project_hint=project_name_hint,
            date_hint=resolved_date,
        )

        final_project_id = project_id or get_or_create_project(org_id, extracted.project)
        final_date = resolved_date or extracted.document_date

        if final_project_id != project_id or final_date != resolved_date:
            admin.table("document_chunks").update(
                {"project_id": final_project_id, "document_date": final_date}
            ).eq("document_id", document_id).execute()

        # Persist Decisions
        if extracted.decisions:
            dec_rows = [
                {
                    "org_id": org_id,
                    "document_id": document_id,
                    "project_id": final_project_id,
                    "decision_text": d.decision,
                    "rationale": d.rationale,
                    "decision_date": normalize_date_str(d.date) or final_date,
                    "people": d.people,
                    "source_label": d.source or "Document",
                    "status": "active",
                }
                for d in extracted.decisions
            ]
            admin.table("decisions").insert(dec_rows).execute()

        # Persist Problems (with embeddings for Discovery)
        persisted_problems: list[dict] = []
        if extracted.problems:
            prob_texts = [
                f"{p.description} {p.symptoms} {p.root_cause}".strip()
                for p in extracted.problems
            ]
            prob_vectors = embed_texts(prob_texts, task_type="RETRIEVAL_DOCUMENT")
            prob_rows = [
                {
                    "org_id": org_id,
                    "document_id": document_id,
                    "project_id": final_project_id,
                    "description": p.description,
                    "symptoms": p.symptoms,
                    "root_cause": p.root_cause,
                    "solution": p.solution,
                    "status": p.status,
                    "source_label": p.source or "Document",
                    "embedding": vec,
                }
                for p, vec in zip(extracted.problems, prob_vectors)
            ]
            prob_res = admin.table("problems").insert(prob_rows).execute()
            persisted_problems = prob_res.data or []

        # Persist Historical Events
        if extracted.events:
            ev_rows = [
                {
                    "org_id": org_id,
                    "document_id": document_id,
                    "project_id": final_project_id,
                    "event_description": ev.what_happened,
                    "event_date": normalize_date_str(ev.date) or final_date,
                    "source_label": ev.source or "Document",
                }
                for ev in extracted.events
            ]
            admin.table("historical_events").insert(ev_rows).execute()

        # Persist Facts
        persisted_facts: list[dict] = []
        if extracted.facts:
            fact_rows = [
                {
                    "org_id": org_id,
                    "document_id": document_id,
                    "project_id": final_project_id,
                    "subject": f.subject,
                    "predicate": f.predicate,
                    "object_value": f.object_value,
                    "statement": f.statement,
                    "fact_date": normalize_date_str(f.date) or final_date,
                    "source_label": f.source or "Document",
                    "status": "active",
                }
                for f in extracted.facts
            ]
            fact_res = admin.table("facts").insert(fact_rows).execute()
            persisted_facts = fact_res.data or []

        # Persist Entities & Relationships
        if extracted.entities:
            entity_id_by_name: dict[str, str] = {}
            ent_rows = [
                {
                    "org_id": org_id,
                    "document_id": document_id,
                    "project_id": final_project_id,
                    "name": e.name,
                    "entity_type": e.entity_type,
                }
                for e in extracted.entities
            ]
            ent_res = admin.table("knowledge_entities").insert(ent_rows).execute()
            for row in ent_res.data or []:
                entity_id_by_name[row["name"].lower()] = row["id"]

            rel_rows = []
            for e in extracted.entities:
                if e.related_to and e.relationship:
                    src_id = entity_id_by_name.get(e.name.lower())
                    tgt_id = entity_id_by_name.get(e.related_to.lower())
                    if src_id and tgt_id and src_id != tgt_id:
                        rel_rows.append(
                            {
                                "org_id": org_id,
                                "document_id": document_id,
                                "source_entity_id": src_id,
                                "target_entity_id": tgt_id,
                                "relationship_type": e.relationship,
                                "source_label": title,
                            }
                        )
            if rel_rows:
                admin.table("knowledge_relationships").insert(rel_rows).execute()

        # Mark Ready BEFORE running Trigger A/conflicts so the doc is searchable
        _set_doc_status(
            document_id,
            "ready",
            summary=extracted.summary,
            project_id=final_project_id,
            document_date=final_date,
        )

        # 4. Run Discovery Trigger A for extracted problems
        discoveries_found = 0
        for prob in persisted_problems:
            issue_text = f"{prob.get('description', '')} {prob.get('symptoms', '')}".strip()
            if not issue_text:
                continue
            found = run_discovery_for_problem(
                org_id=org_id,
                problem_text=issue_text,
                allowed_visibilities=allowed_visibilities,
                current_document_id=document_id,
                current_problem_id=prob["id"],
                current_source_label=f"{title} ({prob.get('source_label') or 'Document'})",
                persist=True,
            )
            discoveries_found += len(found)

        # 5. Run Conflict Detection
        conflicts_found = detect_conflicts_for_document(
            org_id=org_id,
            document_id=document_id,
            document_title=title,
            document_date=final_date,
            new_facts=persisted_facts,
        )

        # 6. Log activity
        admin.table("activity_log").insert(
            {
                "org_id": org_id,
                "user_id": user_id,
                "action": "document_ingested",
                "entity_type": "document",
                "entity_id": document_id,
                "summary": f"Ingested '{title}' ({len(chunks)} chunks, {discoveries_found} discoveries, {conflicts_found} conflicts)",
            }
        ).execute()

    except Exception as exc:
        logger.exception("Ingestion failed for document %s: %s", document_id, exc)
        _set_doc_status(document_id, "failed", error_message=str(exc))
