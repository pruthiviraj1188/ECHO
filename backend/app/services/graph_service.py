"""Living Knowledge Graph: entity resolution, verifiable relationship insertion, supersession, and inference."""

import logging
import re
from typing import Any

from app.core.supabase_client import get_supabase_admin
from app.models.schemas import (
    DocumentExtractionResult,
    EntityAdjudication,
    ProblemSimilarityJudgment,
)
from app.services.extraction_service import normalize_date_str
from app.services.gemini_service import embed_query, embed_texts, generate_json

logger = logging.getLogger("echo.graph")

# Technology category map for detecting mutually exclusive technology transitions (e.g. MySQL -> PostgreSQL)
_TECH_FAMILIES = {
    "mysql": "relational_db",
    "postgres": "relational_db",
    "postgresql": "relational_db",
    "database a": "relational_db",
    "database b": "relational_db",
    "sqlite": "relational_db",
    "oracle": "relational_db",
    "sql server": "relational_db",
    "mongodb": "document_db",
    "dynamodb": "document_db",
}

_COMMON_ALIASES = {
    "postgres": "postgresql",
    "pg": "postgresql",
    "k8s": "kubernetes",
    "js": "javascript",
    "ts": "typescript",
    "py": "python",
}


def normalize_entity_name(name: str) -> str:
    """Normalize name by lowercasing, stripping punctuation, and removing trailing version numbers."""
    cleaned = re.sub(r"[^a-z0-9\s]", " ", name.lower()).strip()
    cleaned = re.sub(r"\s+", " ", cleaned)
    # Strip trailing version tokens like '15', '5 7', 'v2'
    base = re.sub(r"\s+(v?\d+(\s+\d+)*)$", "", cleaned).strip()
    if base in _COMMON_ALIASES:
        base = _COMMON_ALIASES[base]
    elif cleaned in _COMMON_ALIASES:
        base = _COMMON_ALIASES[cleaned]
    return base or cleaned


def _tech_family(name: str) -> str | None:
    norm = normalize_entity_name(name)
    return _TECH_FAMILIES.get(norm)


def verify_quote_in_chunks(quote: str, chunks: list[dict[str, Any]]) -> dict[str, Any] | None:
    """Verify that an extracted quote appears in the document's chunks; return matching chunk or None."""
    if not quote or len(quote.strip()) < 6:
        return None
    norm_quote = re.sub(r"\s+", " ", quote.lower()).strip()
    # Try full quote match first, then a 35-char prefix/substring check for minor punctuation differences
    probe = norm_quote[:40] if len(norm_quote) > 40 else norm_quote
    for ch in chunks:
        norm_text = re.sub(r"\s+", " ", (ch.get("text") or "").lower())
        if norm_quote in norm_text or probe in norm_text:
            return ch
    return None


def _adjudicate_entity_pair(
    name_a: str,
    desc_a: str,
    name_b: str,
    desc_b: str,
    entity_type: str,
) -> EntityAdjudication:
    prompt = f"""Entity Type: {entity_type}
Entity A: {name_a} — {desc_a or 'No description'}
Entity B: {name_b} — {desc_b or 'No description'}

Are Entity A and Entity B the exact same real-world {entity_type}?"""
    return generate_json(
        prompt=prompt,
        schema=EntityAdjudication,
        system_instruction="Determine if two organizational entities refer to the same real-world entity. Be conservative for people and projects.",
        temperature=0.0,
    )


