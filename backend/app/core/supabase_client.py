"""Supabase client helper using the privileged service role key."""

from functools import lru_cache
from supabase import Client, create_client
from app.core.config import get_settings


@lru_cache(maxsize=1)
def get_supabase_admin() -> Client | None:
    """Return a singleton Supabase admin client, or None if not configured."""
    settings = get_settings()
    if not settings.supabase_configured:
        return None
    return create_client(settings.supabase_url, settings.supabase_service_role_key)


def check_db_connectivity() -> tuple[bool, str | None]:
    """Check whether Supabase Postgres is reachable via a lightweight query."""
    client = get_supabase_admin()
    if client is None:
        return False, "Supabase credentials not configured"
    try:
        client.table("organizations").select("id").limit(1).execute()
        return True, None
    except Exception as exc:
        return False, str(exc)
