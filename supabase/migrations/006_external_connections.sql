-- Additive migration: External data source connections (Gmail & Google Drive)

create table if not exists public.external_connections (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null,
  provider text not null check (provider in ('gmail', 'google_drive')),
  account_email text,
  access_token text,
  refresh_token text,
  token_expires_at timestamptz,
  status text not null default 'connected' check (status in ('connected', 'disconnected', 'error')),
  last_synced_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  unique (org_id, user_id, provider)
);

create index if not exists idx_ext_conn_org_user on public.external_connections(org_id, user_id);

alter table public.external_connections enable row level security;

create policy "Users can view their own external connections"
  on public.external_connections for select
  using (public.is_org_member(org_id) and user_id = auth.uid());

grant all privileges on public.external_connections to postgres, service_role;
grant select on public.external_connections to authenticated;
