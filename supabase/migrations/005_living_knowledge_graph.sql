-- Additive migration: Living Knowledge Graph (Relationship Intelligence)

-- 1. Extend knowledge_entities
alter table public.knowledge_entities
  alter column document_id drop not null,
  add column if not exists canonical_name text,
  add column if not exists aliases text[] not null default '{}',
  add column if not exists description text,
  add column if not exists attributes jsonb not null default '{}'::jsonb,
  add column if not exists first_seen_at timestamptz not null default now(),
  add column if not exists last_seen_at timestamptz not null default now(),
  add column if not exists document_date date,
  add column if not exists embedding vector(768),
  add column if not exists status text not null default 'active',
  add column if not exists merged_into uuid references public.knowledge_entities(id) on delete set null;

update public.knowledge_entities
set canonical_name = name
where canonical_name is null;

-- 2. Extend knowledge_relationships
alter table public.knowledge_relationships
  alter column document_id drop not null,
  add column if not exists origin text not null default 'extracted',
  add column if not exists confidence double precision not null default 0.9,
  add column if not exists explanation text,
  add column if not exists status text not null default 'active',
  add column if not exists valid_from date,
  add column if not exists valid_to date,
  add column if not exists superseded_by uuid references public.knowledge_relationships(id) on delete set null,
  add column if not exists evidence jsonb not null default '[]'::jsonb,
  add column if not exists created_from_document_id uuid references public.documents(id) on delete set null,
  add column if not exists feedback text;

-- 3. Create entity_mentions
create table if not exists public.entity_mentions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  entity_id uuid not null references public.knowledge_entities(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  chunk_id uuid references public.document_chunks(id) on delete set null,
  page_label text,
  surface_form text not null,
  created_at timestamptz not null default now()
);

-- 4. Create entity_merge_candidates
create table if not exists public.entity_merge_candidates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  entity_a uuid not null references public.knowledge_entities(id) on delete cascade,
  entity_b uuid not null references public.knowledge_entities(id) on delete cascade,
  similarity double precision not null,
  reason text,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'rejected')),
  created_at timestamptz not null default now()
);

-- 5. Indexes
create index if not exists idx_entities_org_type on public.knowledge_entities(org_id, entity_type);
create index if not exists idx_entities_org_canonical on public.knowledge_entities(org_id, canonical_name);
create index if not exists idx_entities_embedding_hnsw
  on public.knowledge_entities using hnsw (embedding vector_cosine_ops);

create index if not exists idx_rel_source on public.knowledge_relationships(source_entity_id);
create index if not exists idx_rel_target on public.knowledge_relationships(target_entity_id);
create index if not exists idx_rel_type_status on public.knowledge_relationships(relationship_type, status);
create unique index if not exists idx_rel_unique_active
  on public.knowledge_relationships(org_id, source_entity_id, target_entity_id, relationship_type)
  where status = 'active';

create index if not exists idx_mentions_org_entity on public.entity_mentions(org_id, entity_id);
create index if not exists idx_mentions_doc on public.entity_mentions(document_id);
create index if not exists idx_merge_candidates_org_status on public.entity_merge_candidates(org_id, status);

-- 6. RLS & Grants
alter table public.entity_mentions enable row level security;
alter table public.entity_merge_candidates enable row level security;

create policy "Org members can read entity mentions"
  on public.entity_mentions for select using (public.is_org_member(org_id));

create policy "Org members can read merge candidates"
  on public.entity_merge_candidates for select using (public.is_org_member(org_id));

grant all privileges on public.entity_mentions to postgres, service_role;
grant all privileges on public.entity_merge_candidates to postgres, service_role;
grant select on public.entity_mentions to authenticated;
grant select on public.entity_merge_candidates to authenticated;

-- 7. Vector similarity search across knowledge_entities
create or replace function public.match_entities(
  query_embedding vector(768),
  match_org_id uuid,
  match_entity_type text default null,
  match_count int default 6
)
returns table (
  id uuid,
  entity_type text,
  canonical_name text,
  aliases text[],
  description text,
  document_date date,
  similarity double precision
)
language sql
stable
as $$
  select
    ke.id,
    ke.entity_type,
    coalesce(ke.canonical_name, ke.name) as canonical_name,
    ke.aliases,
    ke.description,
    ke.document_date,
    1 - (ke.embedding <=> query_embedding) as similarity
  from public.knowledge_entities ke
  where ke.org_id = match_org_id
    and ke.status = 'active'
    and ke.merged_into is null
    and ke.embedding is not null
    and (match_entity_type is null or ke.entity_type = match_entity_type)
  order by ke.embedding <=> query_embedding asc
  limit match_count;
$$;

grant execute on function public.match_entities(vector(768), uuid, text, int) to postgres, authenticated, service_role;
