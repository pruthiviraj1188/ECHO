"""Supabase JWT verification and organization/role authorization."""

from dataclasses import dataclass
from functools import lru_cache
import logging
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt

from app.core.config import get_settings
from app.core.supabase_client import get_supabase_admin

logger = logging.getLogger("echo.auth")
bearer_scheme = HTTPBearer(auto_error=False)


@lru_cache(maxsize=1)
def _get_jwks_client() -> jwt.PyJWKClient | None:
    settings = get_settings()
    if not settings.supabase_url:
        return None
    jwks_url = f"{settings.supabase_url.rstrip('/')}/auth/v1/.well-known/jwks.json"
    return jwt.PyJWKClient(jwks_url, cache_keys=True, lifespan=3600)


@dataclass(frozen=True)
class AuthContext:
    user_id: str
    org_id: str
    role: str  # "admin" | "member"
    email: str
    display_name: str

    @property
    def allowed_visibilities(self) -> list[str]:
        if self.role == "admin":
            return ["organization", "admins_only"]
        return ["organization"]


def _decode_user_id_from_token(token: str) -> tuple[str, str]:
    """Verify Supabase JWT (HS256 secret, cached JWKS, or Auth API fallback) and return (user_id, email)."""
    settings = get_settings()
    if settings.supabase_jwt_secret:
        try:
            payload = jwt.decode(
                token,
                settings.supabase_jwt_secret,
                algorithms=["HS256"],
                audience="authenticated",
            )
            sub = payload.get("sub")
            if sub:
                return str(sub), str(payload.get("email") or "")
        except jwt.PyJWTError as exc:
            logger.debug("HS256 JWT verification failed: %s", exc)

    jwks_client = _get_jwks_client()
    if jwks_client is not None:
        try:
            signing_key = jwks_client.get_signing_key_from_jwt(token)
            payload = jwt.decode(
                token,
                signing_key.key,
                algorithms=["ES256", "RS256"],
                audience="authenticated",
            )
            sub = payload.get("sub")
            if sub:
                return str(sub), str(payload.get("email") or "")
        except Exception as exc:
            logger.debug("JWKS JWT verification failed, falling back to Supabase Auth API: %s", exc)

    admin = get_supabase_admin()
    if admin is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase is not configured on the server.",
        )
    try:
        user_resp = admin.auth.get_user(token)
        user = getattr(user_resp, "user", None)
        if user is None:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid session token.")
        return str(user.id), str(getattr(user, "email", "") or "")
    except HTTPException:
        raise
    except Exception as exc:
        logger.warning("Token verification failed: %s", exc)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token.")


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> AuthContext:
    """FastAPI dependency that verifies JWT and resolves org membership + role."""
    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )

    user_id, email = _decode_user_id_from_token(credentials.credentials)
    admin = get_supabase_admin()
    if admin is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase is not configured on the server.",
        )

    res = (
        admin.table("memberships")
        .select("org_id, role, display_name, email")
        .eq("user_id", user_id)
        .limit(1)
        .execute()
    )
    if not res.data:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User does not belong to an organization. Run seed or contact an admin.",
        )

    row = res.data[0]
    return AuthContext(
        user_id=user_id,
        org_id=str(row["org_id"]),
        role=str(row["role"]),
        email=str(row.get("email") or email),
        display_name=str(row.get("display_name") or email or "Member"),
    )