def resolve_or_create_entity(
    org_id: str,
    entity_type: str,
    name: str,
    aliases: list[str] | None = None,
    description: str = "",
    document_date: str | None = None,
    embedding: list[float] | None = None,
) -> dict[str, Any]:
    """Non-destructive entity resolution within (org_id, entity_type)."""
    admin = get_supabase_admin()
    assert admin is not None
    clean_name = name.strip()[:160]
    norm_new = normalize_entity_name(clean_name)
    all_surface_forms = {clean_name} | {a.strip() for a in (aliases or []) if a.strip()}

    existing_rows = (
        admin.table("knowledge_entities")
        .select("id, canonical_name, name, aliases, description, document_date, attributes")
        .eq("org_id", org_id)
        .eq("entity_type", entity_type)
        .eq("status", "active")
        .is_("merged_into", "null")
        .execute()
        .data
        or []
    )

    # 1. Exact or normalized/alias match
    for row in existing_rows:
        row_names = [row.get("canonical_name") or row.get("name") or ""] + (row.get("aliases") or [])
        for rn in row_names:
            if not rn:
                continue
            if rn.lower() == clean_name.lower() or (
                entity_type not in ("person",) and normalize_entity_name(rn) == norm_new
            ):
                # Merge aliases non-destructively & update last_seen_at
                updated_aliases = list(dict.fromkeys((row.get("aliases") or []) + list(all_surface_forms)))
                admin.table("knowledge_entities").update(
                    {
                        "aliases": updated_aliases,
                        "last_seen_at": "now()",
                        "description": row.get("description") or description or None,
                    }
                ).eq("id", row["id"]).execute()
                return row

    # 2. Vector similarity candidate check for non-exact matches
    if embedding is None and entity_type in ("problem", "solution", "decision", "technology", "project"):
        try:
            embedding = embed_query(f"{entity_type}: {clean_name}. {description}".strip())
        except Exception:
            embedding = None

    ambiguous_candidates: list[tuple[dict[str, Any], float, str]] = []
    if embedding is not None:
        try:
            sim_rows = (
                admin.rpc(
                    "match_entities",
                    {
                        "query_embedding": embedding,
                        "match_org_id": org_id,
                        "match_entity_type": entity_type,
                        "match_count": 3,
                    },
                )
                .execute()
                .data
                or []
            )
            for cand in sim_rows:
                sim = float(cand.get("similarity") or 0.0)
                if sim < 0.78:
                    continue
                cand_name = cand.get("canonical_name") or ""
                # Never auto-merge people or projects with ambiguous names
                if entity_type in ("person", "project"):
                    ambiguous_candidates.append(
                        (cand, sim, f"Similar {entity_type} name ('{clean_name}' vs '{cand_name}') requires human review.")
                    )
                    continue
                if sim >= 0.90:
                    adj = _adjudicate_entity_pair(
                        clean_name, description, cand_name, cand.get("description") or "", entity_type
                    )
                    if adj.is_same_entity:
                        updated_aliases = list(dict.fromkeys((cand.get("aliases") or []) + list(all_surface_forms)))
                        admin.table("knowledge_entities").update(
                            {"aliases": updated_aliases, "last_seen_at": "now()"}
                        ).eq("id", cand["id"]).execute()
                        return cand
                else:
                    ambiguous_candidates.append(
                        (cand, sim, f"Borderline similarity ({sim:.2f}) between '{clean_name}' and '{cand_name}'.")
                    )
        except Exception as exc:
            logger.debug("match_entities skipped: %s", exc)

    # Also flag same first-name people (e.g. "Priya" vs "Priya Nair") as merge candidates
    if entity_type == "person":
        first_token = clean_name.lower().split()[0]
        for row in existing_rows:
            existing_name = (row.get("canonical_name") or row.get("name") or "").strip()
            if existing_name.lower() != clean_name.lower() and existing_name.lower().split()[0] == first_token:
                ambiguous_candidates.append(
                    (row, 0.80, f"Shared first name '{first_token}' between '{clean_name}' and '{existing_name}'.")
                )

    # 3. Create new entity
    inserted = (
        admin.table("knowledge_entities")
        .insert(
            {
                "org_id": org_id,
                "name": clean_name,
                "canonical_name": clean_name,
                "entity_type": entity_type,
                "aliases": list(all_surface_forms),
                "description": description or None,
                "document_date": document_date,
                "embedding": embedding,
                "status": "active",
            }
        )
        .execute()
    )
    new_entity = inserted.data[0]

    # Record merge candidates for human review
    for cand, sim, reason in ambiguous_candidates:
        try:
            admin.table("entity_merge_candidates").insert(
                {
                    "org_id": org_id,
                    "entity_a": cand["id"],
                    "entity_b": new_entity["id"],
                    "similarity": round(sim, 3),
                    "reason": reason,
                    "status": "pending",
                }
            ).execute()
        except Exception as exc:
            logger.debug("Failed to insert merge candidate: %s", exc)

    return new_entity


def record_entity_mention(
    org_id: str,
    entity_id: str,
    document_id: str,
    chunk_id: str | None,
    page_label: str,
    surface_form: str,
) -> None:
    admin = get_supabase_admin()
    if admin is None:
        return
    admin.table("entity_mentions").insert(
        {
            "org_id": org_id,
            "entity_id": entity_id,
            "document_id": document_id,
            "chunk_id": chunk_id,
            "page_label": page_label,
            "surface_form": surface_form[:160],
        }
    ).execute()


