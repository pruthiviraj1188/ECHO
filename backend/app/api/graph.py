"""Living Knowledge Graph API endpoints (graph, entities, neighborhood, history, merge candidates, rebuild)."""

from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel

from app.core.auth import AuthContext, get_current_user
from app.core.supabase_client import get_supabase_admin
from app.services.extraction_service import extract_structured_knowledge
from app.services.graph_service import build_graph_for_document
from app.services.text_processor import ExtractedSection

router = APIRouter(prefix="/api", tags=["graph"])


class RelFeedbackRequest(BaseModel):
    feedback: Literal["useful", "not_relevant"]


def _get_permitted_doc_ids(org_id: str, allowed_visibilities: list[str]) -> tuple[set[str], int]:
    """Return (permitted_doc_ids, restricted_doc_count)."""
    admin = get_supabase_admin()
    docs = (
        admin.table("documents")
        .select("id, visibility")
        .eq("org_id", org_id)
        .execute()
        .data
        or []
    )
    permitted = {str(d["id"]) for d in docs if d.get("visibility", "organization") in allowed_visibilities}
    restricted = sum(1 for d in docs if d.get("visibility", "organization") not in allowed_visibilities)
    return permitted, restricted


def _filter_evidence_by_visibility(evidence: list[dict], permitted_doc_ids: set[str]) -> list[dict]:
    return [e for e in (evidence or []) if str(e.get("document_id")) in permitted_doc_ids]


@router.get("/graph")
def get_graph(
    types: list[str] | None = Query(default=None),
    project_id: str | None = None,
    as_of: str | None = None,
    include_inferred: bool = True,
    include_superseded: bool = False,
    limit: int = Query(default=120, ge=1, le=500),
    auth: AuthContext = Depends(get_current_user),
) -> dict:
    admin = get_supabase_admin()
    permitted_docs, restricted_docs = _get_permitted_doc_ids(auth.org_id, auth.allowed_visibilities)

    # Filter entities that have at least one mention in a permitted document (or are inferred/project)
    mentions = (
        admin.table("entity_mentions")
        .select("entity_id, document_id")
        .eq("org_id", auth.org_id)
        .execute()
        .data
        or []
    )
    entity_docs: dict[str, set[str]] = {}
    for m in mentions:
        entity_docs.setdefault(str(m["entity_id"]), set()).add(str(m["document_id"]))

    ent_q = (
        admin.table("knowledge_entities")
        .select("id, entity_type, canonical_name, name, aliases, description, document_date, status")
        .eq("org_id", auth.org_id)
        .eq("status", "active")
        .is_("merged_into", "null")
        .limit(limit)
    )
    if types:
        ent_q = ent_q.in_("entity_type", types)

    raw_entities = ent_q.execute().data or []

    # Optional project scoping: find project entity + 1-hop neighbors
    scoped_entity_ids: set[str] | None = None
    if project_id:
        proj_row = (
            admin.table("projects")
            .select("name")
            .eq("id", project_id)
            .eq("org_id", auth.org_id)
            .limit(1)
            .execute()
            .data
        )
        if proj_row:
            pname = proj_row[0]["name"].lower()
            matching_proj = [
                e["id"]
                for e in raw_entities
                if e["entity_type"] == "project"
                and (e.get("canonical_name") or e.get("name") or "").lower() == pname
            ]
            if matching_proj:
                pid_ent = matching_proj[0]
                scoped_entity_ids = {pid_ent}
                adj_rels = (
                    admin.table("knowledge_relationships")
                    .select("source_entity_id, target_entity_id")
                    .eq("org_id", auth.org_id)
                    .or_(f"source_entity_id.eq.{pid_ent},target_entity_id.eq.{pid_ent}")
                    .execute()
                    .data
                    or []
                )
                for r in adj_rels:
                    scoped_entity_ids.add(r["source_entity_id"])
                    scoped_entity_ids.add(r["target_entity_id"])

    nodes = []
    node_ids: set[str] = set()
    hidden_count = 0
    for e in raw_entities:
        eid = str(e["id"])
        if scoped_entity_ids is not None and eid not in scoped_entity_ids:
            continue
        docs_for_e = entity_docs.get(eid, set())
        if docs_for_e and not (docs_for_e & permitted_docs):
            hidden_count += 1
            continue
        nodes.append(
            {
                "id": eid,
                "label": e.get("canonical_name") or e.get("name"),
                "type": e["entity_type"],
                "aliases": e.get("aliases") or [],
                "description": e.get("description") or "",
                "document_date": e.get("document_date"),
            }
        )
        node_ids.add(eid)

    rel_q = (
        admin.table("knowledge_relationships")
        .select(
            "id, source_entity_id, target_entity_id, relationship_type, origin, confidence, "
            "explanation, status, valid_from, valid_to, superseded_by, evidence, feedback"
        )
        .eq("org_id", auth.org_id)
        .neq("status", "archived")
        .neq("status", "rejected")
    )
    if not include_inferred:
        rel_q = rel_q.eq("origin", "extracted")
    if not include_superseded and not as_of:
        rel_q = rel_q.eq("status", "active")

    edges = []
    for r in rel_q.execute().data or []:
        if str(r["source_entity_id"]) not in node_ids or str(r["target_entity_id"]) not in node_ids:
            continue
        ev_filtered = _filter_evidence_by_visibility(r.get("evidence") or [], permitted_docs)
        if (r.get("evidence") or []) and not ev_filtered:
            continue

        # Time-travel "as_of" filter
        effective_status = r.get("status", "active")
        if as_of:
            vf = r.get("valid_from")
            vt = r.get("valid_to")
            if vf and vf > as_of:
                continue
            if vt and vt <= as_of:
                if not include_superseded:
                    continue
                effective_status = "superseded"
            else:
                effective_status = "active"

        edges.append(
            {
                "id": str(r["id"]),
                "source": str(r["source_entity_id"]),
                "target": str(r["target_entity_id"]),
                "type": r["relationship_type"],
                "origin": r.get("origin", "extracted"),
                "confidence": r.get("confidence", 0.9),
                "explanation": r.get("explanation") or "",
                "status": effective_status,
                "valid_from": r.get("valid_from"),
                "valid_to": r.get("valid_to"),
                "superseded_by": r.get("superseded_by"),
                "evidence": ev_filtered,
                "feedback": r.get("feedback"),
            }
        )

    return {
        "nodes": nodes,
        "edges": edges,
        "restricted_count": hidden_count or (restricted_docs if auth.role != "admin" else 0),
    }


