"""Seed script for Project Echo: creates demo organization, demo admin user, and demo member user.

Usage:
  cd backend && .venv/bin/python ../supabase/seed.py
"""

import os
import sys
from pathlib import Path

from dotenv import load_dotenv
from supabase import create_client

BACKEND_ENV = Path(__file__).resolve().parent.parent / "backend" / ".env"
if BACKEND_ENV.exists():
    load_dotenv(BACKEND_ENV)
else:
    load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL", "")
SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")

DEMO_ORG_NAME = os.getenv("DEMO_ORG_NAME", "Acme Engineering (Demo)")
DEMO_ORG_SLUG = os.getenv("DEMO_ORG_SLUG", "acme-demo")

DEMO_ADMIN_EMAIL = os.getenv("DEMO_EMAIL", "demo@echo.local")
DEMO_ADMIN_PASSWORD = os.getenv("DEMO_PASSWORD", "EchoDemo2026!")

DEMO_MEMBER_EMAIL = os.getenv("DEMO_MEMBER_EMAIL", "member@echo.local")
DEMO_MEMBER_PASSWORD = os.getenv("DEMO_MEMBER_PASSWORD", "EchoMember2026!")


def ensure_auth_user(client, email: str, password: str, display_name: str) -> str:
    """Find or create a Supabase Auth user and return its UUID."""
    users_resp = client.auth.admin.list_users()
    users = getattr(users_resp, "users", users_resp) or []
    for u in users:
        if getattr(u, "email", None) == email:
            return str(u.id)

    created = client.auth.admin.create_user(
        {
            "email": email,
            "password": password,
            "email_confirm": True,
            "user_metadata": {"display_name": display_name},
        }
    )
    user = getattr(created, "user", created)
    return str(user.id)


def main() -> None:
    if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
        print("Error: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.", file=sys.stderr)
        sys.exit(1)

    client = create_client(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

    # 1. Upsert organization
    existing_org = (
        client.table("organizations").select("id").eq("slug", DEMO_ORG_SLUG).execute()
    )
    if existing_org.data:
        org_id = existing_org.data[0]["id"]
    else:
        org_res = (
            client.table("organizations")
            .insert({"name": DEMO_ORG_NAME, "slug": DEMO_ORG_SLUG})
            .execute()
        )
        org_id = org_res.data[0]["id"]

    # 2. Ensure demo admin & member users
    admin_id = ensure_auth_user(client, DEMO_ADMIN_EMAIL, DEMO_ADMIN_PASSWORD, "Demo Admin")
    member_id = ensure_auth_user(client, DEMO_MEMBER_EMAIL, DEMO_MEMBER_PASSWORD, "Demo Member")

    # 3. Upsert memberships
    for user_id, role, name, email in [
        (admin_id, "admin", "Demo Admin", DEMO_ADMIN_EMAIL),
        (member_id, "member", "Demo Member", DEMO_MEMBER_EMAIL),
    ]:
        client.table("memberships").upsert(
            {
                "org_id": org_id,
                "user_id": user_id,
                "role": role,
                "display_name": name,
                "email": email,
            },
            on_conflict="org_id,user_id",
        ).execute()

    print("Seed complete!")
    print(f"  Organization: {DEMO_ORG_NAME} ({org_id})")
    print(f"  Demo Admin  : {DEMO_ADMIN_EMAIL} / {DEMO_ADMIN_PASSWORD}")
    print(f"  Demo Member : {DEMO_MEMBER_EMAIL} / {DEMO_MEMBER_PASSWORD}")


if __name__ == "__main__":
    main()
