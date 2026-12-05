"""External data source connectors (Gmail & Google Drive) via Google OAuth 2.0."""

import base64
from datetime import datetime, timedelta, timezone
import logging
from typing import Literal
from urllib.parse import urlencode

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status
from fastapi.responses import RedirectResponse
import httpx
import jwt

from app.core.auth import AuthContext, get_current_user
from app.core.config import get_settings
from app.core.supabase_client import get_supabase_admin
from app.services.ingestion_service import get_or_create_project, process_document_pipeline
from app.services.text_processor import compute_content_hash

logger = logging.getLogger("echo.api.connectors")
router = APIRouter(prefix="/api", tags=["connectors"])

ProviderType = Literal["gmail", "google_drive"]

PROVIDER_SCOPES = {
    "gmail": "https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/userinfo.email",
    "google_drive": "https://www.googleapis.com/auth/drive.readonly https://www.googleapis.com/auth/userinfo.email",
}


def _state_secret() -> str:
    cfg = get_settings()
    return cfg.supabase_service_role_key or cfg.gemini_api_key or "echo-oauth-state-fallback"


@router.get("/connectors")
def list_connectors(auth: AuthContext = Depends(get_current_user)) -> dict:
    """Return status of Gmail & Google Drive connections and whether Google OAuth is configured."""
    cfg = get_settings()
    admin = get_supabase_admin()
    rows = []
    try:
        rows = (
            admin.table("external_connections")
            .select("provider, account_email, status, last_synced_at, last_error")
            .eq("org_id", auth.org_id)
            .eq("user_id", auth.user_id)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        logger.debug("external_connections table unavailable yet: %s", exc)

    by_provider = {r["provider"]: r for r in rows}
    connectors = []
    for p in ("gmail", "google_drive"):
        info = by_provider.get(p)
        connectors.append(
            {
                "provider": p,
                "status": info["status"] if info else "disconnected",
                "account_email": info.get("account_email") if info else None,
                "last_synced_at": info.get("last_synced_at") if info else None,
                "last_error": info.get("last_error") if info else None,
            }
        )

    return {
        "oauth_configured": cfg.google_oauth_configured,
        "required_env": ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
        "connectors": connectors,
    }


@router.get("/connectors/{provider}/auth-url")
def get_google_auth_url(
    provider: ProviderType,
    auth: AuthContext = Depends(get_current_user),
) -> dict:
    """Generate a Google OAuth 2.0 authorization URL for Gmail or Google Drive."""
    cfg = get_settings()
    if not cfg.google_oauth_configured:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google OAuth is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in backend/.env.",
        )

    state = jwt.encode(
        {
            "org_id": auth.org_id,
            "user_id": auth.user_id,
            "provider": provider,
            "exp": datetime.now(timezone.utc) + timedelta(minutes=15),
        },
        _state_secret(),
        algorithm="HS256",
    )
    params = urlencode(
        {
            "client_id": cfg.google_client_id,
            "redirect_uri": cfg.google_redirect_uri,
            "response_type": "code",
            "scope": PROVIDER_SCOPES[provider],
            "access_type": "offline",
            "prompt": "consent",
            "state": state,
        }
    )
    return {"auth_url": f"https://accounts.google.com/o/oauth2/v2/auth?{params}"}