@router.get("/entities/{entity_id}")
def get_entity_detail(entity_id: str, auth: AuthContext = Depends(get_current_user)) -> dict:
    admin = get_supabase_admin()
    permitted_docs, _ = _get_permitted_doc_ids(auth.org_id, auth.allowed_visibilities)

    ent_res = (
        admin.table("knowledge_entities")
        .select("*")
        .eq("id", entity_id)
        .eq("org_id", auth.org_id)
        .limit(1)
        .execute()
    )
    if not ent_res.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Entity not found.")

    mentions = (
        admin.table("entity_mentions")
        .select("id, document_id, chunk_id, page_label, surface_form, documents(title, document_date, visibility)")
        .eq("entity_id", entity_id)
        .eq("org_id", auth.org_id)
        .execute()
        .data
        or []
    )
    visible_mentions = [m for m in mentions if str(m["document_id"]) in permitted_docs]

    return {
        "entity": ent_res.data[0],
        "mentions": visible_mentions,
    }


@router.get("/entities/{entity_id}/neighborhood")
def get_entity_neighborhood(
    entity_id: str,
    depth: int = Query(default=1, ge=1, le=2),
    auth: AuthContext = Depends(get_current_user),
) -> dict:
    admin = get_supabase_admin()
    permitted_docs, _ = _get_permitted_doc_ids(auth.org_id, auth.allowed_visibilities)

    frontier = {entity_id}
    visited_nodes = {entity_id}
    collected_edges: dict[str, dict] = {}

    for _hop in range(depth):
        if not frontier:
            break
        or_filter = ",".join(
            [f"source_entity_id.eq.{eid},target_entity_id.eq.{eid}" for eid in frontier]
        )
        rels = (
            admin.table("knowledge_relationships")
            .select("*")
            .eq("org_id", auth.org_id)
            .neq("status", "archived")
            .or_(or_filter)
            .execute()
            .data
            or []
        )
        next_frontier: set[str] = set()
        for r in rels:
            ev = _filter_evidence_by_visibility(r.get("evidence") or [], permitted_docs)
            if (r.get("evidence") or []) and not ev:
                continue
            r["evidence"] = ev
            collected_edges[r["id"]] = r
            for nid in (str(r["source_entity_id"]), str(r["target_entity_id"])):
                if nid not in visited_nodes:
                    visited_nodes.add(nid)
                    next_frontier.add(nid)
        frontier = next_frontier

    nodes = (
        admin.table("knowledge_entities")
        .select("id, entity_type, canonical_name, name, aliases, description")
        .eq("org_id", auth.org_id)
        .in_("id", list(visited_nodes))
        .execute()
        .data
        or []
    )
    return {"nodes": nodes, "edges": list(collected_edges.values())}


@router.get("/entities/{entity_id}/history")
def get_entity_history(entity_id: str, auth: AuthContext = Depends(get_current_user)) -> list[dict]:
    admin = get_supabase_admin()
    permitted_docs, _ = _get_permitted_doc_ids(auth.org_id, auth.allowed_visibilities)
    rels = (
        admin.table("knowledge_relationships")
        .select(
            "*, source:knowledge_entities!knowledge_relationships_source_entity_id_fkey(canonical_name, entity_type), "
            "target:knowledge_entities!knowledge_relationships_target_entity_id_fkey(canonical_name, entity_type)"
        )
        .eq("org_id", auth.org_id)
        .or_(f"source_entity_id.eq.{entity_id},target_entity_id.eq.{entity_id}")
        .order("valid_from", desc=True)
        .execute()
        .data
        or []
    )
    out = []
    for r in rels:
        ev = _filter_evidence_by_visibility(r.get("evidence") or [], permitted_docs)
        if (r.get("evidence") or []) and not ev:
            continue
        r["evidence"] = ev
        out.append(r)
    return out


