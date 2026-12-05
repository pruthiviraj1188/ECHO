"""Overview dashboard, Insights (Timeline, Conflicts, Connections, Analytics), and user profile."""

from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from fastapi import APIRouter, Depends

from app.core.auth import AuthContext, get_current_user
from app.core.supabase_client import get_supabase_admin

router = APIRouter(prefix="/api", tags=["insights"])


@router.get("/me")
def get_me(auth: AuthContext = Depends(get_current_user)) -> dict:
    return {
        "user_id": auth.user_id,
        "org_id": auth.org_id,
        "role": auth.role,
        "email": auth.email,
        "display_name": auth.display_name,
    }


@router.get("/overview")
def get_overview(auth: AuthContext = Depends(get_current_user)) -> dict:
    admin = get_supabase_admin()

    def _q_docs():
        return (
            admin.table("documents")
            .select("id", count="exact", head=True)
            .eq("org_id", auth.org_id)
            .in_("visibility", auth.allowed_visibilities)
            .execute()
        )

    def _q_chunks():
        return admin.table("document_chunks").select("id", count="exact", head=True).eq("org_id", auth.org_id).execute()

    def _q_projects():
        return admin.table("projects").select("id", count="exact", head=True).eq("org_id", auth.org_id).execute()

    def _q_disc():
        return (
            admin.table("discoveries")
            .select(
                "id, current_issue_text, current_source_label, historical_issue_text, historical_solution_text, "
                "historical_source_label, relevance_score, relevance_label, explanation, differences, status, feedback, created_at"
            )
            .eq("org_id", auth.org_id)
            .order("created_at", desc=True)
            .limit(3)
            .execute()
        )

    def _q_disc_count():
        return admin.table("discoveries").select("id", count="exact", head=True).eq("org_id", auth.org_id).execute()

    def _q_decisions():
        return (
            admin.table("decisions")
            .select("id, decision_text, rationale, decision_date, source_label, status, projects(name), documents(title, visibility)")
            .eq("org_id", auth.org_id)
            .order("created_at", desc=True)
            .limit(8)
            .execute()
        )

    def _q_activity():
        return (
            admin.table("activity_log")
            .select("id, action, entity_type, summary, created_at")
            .eq("org_id", auth.org_id)
            .order("created_at", desc=True)
            .limit(8)
            .execute()
        )

    with ThreadPoolExecutor(max_workers=7) as pool:
        f_docs = pool.submit(_q_docs)
        f_chunks = pool.submit(_q_chunks)
        f_projects = pool.submit(_q_projects)
        f_disc = pool.submit(_q_disc)
        f_disc_count = pool.submit(_q_disc_count)
        f_decisions = pool.submit(_q_decisions)
        f_activity = pool.submit(_q_activity)

        docs_res = f_docs.result()
        chunks_res = f_chunks.result()
        projects_res = f_projects.result()
        disc_res = f_disc.result()
        disc_count_res = f_disc_count.result()
        decisions_res = f_decisions.result()
        activity_res = f_activity.result()
    recent_decisions = []
    for d in decisions_res.data or []:
        doc = d.get("documents") or {}
        if doc.get("visibility", "organization") in auth.allowed_visibilities:
            recent_decisions.append(d)
        if len(recent_decisions) >= 5:
            break

    return {
        "stats": {
            "documents": docs_res.count or 0,
            "chunks": chunks_res.count or 0,
            "projects": projects_res.count or 0,
            "discoveries": disc_count_res.count or 0,
        },
        "top_discoveries": disc_res.data or [],
        "recent_decisions": recent_decisions,
        "recent_activity": activity_res.data or [],
    }


@router.get("/insights/timeline")
def get_timeline(
    project_id: str | None = None,
    auth: AuthContext = Depends(get_current_user),
) -> list[dict]:
    admin = get_supabase_admin()
    dec_q = (
        admin.table("decisions")
        .select("id, decision_text, rationale, decision_date, people, source_label, status, project_id, projects(name), documents(id, title, visibility, document_date)")
        .eq("org_id", auth.org_id)
    )
    ev_q = (
        admin.table("historical_events")
        .select("id, event_description, event_date, source_label, project_id, projects(name), documents(id, title, visibility, document_date)")
        .eq("org_id", auth.org_id)
    )
    if project_id:
        dec_q = dec_q.eq("project_id", project_id)
        ev_q = ev_q.eq("project_id", project_id)

    items = []
    for d in dec_q.execute().data or []:
        doc = d.get("documents") or {}
        if doc.get("visibility", "organization") not in auth.allowed_visibilities:
            continue
        items.append(
            {
                "id": d["id"],
                "kind": "decision",
                "title": d["decision_text"],
                "detail": d.get("rationale") or "",
                "date": d.get("decision_date") or doc.get("document_date") or "",
                "project": (d.get("projects") or {}).get("name") or "General",
                "source": f"{doc.get('title', 'Document')} ({d.get('source_label') or 'Excerpt'})",
                "document_id": doc.get("id"),
                "status": d.get("status", "active"),
            }
        )

    for ev in ev_q.execute().data or []:
        doc = ev.get("documents") or {}
        if doc.get("visibility", "organization") not in auth.allowed_visibilities:
            continue
        items.append(
            {
                "id": ev["id"],
                "kind": "event",
                "title": ev["event_description"],
                "detail": "",
                "date": ev.get("event_date") or doc.get("document_date") or "",
                "project": (ev.get("projects") or {}).get("name") or "General",
                "source": f"{doc.get('title', 'Document')} ({ev.get('source_label') or 'Excerpt'})",
                "document_id": doc.get("id"),
                "status": "active",
            }
        )

    items.sort(key=lambda x: x["date"] or "0000-00-00", reverse=True)
    return items