@router.get("/connectors/google/callback")
def google_oauth_callback(
    code: str | None = Query(default=None),
    state: str | None = Query(default=None),
    error: str | None = Query(default=None),
):
    """Handle Google OAuth callback, store tokens, and redirect back to Connections tab."""
    cfg = get_settings()
    if error or not code or not state:
        return RedirectResponse(f"{cfg.frontend_url}/insights?tab=connections&error={error or 'oauth_cancelled'}")

    try:
        state_data = jwt.decode(state, _state_secret(), algorithms=["HS256"])
        org_id = state_data["org_id"]
        user_id = state_data["user_id"]
        provider = state_data["provider"]
    except Exception:
        return RedirectResponse(f"{cfg.frontend_url}/insights?tab=connections&error=invalid_state")

    with httpx.Client(timeout=20.0) as client:
        tok_res = client.post(
            "https://oauth2.googleapis.com/token",
            data={
                "code": code,
                "client_id": cfg.google_client_id,
                "client_secret": cfg.google_client_secret,
                "redirect_uri": cfg.google_redirect_uri,
                "grant_type": "authorization_code",
            },
        )
        if tok_res.status_code != 200:
            return RedirectResponse(f"{cfg.frontend_url}/insights?tab=connections&error=token_exchange_failed")
        tok_json = tok_res.json()
        access_token = tok_json.get("access_token")
        refresh_token = tok_json.get("refresh_token")
        expires_in = int(tok_json.get("expires_in", 3600))
        expires_at = (datetime.now(timezone.utc) + timedelta(seconds=expires_in)).isoformat()

        user_res = client.get(
            "https://www.googleapis.com/oauth2/v2/userinfo",
            headers={"Authorization": f"Bearer {access_token}"},
        )
        account_email = user_res.json().get("email") if user_res.status_code == 200 else None

    admin = get_supabase_admin()
    payload = {
        "org_id": org_id,
        "user_id": user_id,
        "provider": provider,
        "account_email": account_email,
        "access_token": access_token,
        "token_expires_at": expires_at,
        "status": "connected",
        "last_error": None,
    }
    if refresh_token:
        payload["refresh_token"] = refresh_token

    admin.table("external_connections").upsert(payload, on_conflict="org_id,user_id,provider").execute()
    return RedirectResponse(f"{cfg.frontend_url}/insights?tab=connections&connected={provider}")


def _refresh_access_token_if_needed(conn: dict) -> str:
    cfg = get_settings()
    admin = get_supabase_admin()
    access_token = conn.get("access_token") or ""
    exp_raw = conn.get("token_expires_at")
    if exp_raw:
        try:
            exp_dt = datetime.fromisoformat(exp_raw.replace("Z", "+00:00"))
            if exp_dt > datetime.now(timezone.utc) + timedelta(minutes=2):
                return access_token
        except ValueError:
            pass

    refresh_token = conn.get("refresh_token")
    if not refresh_token or not cfg.google_oauth_configured:
        return access_token

    with httpx.Client(timeout=15.0) as client:
        res = client.post(
            "https://oauth2.googleapis.com/token",
            data={
                "client_id": cfg.google_client_id,
                "client_secret": cfg.google_client_secret,
                "refresh_token": refresh_token,
                "grant_type": "refresh_token",
            },
        )
        if res.status_code == 200:
            data = res.json()
            new_token = data["access_token"]
            new_exp = (datetime.now(timezone.utc) + timedelta(seconds=int(data.get("expires_in", 3600)))).isoformat()
            admin.table("external_connections").update(
                {"access_token": new_token, "token_expires_at": new_exp}
            ).eq("id", conn["id"]).execute()
            return new_token
    return access_token