def _insert_or_append_relationship(
    org_id: str,
    source_id: str,
    target_id: str,
    rel_type: str,
    origin: str,
    confidence: float,
    explanation: str,
    valid_from: str | None,
    valid_to: str | None,
    evidence_item: dict[str, Any] | None,
    created_from_document_id: str | None,
    status: str = "active",
) -> dict[str, Any]:
    """Insert a relationship or append evidence to an existing active edge (idempotent)."""
    admin = get_supabase_admin()
    assert admin is not None

    if status == "active":
        existing = (
            admin.table("knowledge_relationships")
            .select("id, evidence, valid_from")
            .eq("org_id", org_id)
            .eq("source_entity_id", source_id)
            .eq("target_entity_id", target_id)
            .eq("relationship_type", rel_type)
            .eq("status", "active")
            .limit(1)
            .execute()
            .data
        )
        if existing:
            row = existing[0]
            ev_list = list(row.get("evidence") or [])
            if evidence_item and not any(
                e.get("document_id") == evidence_item.get("document_id")
                and e.get("quote") == evidence_item.get("quote")
                for e in ev_list
            ):
                ev_list.append(evidence_item)
            earliest = row.get("valid_from")
            if valid_from and (not earliest or valid_from < earliest):
                earliest = valid_from
            updated = (
                admin.table("knowledge_relationships")
                .update({"evidence": ev_list, "valid_from": earliest})
                .eq("id", row["id"])
                .execute()
            )
            return updated.data[0]

    payload = {
        "org_id": org_id,
        "document_id": created_from_document_id,
        "created_from_document_id": created_from_document_id,
        "source_entity_id": source_id,
        "target_entity_id": target_id,
        "relationship_type": rel_type,
        "origin": origin,
        "confidence": round(float(confidence), 3),
        "explanation": explanation,
        "status": status,
        "valid_from": valid_from,
        "valid_to": valid_to,
        "evidence": [evidence_item] if evidence_item else [],
    }
    res = admin.table("knowledge_relationships").insert(payload).execute()
    return res.data[0]


def _handle_supersession(
    org_id: str,
    source_id: str,
    target_id: str,
    target_name: str,
    rel_type: str,
    new_date: str | None,
    evidence_item: dict[str, Any] | None,
    document_id: str,
) -> dict[str, Any]:
    """Handle chronological supersession for exclusive relationships (e.g. RDBMS tech switches)."""
    admin = get_supabase_admin()
    assert admin is not None

    if rel_type != "USES_TECHNOLOGY":
        return _insert_or_append_relationship(
            org_id, source_id, target_id, rel_type, "extracted", 0.9,
            f"Stated in {evidence_item.get('document_name', 'document') if evidence_item else 'document'}",
            new_date, None, evidence_item, document_id,
        )

    new_family = _tech_family(target_name)
    if not new_family:
        return _insert_or_append_relationship(
            org_id, source_id, target_id, rel_type, "extracted", 0.9,
            "Extracted technology usage.", new_date, None, evidence_item, document_id,
        )

    # Check existing active USES_TECHNOLOGY edges for the same source project
    active_edges = (
        admin.table("knowledge_relationships")
        .select("id, target_entity_id, valid_from, evidence, target:knowledge_entities!knowledge_relationships_target_entity_id_fkey(canonical_name, name)")
        .eq("org_id", org_id)
        .eq("source_entity_id", source_id)
        .eq("relationship_type", "USES_TECHNOLOGY")
        .eq("status", "active")
        .execute()
        .data
        or []
    )

    conflicting_other = None
    for edge in active_edges:
        if edge["target_entity_id"] == target_id:
            continue
        tgt_info = edge.get("target") or {}
        tgt_name = tgt_info.get("canonical_name") or tgt_info.get("name") or ""
        if _tech_family(tgt_name) == new_family:
            conflicting_other = edge
            break

    if not conflicting_other:
        return _insert_or_append_relationship(
            org_id, source_id, target_id, rel_type, "extracted", 0.9,
            "Extracted technology usage.", new_date, None, evidence_item, document_id,
        )

    old_date = conflicting_other.get("valid_from")
    # Compare by document_date, NOT upload order!
    if new_date and old_date and new_date < old_date:
        # The newly uploaded document is actually OLDER than the existing active one
        return _insert_or_append_relationship(
            org_id, source_id, target_id, rel_type, "extracted", 0.9,
            "Historical technology usage (superseded by newer record).",
            new_date, old_date, evidence_item, document_id, status="superseded",
        )

    if new_date and (not old_date or new_date > old_date):
        # New document is newer -> insert new active edge, supersede old edge, add SUPERSEDES edge
        new_edge = _insert_or_append_relationship(
            org_id, source_id, target_id, rel_type, "extracted", 0.92,
            "Current technology usage.", new_date, None, evidence_item, document_id, status="active",
        )
        admin.table("knowledge_relationships").update(
            {
                "status": "superseded",
                "valid_to": new_date,
                "superseded_by": new_edge["id"],
            }
        ).eq("id", conflicting_other["id"]).execute()
        return new_edge

    # Unclear date ordering -> keep both active
    return _insert_or_append_relationship(
        org_id, source_id, target_id, rel_type, "extracted", 0.85,
        "Technology usage (date comparison inconclusive).", new_date, None, evidence_item, document_id,
    )


