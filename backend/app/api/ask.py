"""Ask Echo RAG chat and conversation history endpoints."""

from fastapi import APIRouter, Depends, HTTPException, status

from app.core.auth import AuthContext, get_current_user
from app.core.supabase_client import get_supabase_admin
from app.models.schemas import AskRequest
from app.services.rag_service import ask_echo

router = APIRouter(prefix="/api", tags=["ask"])


@router.post("/ask")
def post_ask_echo(
    payload: AskRequest,
    auth: AuthContext = Depends(get_current_user),
) -> dict:
    return ask_echo(
        auth=auth,
        question=payload.question,
        conversation_id=payload.conversation_id,
        project_id=payload.project_id,
    )


@router.get("/conversations")
def list_conversations(auth: AuthContext = Depends(get_current_user)) -> list[dict]:
    admin = get_supabase_admin()
    res = (
        admin.table("conversations")
        .select("id, title, created_at, updated_at")
        .eq("org_id", auth.org_id)
        .eq("user_id", auth.user_id)
        .order("updated_at", desc=True)
        .limit(30)
        .execute()
    )
    return res.data or []


@router.get("/conversations/{conversation_id}/messages")
def list_conversation_messages(
    conversation_id: str,
    auth: AuthContext = Depends(get_current_user),
) -> list[dict]:
    admin = get_supabase_admin()
    conv = (
        admin.table("conversations")
        .select("id")
        .eq("id", conversation_id)
        .eq("org_id", auth.org_id)
        .eq("user_id", auth.user_id)
        .limit(1)
        .execute()
    )
    if not conv.data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")

    res = (
        admin.table("messages")
        .select("id, role, content, interpretation, citations, restricted_count, created_at")
        .eq("conversation_id", conversation_id)
        .eq("org_id", auth.org_id)
        .order("created_at", desc=False)
        .execute()
    )
    return res.data or []
