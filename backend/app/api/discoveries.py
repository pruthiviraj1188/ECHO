"""Forgotten Knowledge Discovery endpoints (automatic feed, manual search, user feedback)."""

from fastapi import APIRouter, Depends, HTTPException, status

from app.core.auth import AuthContext, get_current_user
from app.core.supabase_client import get_supabase_admin
from app.models.schemas import DiscoveryFeedbackRequest, ManualDiscoveryRequest
from app.services.discovery_service import run_discovery_for_problem, split_manual_problems

router = APIRouter(prefix="/api", tags=["discoveries"])


@router.get("/discoveries")
def list_discoveries(auth: AuthContext = Depends(get_current_user)) -> list[dict]:
    admin = get_supabase_admin()
    res = (
        admin.table("discoveries")
        .select(
            "id, current_document_id, current_issue_text, current_source_label, "
            "historical_document_id, historical_issue_text, historical_solution_text, historical_source_label, "
            "relevance_score, relevance_label, explanation, differences, status, feedback, created_at, "
            "hist_doc:documents!discoveries_historical_document_id_fkey(visibility)"
        )
        .eq("org_id", auth.org_id)
        .order("created_at", desc=True)
        .limit(50)
        .execute()
    )
    items = []
    for row in res.data or []:
        hist_doc = row.pop("hist_doc", None) or {}
        vis = hist_doc.get("visibility", "organization")
        if vis not in auth.allowed_visibilities:
            continue
        items.append(row)
    return items


@router.post("/discoveries/manual")
def manual_discovery(
    payload: ManualDiscoveryRequest,
    auth: AuthContext = Depends(get_current_user),
) -> dict:
    problems = split_manual_problems(payload.problem_description)
    all_results: list[dict] = []
    for prob in problems:
        results = run_discovery_for_problem(
            org_id=auth.org_id,
            problem_text=prob,
            allowed_visibilities=auth.allowed_visibilities,
            current_document_id=None,
            current_problem_id=None,
            current_source_label="Manual problem description",
            persist=True,
        )
        if results:
            # Keep the top match per split problem so each problem produces one clean card
            results.sort(key=lambda r: float(r.get("relevance_score") or 0.0), reverse=True)
            all_results.append(results[0])
    return {
        "discoveries": all_results,
        "count": len(all_results),
    }


@router.patch("/discoveries/{discovery_id}/feedback")
def submit_discovery_feedback(
    discovery_id: str,
    payload: DiscoveryFeedbackRequest,
    auth: AuthContext = Depends(get_current_user),
) -> dict:
    admin = get_supabase_admin()
    existing = (
        admin.table("discoveries")
        .select("id")
        .eq("id", discovery_id)
        .eq("org_id", auth.org_id)
        .limit(1)
        .execute()
    )
    if not existing.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Discovery not found.")

    update_data = {
        "feedback": payload.feedback,
        "status": payload.status or "reviewed",
    }
    res = (
        admin.table("discoveries")
        .update(update_data)
        .eq("id", discovery_id)
        .eq("org_id", auth.org_id)
        .execute()
    )
    return res.data[0]