def _judge_problem_similarity(
    prob_a_text: str,
    prob_b_text: str,
) -> ProblemSimilarityJudgment:
    prompt = f"""Problem A (Current):
{prob_a_text}

Problem B (Historical):
{prob_b_text}

Are Problem A and Problem B genuinely similar technical/operational problems?"""
    return generate_json(
        prompt=prompt,
        schema=ProblemSimilarityJudgment,
        system_instruction="Judge whether two technical problems share root causes or symptoms. Be conservative and list differences.",
        temperature=0.1,
    )


def run_graph_inference_pass(
    org_id: str,
    document_id: str,
    document_title: str,
    document_date: str | None,
    new_problem_entities: list[dict[str, Any]],
    allowed_visibilities: list[str],
) -> int:
    """Compute inferred SIMILAR_TO, POTENTIALLY_RELEVANT_TO, and RELATED_PROJECT edges."""
    admin = get_supabase_admin()
    if admin is None:
        return 0
    inferred_count = 0

    for prob in new_problem_entities:
        prob_text = f"{prob.get('canonical_name') or prob.get('name')}: {prob.get('description') or ''}".strip()
        try:
            q_vec = embed_query(prob_text)
            matches = (
                admin.rpc(
                    "match_entities",
                    {
                        "query_embedding": q_vec,
                        "match_org_id": org_id,
                        "match_entity_type": "problem",
                        "match_count": 5,
                    },
                )
                .execute()
                .data
                or []
            )
        except Exception as exc:
            logger.debug("match_entities in inference skipped: %s", exc)
            matches = []

        for m in matches:
            if m["id"] == prob["id"] or float(m.get("similarity") or 0.0) < 0.55:
                continue
            m_text = f"{m.get('canonical_name')}: {m.get('description') or ''}".strip()
            try:
                judgment = _judge_problem_similarity(prob_text, m_text)
            except Exception:
                continue
            if not judgment.is_similar or judgment.confidence < 0.60:
                continue

            expl = f"Potentially relevant ({', '.join(judgment.shared_symptoms[:3]) or 'similar symptoms'}): {judgment.explanation}"
            _insert_or_append_relationship(
                org_id=org_id,
                source_id=prob["id"],
                target_id=m["id"],
                rel_type="SIMILAR_TO",
                origin="inferred",
                confidence=judgment.confidence,
                explanation=expl,
                valid_from=document_date,
                valid_to=None,
                evidence_item={
                    "document_id": document_id,
                    "document_name": document_title,
                    "page_label": "Inferred link",
                    "quote": judgment.explanation,
                },
                created_from_document_id=document_id,
            )
            inferred_count += 1

            # Check if historical problem m has a RESOLVED_BY solution
            sol_edges = (
                admin.table("knowledge_relationships")
                .select("target_entity_id, target:knowledge_entities!knowledge_relationships_target_entity_id_fkey(canonical_name, description)")
                .eq("org_id", org_id)
                .eq("source_entity_id", m["id"])
                .eq("relationship_type", "RESOLVED_BY")
                .eq("status", "active")
                .execute()
                .data
                or []
            )
            for se in sol_edges:
                sol_info = se.get("target") or {}
                sol_name = sol_info.get("canonical_name") or "Historical solution"
                _insert_or_append_relationship(
                    org_id=org_id,
                    source_id=se["target_entity_id"],
                    target_id=prob["id"],
                    rel_type="POTENTIALLY_RELEVANT_TO",
                    origin="inferred",
                    confidence=judgment.confidence,
                    explanation=f"Potentially relevant: a previously documented approach to consider ({sol_name}). {judgment.explanation}",
                    valid_from=document_date,
                    valid_to=None,
                    evidence_item={
                        "document_id": document_id,
                        "document_name": document_title,
                        "page_label": "Inferred link",
                        "quote": f"Previously documented approach: {sol_name}",
                    },
                    created_from_document_id=document_id,
                )
                inferred_count += 1

    # Derive RELATED_PROJECT edges from shared technologies or people
    proj_entities = (
        admin.table("knowledge_entities")
        .select("id, canonical_name")
        .eq("org_id", org_id)
        .eq("entity_type", "project")
        .eq("status", "active")
        .is_("merged_into", "null")
        .execute()
        .data
        or []
    )
    if len(proj_entities) >= 2:
        proj_ids = {p["id"]: p["canonical_name"] for p in proj_entities}
        tech_edges = (
            admin.table("knowledge_relationships")
            .select("source_entity_id, target_entity_id, target:knowledge_entities!knowledge_relationships_target_entity_id_fkey(canonical_name)")
            .eq("org_id", org_id)
            .in_("relationship_type", ["USES_TECHNOLOGY", "OWNED_BY"])
            .eq("status", "active")
            .execute()
            .data
            or []
        )
        by_target: dict[str, list[tuple[str, str]]] = {}
        for te in tech_edges:
            if te["source_entity_id"] in proj_ids:
                tname = (te.get("target") or {}).get("canonical_name") or "shared entity"
                by_target.setdefault(te["target_entity_id"], []).append((te["source_entity_id"], tname))

        for _tid, proj_list in by_target.items():
            if len(proj_list) < 2:
                continue
            for i in range(len(proj_list)):
                for j in range(i + 1, len(proj_list)):
                    p1, shared_name = proj_list[i]
                    p2, _ = proj_list[j]
                    if p1 == p2:
                        continue
                    _insert_or_append_relationship(
                        org_id=org_id,
                        source_id=p1,
                        target_id=p2,
                        rel_type="RELATED_PROJECT",
                        origin="inferred",
                        confidence=0.75,
                        explanation=f"Both projects share '{shared_name}'.",
                        valid_from=document_date,
                        valid_to=None,
                        evidence_item=None,
                        created_from_document_id=document_id,
                    )
                    inferred_count += 1

    return inferred_count