@router.get("/insights/conflicts")
def get_conflicts(auth: AuthContext = Depends(get_current_user)) -> list[dict]:
    admin = get_supabase_admin()
    res = (
        admin.table("document_conflicts")
        .select(
            "id, older_document_id, newer_document_id, older_statement, newer_statement, "
            "older_date, newer_date, older_source_label, newer_source_label, conflict_summary, status, created_at"
        )
        .eq("org_id", auth.org_id)
        .order("created_at", desc=True)
        .execute()
    )
    return res.data or []


@router.get("/insights/connections")
def get_connections(auth: AuthContext = Depends(get_current_user)) -> dict:
    admin = get_supabase_admin()
    projects = admin.table("projects").select("id, name").eq("org_id", auth.org_id).execute().data or []
    docs = (
        admin.table("documents")
        .select("id, title, project_id, visibility")
        .eq("org_id", auth.org_id)
        .in_("visibility", auth.allowed_visibilities)
        .execute()
        .data
        or []
    )
    decisions = (
        admin.table("decisions")
        .select("id, decision_text, document_id, project_id")
        .eq("org_id", auth.org_id)
        .limit(40)
        .execute()
        .data
        or []
    )
    problems = (
        admin.table("problems")
        .select("id, description, solution, document_id, project_id")
        .eq("org_id", auth.org_id)
        .limit(40)
        .execute()
        .data
        or []
    )

    nodes = []
    edges = []
    permitted_doc_ids = {d["id"] for d in docs}

    for p in projects:
        nodes.append({"id": f"proj:{p['id']}", "label": p["name"], "type": "Project"})
    for d in docs:
        nodes.append({"id": f"doc:{d['id']}", "label": d["title"], "type": "Document"})
        if d.get("project_id"):
            edges.append({"source": f"proj:{d['project_id']}", "target": f"doc:{d['id']}", "label": "contains"})
    for dec in decisions:
        if dec["document_id"] not in permitted_doc_ids:
            continue
        nodes.append({"id": f"dec:{dec['id']}", "label": dec["decision_text"][:60], "type": "Decision"})
        edges.append({"source": f"doc:{dec['document_id']}", "target": f"dec:{dec['id']}", "label": "records"})
    for pr in problems:
        if pr["document_id"] not in permitted_doc_ids:
            continue
        nodes.append({"id": f"prob:{pr['id']}", "label": pr["description"][:60], "type": "Problem"})
        edges.append({"source": f"doc:{pr['document_id']}", "target": f"prob:{pr['id']}", "label": "reports"})
        if pr.get("solution"):
            sol_id = f"sol:{pr['id']}"
            nodes.append({"id": sol_id, "label": pr["solution"][:60], "type": "Solution"})
            edges.append({"source": f"prob:{pr['id']}", "target": sol_id, "label": "resolved_by"})

    return {"nodes": nodes, "edges": edges}


@router.get("/insights/analytics")
def get_analytics(auth: AuthContext = Depends(get_current_user)) -> dict:
    admin = get_supabase_admin()
    docs = (
        admin.table("documents")
        .select("id, created_at, project_id, projects(name)")
        .eq("org_id", auth.org_id)
        .in_("visibility", auth.allowed_visibilities)
        .execute()
        .data
        or []
    )
    discoveries = (
        admin.table("discoveries")
        .select("id, feedback")
        .eq("org_id", auth.org_id)
        .execute()
        .data
        or []
    )
    gaps = (
        admin.table("unanswered_questions")
        .select("id, question, top_similarity, reason, created_at")
        .eq("org_id", auth.org_id)
        .order("created_at", desc=True)
        .limit(20)
        .execute()
        .data
        or []
    )

    by_day: dict[str, int] = defaultdict(int)
    topic_counts: Counter[str] = Counter()
    for d in docs:
        day = str(d.get("created_at") or "")[:10]
        if day:
            by_day[day] += 1
        proj = (d.get("projects") or {}).get("name") or "General"
        topic_counts[proj] += 1

    knowledge_over_time = [{"date": k, "documents": v} for k, v in sorted(by_day.items())]
    top_topics = [{"topic": k, "count": v} for k, v in topic_counts.most_common(6)]

    rated = [d for d in discoveries if d.get("feedback") in ("useful", "not_relevant")]
    useful_count = sum(1 for d in rated if d.get("feedback") == "useful")
    usefulness_rate = round((useful_count / len(rated)) * 100, 1) if rated else None

    return {
        "knowledge_over_time": knowledge_over_time,
        "top_topics": top_topics,
        "discovery_stats": {
            "total": len(discoveries),
            "rated": len(rated),
            "useful": useful_count,
            "usefulness_rate": usefulness_rate,
        },
        "information_gaps": gaps,
    }
