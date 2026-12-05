"""Conflict detection between older and newer organizational facts (append-only)."""

import logging
from app.core.supabase_client import get_supabase_admin
from app.models.schemas import ConflictJudgment
from app.services.gemini_service import generate_json

logger = logging.getLogger("echo.conflicts")

CONFLICT_SYSTEM_INSTRUCTION = """You detect factual contradictions or superseding updates between an older statement and a newer statement in an organization's knowledge base.
Mark is_conflict=true only if both statements refer to the same subject/system/policy and assert incompatible values (e.g., "uses Database A" vs "migrated to Database B")."""


def detect_conflicts_for_document(
    org_id: str,
    document_id: str,
    document_title: str,
    document_date: str | None,
    new_facts: list[dict],
) -> int:
    """Compare newly persisted facts against existing active facts in the org."""
    if not new_facts:
        return 0
    admin = get_supabase_admin()
    if admin is None:
        return 0

    existing_res = (
        admin.table("facts")
        .select("id, document_id, subject, predicate, object_value, statement, fact_date, source_label, documents(title, document_date)")
        .eq("org_id", org_id)
        .eq("status", "active")
        .neq("document_id", document_id)
        .limit(200)
        .execute()
    )
    existing_facts = existing_res.data or []
    if not existing_facts:
        return 0

    conflicts_created = 0
    for nf in new_facts:
        nf_subj = (nf.get("subject") or "").lower().strip()
        nf_pred = (nf.get("predicate") or "").lower().strip()
        nf_obj = (nf.get("object_value") or "").lower().strip()

        for ef in existing_facts:
            ef_subj = (ef.get("subject") or "").lower().strip()
            ef_pred = (ef.get("predicate") or "").lower().strip()
            ef_obj = (ef.get("object_value") or "").lower().strip()

            # Quick lexical pre-filter before calling Gemini
            subj_overlap = nf_subj and ef_subj and (nf_subj in ef_subj or ef_subj in nf_subj)
            pred_overlap = nf_pred and ef_pred and (nf_pred == ef_pred or nf_pred in ef_pred or ef_pred in nf_pred)
            if not (subj_overlap or pred_overlap):
                continue
            if nf_obj == ef_obj and nf_subj == ef_subj:
                continue

            prompt = f"""Older Statement ({ef.get('fact_date') or 'date unknown'}):
{ef.get('statement')}

Newer Statement ({nf.get('fact_date') or document_date or 'date unknown'}):
{nf.get('statement')}

Do these two statements contradict or supersede each other?"""

            try:
                judgment = generate_json(
                    prompt=prompt,
                    schema=ConflictJudgment,
                    system_instruction=CONFLICT_SYSTEM_INSTRUCTION,
                    temperature=0.0,
                )
            except Exception as exc:
                logger.warning("Conflict judgment failed: %s", exc)
                continue

            if not judgment.is_conflict:
                continue

            older_doc = ef.get("documents") or {}
            older_title = older_doc.get("title") or "Earlier Document"
            older_source = f"{older_title} ({ef.get('source_label') or 'Excerpt'})"
            newer_source = f"{document_title} ({nf.get('source_label') or 'Excerpt'})"

            # Flag older fact as outdated while preserving both records
            admin.table("facts").update({"status": "outdated"}).eq("id", ef["id"]).execute()
            admin.table("document_conflicts").insert(
                {
                    "org_id": org_id,
                    "older_fact_id": ef["id"],
                    "newer_fact_id": nf["id"],
                    "older_document_id": ef["document_id"],
                    "newer_document_id": document_id,
                    "older_statement": ef["statement"],
                    "newer_statement": nf["statement"],
                    "older_date": ef.get("fact_date") or older_doc.get("document_date"),
                    "newer_date": nf.get("fact_date") or document_date,
                    "older_source_label": older_source,
                    "newer_source_label": newer_source,
                    "conflict_summary": judgment.conflict_summary or "Newer record supersedes older statement.",
                    "status": "open",
                }
            ).execute()
            conflicts_created += 1
            break

    return conflicts_created
