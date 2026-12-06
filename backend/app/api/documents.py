"""Document ingestion, listing, preview, and deletion endpoints."""

import logging
import mimetypes
import re
from typing import Literal
from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import Response

from app.core.auth import AuthContext, get_current_user
from app.core.config import get_settings
from app.core.supabase_client import get_supabase_admin
from app.models.schemas import PasteKnowledgeRequest
from app.services.extraction_service import normalize_date_str
from app.services.graph_service import cleanup_graph_on_document_delete
from app.services.ingestion_service import get_or_create_project, process_document_pipeline
from app.services.text_processor import compute_content_hash

logger = logging.getLogger("echo.api.documents")
router = APIRouter(prefix="/api", tags=["documents"])

ALLOWED_EXTENSIONS = (".pdf", ".docx", ".txt", ".md")


@router.get("/projects")
def list_projects(auth: AuthContext = Depends(get_current_user)) -> list[dict]:
    admin = get_supabase_admin()
    res = (
        admin.table("projects")
        .select("id, name, description, created_at")
        .eq("org_id", auth.org_id)
        .order("name")
        .execute()
    )
    return res.data or []


@router.get("/documents")
def list_documents(
    project_id: str | None = None,
    search: str | None = None,
    auth: AuthContext = Depends(get_current_user),
) -> list[dict]:
    admin = get_supabase_admin()
    query = (
        admin.table("documents")
        .select("id, title, source_type, file_name, status, error_message, visibility, document_date, summary, page_count, created_at, project_id, projects(name)")
        .eq("org_id", auth.org_id)
        .in_("visibility", auth.allowed_visibilities)
        .order("created_at", desc=True)
    )
    if project_id:
        query = query.eq("project_id", project_id)
    if search and search.strip():
        query = query.ilike("title", f"%{search.strip()}%")
    res = query.execute()
    return res.data or []


@router.get("/documents/{document_id}")
def get_document_detail(
    document_id: str,
    auth: AuthContext = Depends(get_current_user),
) -> dict:
    admin = get_supabase_admin()
    doc_res = (
        admin.table("documents")
        .select("*, projects(name)")
        .eq("id", document_id)
        .eq("org_id", auth.org_id)
        .in_("visibility", auth.allowed_visibilities)
        .limit(1)
        .execute()
    )
    if not doc_res.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found or restricted.")

    chunks_res = (
        admin.table("document_chunks")
        .select("id, chunk_index, page_label, section_title, text")
        .eq("document_id", document_id)
        .eq("org_id", auth.org_id)
        .order("chunk_index")
        .execute()
    )
    decisions_res = (
        admin.table("decisions")
        .select("id, decision_text, rationale, decision_date, people, source_label, status")
        .eq("document_id", document_id)
        .eq("org_id", auth.org_id)
        .execute()
    )
    problems_res = (
        admin.table("problems")
        .select("id, description, symptoms, root_cause, solution, status, source_label")
        .eq("document_id", document_id)
        .eq("org_id", auth.org_id)
        .execute()
    )

    return {
        "document": doc_res.data[0],
        "chunks": chunks_res.data or [],
        "decisions": decisions_res.data or [],
        "problems": problems_res.data or [],
    }


@router.get("/documents/{document_id}/file")
def get_document_file(
    document_id: str,
    auth: AuthContext = Depends(get_current_user),
) -> Response:
    settings = get_settings()
    admin = get_supabase_admin()
    doc_res = (
        admin.table("documents")
        .select("id, title, file_name, storage_path, source_type")
        .eq("id", document_id)
        .eq("org_id", auth.org_id)
        .in_("visibility", auth.allowed_visibilities)
        .limit(1)
        .execute()
    )
    if not doc_res.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found or restricted.")

    doc = doc_res.data[0]
    raw_name = doc.get("file_name") or f"{doc.get('title') or 'document'}.txt"
    safe_name = re.sub(r'[\r\n"\\]', "_", raw_name).encode("ascii", "ignore").decode("ascii").strip() or "document"
    storage_path = doc.get("storage_path")

    if storage_path:
        try:
            raw_bytes = admin.storage.from_(settings.supabase_storage_bucket).download(storage_path)
            media_type, _ = mimetypes.guess_type(raw_name)
            return Response(
                content=raw_bytes,
                media_type=media_type or "application/octet-stream",
                headers={"Content-Disposition": f'inline; filename="{safe_name}"'},
            )
        except Exception as exc:
            logger.warning("Storage download failed for %s, falling back to chunks: %s", document_id, exc)

    chunks_res = (
        admin.table("document_chunks")
        .select("page_label, text")
        .eq("document_id", document_id)
        .eq("org_id", auth.org_id)
        .order("chunk_index")
        .execute()
    )
    chunks = chunks_res.data or []
    if not chunks:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Original file is not available.")

    assembled = "\n\n".join(
        f"[{c['page_label']}]\n{c['text']}" if c.get("page_label") else c["text"]
        for c in chunks
    )
    fallback_name = safe_name if safe_name.endswith((".txt", ".md")) else f"{safe_name}.txt"
    return Response(
        content=assembled.encode("utf-8"),
        media_type="text/plain; charset=utf-8",
        headers={"Content-Disposition": f'inline; filename="{fallback_name}"'},
    )