@router.post("/connectors/{provider}/sync")
def sync_connector(
    provider: ProviderType,
    background_tasks: BackgroundTasks,
    auth: AuthContext = Depends(get_current_user),
) -> dict:
    """Sync recent emails (Gmail) or files (Google Drive) into Echo's ingestion pipeline."""
    admin = get_supabase_admin()
    conn_res = (
        admin.table("external_connections")
        .select("*")
        .eq("org_id", auth.org_id)
        .eq("user_id", auth.user_id)
        .eq("provider", provider)
        .eq("status", "connected")
        .limit(1)
        .execute()
    )
    if not conn_res.data:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"{provider} is not connected.",
        )

    conn = conn_res.data[0]
    token = _refresh_access_token_if_needed(conn)
    headers = {"Authorization": f"Bearer {token}"}
    synced = 0
    skipped = 0

    with httpx.Client(timeout=25.0) as client:
        if provider == "gmail":
            project_id = get_or_create_project(auth.org_id, "Gmail Sync")
            list_res = client.get(
                "https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=5",
                headers=headers,
            )
            if list_res.status_code != 200:
                raise HTTPException(status_code=502, detail="Failed to fetch Gmail messages.")
            for m in list_res.json().get("messages", []):
                msg_res = client.get(
                    f"https://gmail.googleapis.com/gmail/v1/users/me/messages/{m['id']}?format=full",
                    headers=headers,
                )
                if msg_res.status_code != 200:
                    continue
                msg_json = msg_res.json()
                hdrs = {h["name"].lower(): h["value"] for h in msg_json.get("payload", {}).get("headers", [])}
                subject = hdrs.get("subject", "Gmail Thread")
                sender = hdrs.get("from", "Unknown")
                snippet = msg_json.get("snippet", "")
                body_text = f"Subject: {subject}\nFrom: {sender}\n\n{snippet}"
                raw_bytes = body_text.encode("utf-8")
                c_hash = compute_content_hash(raw_bytes)
                if admin.table("documents").select("id").eq("org_id", auth.org_id).eq("content_hash", c_hash).limit(1).execute().data:
                    skipped += 1
                    continue
                doc_row = (
                    admin.table("documents")
                    .insert(
                        {
                            "org_id": auth.org_id,
                            "project_id": project_id,
                            "uploaded_by": auth.user_id,
                            "title": subject[:180],
                            "source_type": "paste",
                            "file_size_bytes": len(raw_bytes),
                            "content_hash": c_hash,
                            "status": "queued",
                            "visibility": "organization",
                        }
                    )
                    .execute()
                    .data[0]
                )
                background_tasks.add_task(
                    process_document_pipeline,
                    document_id=str(doc_row["id"]),
                    org_id=auth.org_id,
                    user_id=auth.user_id,
                    title=subject[:180],
                    source_type="paste",
                    filename=None,
                    raw_bytes=None,
                    pasted_text=body_text,
                    project_id=project_id,
                    project_name_hint="Gmail Sync",
                    document_date_hint=None,
                    allowed_visibilities=auth.allowed_visibilities,
                )
                synced += 1
        else:
            project_id = get_or_create_project(auth.org_id, "Google Drive Sync")
            list_res = client.get(
                "https://www.googleapis.com/drive/v3/files?pageSize=5&fields=files(id,name,mimeType)",
                headers=headers,
            )
            if list_res.status_code != 200:
                raise HTTPException(status_code=502, detail="Failed to list Google Drive files.")
            for f in list_res.json().get("files", []):
                mime = f.get("mimeType", "")
                fname = f.get("name", "Drive Document")
                if mime == "application/vnd.google-apps.document":
                    dl_res = client.get(
                        f"https://www.googleapis.com/drive/v3/files/{f['id']}/export?mimeType=text/plain",
                        headers=headers,
                    )
                    ext_name = f"{fname}.txt"
                elif mime in ("application/pdf", "text/plain", "text/markdown"):
                    dl_res = client.get(
                        f"https://www.googleapis.com/drive/v3/files/{f['id']}?alt=media",
                        headers=headers,
                    )
                    ext_name = fname
                else:
                    continue
                if dl_res.status_code != 200 or not dl_res.content:
                    continue
                c_hash = compute_content_hash(dl_res.content)
                if admin.table("documents").select("id").eq("org_id", auth.org_id).eq("content_hash", c_hash).limit(1).execute().data:
                    skipped += 1
                    continue
                doc_row = (
                    admin.table("documents")
                    .insert(
                        {
                            "org_id": auth.org_id,
                            "project_id": project_id,
                            "uploaded_by": auth.user_id,
                            "title": fname[:180],
                            "source_type": "upload",
                            "file_name": ext_name,
                            "mime_type": mime,
                            "file_size_bytes": len(dl_res.content),
                            "content_hash": c_hash,
                            "status": "queued",
                            "visibility": "organization",
                        }
                    )
                    .execute()
                    .data[0]
                )
                background_tasks.add_task(
                    process_document_pipeline,
                    document_id=str(doc_row["id"]),
                    org_id=auth.org_id,
                    user_id=auth.user_id,
                    title=fname[:180],
                    source_type="upload",
                    filename=ext_name,
                    raw_bytes=dl_res.content,
                    pasted_text=None,
                    project_id=project_id,
                    project_name_hint="Google Drive Sync",
                    document_date_hint=None,
                    allowed_visibilities=auth.allowed_visibilities,
                )
                synced += 1

    admin.table("external_connections").update(
        {"last_synced_at": datetime.now(timezone.utc).isoformat(), "last_error": None}
    ).eq("id", conn["id"]).execute()
    return {"synced_count": synced, "skipped_duplicates": skipped}


@router.delete("/connectors/{provider}", status_code=status.HTTP_204_NO_CONTENT)
def disconnect_connector(
    provider: ProviderType,
    auth: AuthContext = Depends(get_current_user),
) -> None:
    admin = get_supabase_admin()
    admin.table("external_connections").update(
        {"status": "disconnected", "access_token": None, "refresh_token": None}
    ).eq("org_id", auth.org_id).eq("user_id", auth.user_id).eq("provider", provider).execute()