@router.get("/entities/{entity_id}/related")
def get_entity_related(entity_id: str, auth: AuthContext = Depends(get_current_user)) -> list[dict]:
    history = get_entity_history(entity_id, auth)
    active = [r for r in history if r.get("status") == "active"]
    active.sort(key=lambda x: float(x.get("confidence") or 0.0), reverse=True)
    return active


@router.get("/merge-candidates")
def list_merge_candidates(auth: AuthContext = Depends(get_current_user)) -> list[dict]:
    if auth.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin role required.")
    admin = get_supabase_admin()
    return (
        admin.table("entity_merge_candidates")
        .select(
            "*, a:knowledge_entities!entity_merge_candidates_entity_a_fkey(id, canonical_name, entity_type), "
            "b:knowledge_entities!entity_merge_candidates_entity_b_fkey(id, canonical_name, entity_type)"
        )
        .eq("org_id", auth.org_id)
        .eq("status", "pending")
        .order("created_at", desc=True)
        .execute()
        .data
        or []
    )


@router.post("/merge-candidates/{candidate_id}/confirm")
def confirm_merge_candidate(candidate_id: str, auth: AuthContext = Depends(get_current_user)) -> dict:
    if auth.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin role required.")
    admin = get_supabase_admin()
    cand_res = (
        admin.table("entity_merge_candidates")
        .select("*")
        .eq("id", candidate_id)
        .eq("org_id", auth.org_id)
        .limit(1)
        .execute()
    )
    if not cand_res.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Candidate not found.")
    cand = cand_res.data[0]
    # Soft merge entity_b into entity_a
    admin.table("knowledge_entities").update({"merged_into": cand["entity_a"], "status": "archived"}).eq("id", cand["entity_b"]).execute()
    admin.table("entity_merge_candidates").update({"status": "confirmed"}).eq("id", candidate_id).execute()
    return {"status": "confirmed", "kept_entity_id": cand["entity_a"], "merged_entity_id": cand["entity_b"]}


@router.post("/merge-candidates/{candidate_id}/reject")
def reject_merge_candidate(candidate_id: str, auth: AuthContext = Depends(get_current_user)) -> dict:
    if auth.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin role required.")
    admin = get_supabase_admin()
    admin.table("entity_merge_candidates").update({"status": "rejected"}).eq("id", candidate_id).eq("org_id", auth.org_id).execute()
    return {"status": "rejected"}


@router.post("/relationships/{relationship_id}/feedback")
def relationship_feedback(
    relationship_id: str,
    payload: RelFeedbackRequest,
    auth: AuthContext = Depends(get_current_user),
) -> dict:
    admin = get_supabase_admin()
    res = (
        admin.table("knowledge_relationships")
        .update({"feedback": payload.feedback})
        .eq("id", relationship_id)
        .eq("org_id", auth.org_id)
        .execute()
    )
    if not res.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Relationship not found.")
    return res.data[0]


@router.post("/graph/rebuild")
def rebuild_graph(
    document_id: str | None = None,
    auth: AuthContext = Depends(get_current_user),
) -> dict:
    admin = get_supabase_admin()
    doc_q = (
        admin.table("documents")
        .select("id, title, document_date, project_id, projects(name)")
        .eq("org_id", auth.org_id)
        .eq("status", "ready")
    )
    if document_id:
        doc_q = doc_q.eq("id", document_id)
    docs = doc_q.execute().data or []
    rebuilt = 0
    for d in docs:
        chunks = (
            admin.table("document_chunks")
            .select("id, page_label, section_title, text")
            .eq("document_id", d["id"])
            .order("chunk_index")
            .execute()
            .data
            or []
        )
        if not chunks:
            continue
        sections = [
            ExtractedSection(
                page_label=c["page_label"],
                section_title=c.get("section_title") or c["page_label"],
                text=c["text"],
            )
            for c in chunks
        ]
        pname = (d.get("projects") or {}).get("name")
        extracted = extract_structured_knowledge(d["title"], sections, project_hint=pname, date_hint=d.get("document_date"))
        build_graph_for_document(
            org_id=auth.org_id,
            document_id=d["id"],
            document_title=d["title"],
            document_date=d.get("document_date") or extracted.document_date,
            project_name=pname or extracted.project,
            extracted=extracted,
            chunks=chunks,
            allowed_visibilities=auth.allowed_visibilities,
        )
        rebuilt += 1
    return {"rebuilt_documents": rebuilt}