@router.post("/documents/upload")
async def upload_documents(
    background_tasks: BackgroundTasks,
    files: list[UploadFile] = File(...),
    project_name: str | None = Form(default=None),
    document_date: str | None = Form(default=None),
    visibility: Literal["organization", "admins_only"] = Form(default="organization"),
    auth: AuthContext = Depends(get_current_user),
) -> dict:
    settings = get_settings()
    admin = get_supabase_admin()
    max_bytes = settings.max_upload_mb * 1024 * 1024

    if visibility == "admins_only" and auth.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only admins can upload admins_only documents.")

    project_id = get_or_create_project(auth.org_id, project_name)
    results = []

    for upload in files:
        filename = upload.filename or "untitled.txt"
        if not filename.lower().endswith(ALLOWED_EXTENSIONS):
            results.append({"file_name": filename, "status": "rejected", "reason": "Unsupported file type. Use PDF, DOCX, TXT, or MD."})
            continue

        raw_bytes = await upload.read()
        if not raw_bytes:
            results.append({"file_name": filename, "status": "rejected", "reason": "File is empty."})
            continue
        if len(raw_bytes) > max_bytes:
            results.append({"file_name": filename, "status": "rejected", "reason": f"File exceeds {settings.max_upload_mb} MB limit."})
            continue

        content_hash = compute_content_hash(raw_bytes)
        dup_res = (
            admin.table("documents")
            .select("id, title")
            .eq("org_id", auth.org_id)
            .eq("content_hash", content_hash)
            .limit(1)
            .execute()
        )
        if dup_res.data:
            results.append({
                "file_name": filename,
                "status": "duplicate",
                "existing_document_id": dup_res.data[0]["id"],
                "reason": f"Exact duplicate of '{dup_res.data[0]['title']}'. Skipped.",
            })
            continue

        storage_path = f"{auth.org_id}/{content_hash[:12]}_{filename}"
        try:
            admin.storage.from_(settings.supabase_storage_bucket).upload(
                path=storage_path,
                file=raw_bytes,
                file_options={"content-type": upload.content_type or "application/octet-stream", "upsert": "true"},
            )
        except Exception as exc:
            logger.warning("Storage upload failed (continuing with DB ingestion): %s", exc)
            storage_path = None

        title = filename.rsplit(".", 1)[0].replace("_", " ").replace("-", " ").strip() or filename
        inserted = (
            admin.table("documents")
            .insert(
                {
                    "org_id": auth.org_id,
                    "project_id": project_id,
                    "uploaded_by": auth.user_id,
                    "title": title,
                    "source_type": "upload",
                    "file_name": filename,
                    "mime_type": upload.content_type,
                    "file_size_bytes": len(raw_bytes),
                    "content_hash": content_hash,
                    "storage_path": storage_path,
                    "status": "queued",
                    "visibility": visibility,
                    "document_date": normalize_date_str(document_date),
                }
            )
            .execute()
        )
        doc_row = inserted.data[0]
        background_tasks.add_task(
            process_document_pipeline,
            document_id=str(doc_row["id"]),
            org_id=auth.org_id,
            user_id=auth.user_id,
            title=title,
            source_type="upload",
            filename=filename,
            raw_bytes=raw_bytes,
            pasted_text=None,
            project_id=project_id,
            project_name_hint=project_name,
            document_date_hint=document_date,
            allowed_visibilities=auth.allowed_visibilities,
        )
        results.append({"document": doc_row, "status": "queued"})

    return {"items": results}


@router.post("/documents/paste")
def paste_document(
    payload: PasteKnowledgeRequest,
    background_tasks: BackgroundTasks,
    auth: AuthContext = Depends(get_current_user),
) -> dict:
    admin = get_supabase_admin()
    if payload.visibility == "admins_only" and auth.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only admins can create admins_only documents.")

    raw_bytes = payload.text.encode("utf-8")
    content_hash = compute_content_hash(raw_bytes)
    dup_res = (
        admin.table("documents")
        .select("id, title")
        .eq("org_id", auth.org_id)
        .eq("content_hash", content_hash)
        .limit(1)
        .execute()
    )
    if dup_res.data:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Exact duplicate of '{dup_res.data[0]['title']}'.",
        )

    project_id = get_or_create_project(auth.org_id, payload.project_name)
    inserted = (
        admin.table("documents")
        .insert(
            {
                "org_id": auth.org_id,
                "project_id": project_id,
                "uploaded_by": auth.user_id,
                "title": payload.title.strip(),
                "source_type": "paste",
                "file_size_bytes": len(raw_bytes),
                "content_hash": content_hash,
                "status": "queued",
                "visibility": payload.visibility,
                "document_date": normalize_date_str(payload.document_date),
            }
        )
        .execute()
    )
    doc_row = inserted.data[0]
    background_tasks.add_task(
        process_document_pipeline,
        document_id=str(doc_row["id"]),
        org_id=auth.org_id,
        user_id=auth.user_id,
        title=payload.title.strip(),
        source_type="paste",
        filename=None,
        raw_bytes=None,
        pasted_text=payload.text,
        project_id=project_id,
        project_name_hint=payload.project_name,
        document_date_hint=payload.document_date,
        allowed_visibilities=auth.allowed_visibilities,
    )
    return {"document": doc_row, "status": "queued"}


@router.delete("/documents/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(
    document_id: str,
    auth: AuthContext = Depends(get_current_user),
) -> None:
    settings = get_settings()
    admin = get_supabase_admin()
    doc_res = (
        admin.table("documents")
        .select("id, storage_path, visibility")
        .eq("id", document_id)
        .eq("org_id", auth.org_id)
        .limit(1)
        .execute()
    )
    if not doc_res.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    doc = doc_res.data[0]
    if doc["visibility"] == "admins_only" and auth.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient permissions.")

    if doc.get("storage_path"):
        try:
            admin.storage.from_(settings.supabase_storage_bucket).remove([doc["storage_path"]])
        except Exception as exc:
            logger.warning("Failed to remove storage file: %s", exc)

    cleanup_graph_on_document_delete(auth.org_id, document_id)
    admin.table("documents").delete().eq("id", document_id).eq("org_id", auth.org_id).execute()