def build_graph_for_document(
    org_id: str,
    document_id: str,
    document_title: str,
    document_date: str | None,
    project_name: str | None,
    extracted: DocumentExtractionResult,
    chunks: list[dict[str, Any]],
    allowed_visibilities: list[str],
) -> dict[str, int]:
    """Idempotent graph builder: entities, mentions, verified relationships, supersession, and inference."""
    admin = get_supabase_admin()
    if admin is None:
        return {"entities": 0, "relationships": 0, "inferred": 0}

    # Clear prior mentions from this document for idempotent rebuilds
    admin.table("entity_mentions").delete().eq("document_id", document_id).eq("org_id", org_id).execute()

    entity_map: dict[str, dict[str, Any]] = {}
    new_problem_entities: list[dict[str, Any]] = []

    # Ensure Document entity & Project entity exist
    doc_entity = resolve_or_create_entity(
        org_id=org_id,
        entity_type="document",
        name=document_title,
        description=extracted.summary,
        document_date=document_date,
    )
    entity_map[document_title.lower()] = doc_entity

    if project_name:
        proj_entity = resolve_or_create_entity(
            org_id=org_id,
            entity_type="project",
            name=project_name,
            document_date=document_date,
        )
        entity_map[project_name.lower()] = proj_entity

    # Resolve extracted entities (batch embeddings first to avoid N+1 API calls)
    embed_targets = []
    embed_indices = []
    for idx, ent in enumerate(extracted.entities):
        etype = ent.entity_type if ent.entity_type != "system" else "technology"
        if etype in ("problem", "solution", "decision", "technology", "project"):
            embed_targets.append(f"{etype}: {ent.name}. {ent.description}".strip())
            embed_indices.append(idx)

    batched_vecs: dict[int, list[float]] = {}
    if embed_targets:
        try:
            vecs = embed_texts(embed_targets, task_type="RETRIEVAL_DOCUMENT")
            for idx, v in zip(embed_indices, vecs):
                batched_vecs[idx] = v
        except Exception:
            pass

    for idx, ent in enumerate(extracted.entities):
        etype = ent.entity_type if ent.entity_type != "system" else "technology"
        resolved = resolve_or_create_entity(
            org_id=org_id,
            entity_type=etype,
            name=ent.name,
            aliases=ent.aliases,
            description=ent.description,
            document_date=normalize_date_str(ent.date) or document_date,
            embedding=batched_vecs.get(idx),
        )
        entity_map[ent.name.lower()] = resolved
        if etype == "problem":
            new_problem_entities.append(resolved)

        matched_chunk = verify_quote_in_chunks(ent.quote, chunks) if ent.quote else (chunks[0] if chunks else None)
        record_entity_mention(
            org_id=org_id,
            entity_id=resolved["id"],
            document_id=document_id,
            chunk_id=matched_chunk["id"] if matched_chunk else None,
            page_label=ent.page_label or (matched_chunk["page_label"] if matched_chunk else "Document"),
            surface_form=ent.name,
        )

    # Also ensure extracted problems/solutions/decisions exist as graph nodes
    for prob in extracted.problems:
        p_ent = resolve_or_create_entity(
            org_id=org_id,
            entity_type="problem",
            name=prob.description[:120],
            description=f"{prob.symptoms} {prob.root_cause}".strip(),
            document_date=document_date,
        )
        entity_map[prob.description[:120].lower()] = p_ent
        if p_ent not in new_problem_entities:
            new_problem_entities.append(p_ent)

        if prob.solution:
            s_ent = resolve_or_create_entity(
                org_id=org_id,
                entity_type="solution",
                name=prob.solution[:120],
                description=prob.solution,
                document_date=document_date,
            )
            _insert_or_append_relationship(
                org_id=org_id,
                source_id=p_ent["id"],
                target_id=s_ent["id"],
                rel_type="RESOLVED_BY",
                origin="extracted",
                confidence=0.92,
                explanation=f"Documented resolution in {document_title}.",
                valid_from=document_date,
                valid_to=None,
                evidence_item={
                    "document_id": document_id,
                    "document_name": document_title,
                    "page_label": prob.source or "Document",
                    "quote": prob.solution[:240],
                },
                created_from_document_id=document_id,
            )

    # Insert verified extracted relationships
    rel_count = 0
    for rel in extracted.relationships:
        matched_chunk = verify_quote_in_chunks(rel.quote, chunks)
        if matched_chunk is None:
            logger.info("Rejected unverified relationship quote: %s", rel.quote[:80])
            continue

        src_type = rel.source_type if rel.source_type != "system" else "technology"
        tgt_type = rel.target_type if rel.target_type != "system" else "technology"
        src_ent = entity_map.get(rel.source_name.lower()) or resolve_or_create_entity(
            org_id, src_type, rel.source_name, document_date=document_date
        )
        tgt_ent = entity_map.get(rel.target_name.lower()) or resolve_or_create_entity(
            org_id, tgt_type, rel.target_name, document_date=document_date
        )
        if src_ent["id"] == tgt_ent["id"]:
            continue

        ev_item = {
            "document_id": document_id,
            "document_name": document_title,
            "page_label": rel.page_label or matched_chunk.get("page_label") or "Document",
            "chunk_id": matched_chunk.get("id"),
            "quote": rel.quote[:300],
        }
        v_from = normalize_date_str(rel.valid_from) or document_date
        _handle_supersession(
            org_id=org_id,
            source_id=src_ent["id"],
            target_id=tgt_ent["id"],
            target_name=rel.target_name,
            rel_type=rel.type,
            new_date=v_from,
            evidence_item=ev_item,
            document_id=document_id,
        )
        rel_count += 1

    inferred_count = run_graph_inference_pass(
        org_id=org_id,
        document_id=document_id,
        document_title=document_title,
        document_date=document_date,
        new_problem_entities=new_problem_entities,
        allowed_visibilities=allowed_visibilities,
    )

    return {
        "entities": len(entity_map),
        "relationships": rel_count,
        "inferred": inferred_count,
    }


def cleanup_graph_on_document_delete(org_id: str, document_id: str) -> None:
    """Remove only evidence derived from document_id; archive edges left without evidence."""
    admin = get_supabase_admin()
    if admin is None:
        return

    rels = (
        admin.table("knowledge_relationships")
        .select("id, evidence")
        .eq("org_id", org_id)
        .execute()
        .data
        or []
    )
    for r in rels:
        ev = r.get("evidence") or []
        if not ev:
            continue
        filtered = [e for e in ev if e.get("document_id") != document_id]
        if len(filtered) != len(ev):
            new_status = "archived" if len(filtered) == 0 else None
            update_payload: dict[str, Any] = {"evidence": filtered}
            if new_status:
                update_payload["status"] = new_status
            admin.table("knowledge_relationships").update(update_payload).eq("id", r["id"]).execute()
