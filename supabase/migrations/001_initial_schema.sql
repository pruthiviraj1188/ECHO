-- Project Echo: Initial Schema, pgvector Indexes, RLS Policies, and match_chunks RPC
-- Embedding dimension is fixed at 768 (matching gemini-embedding-001 with output_dimensionality=768).

create extension if not exists pgcrypto;
create extension if not exists vector;

-- 1. Organizations & Memberships
create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.memberships (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null,
  role text not null default 'member' check (role in ('admin', 'member')),
  display_name text,
  email text,
  created_at timestamptz not null default now(),
  unique (org_id, user_id)
);

-- 2. Projects
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  description text,
  created_at timestamptz not null default now(),
  unique (org_id, name)
);

-- 3. Documents
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  uploaded_by uuid,
  title text not null,
  source_type text not null default 'upload' check (source_type in ('upload', 'paste')),
  file_name text,
  mime_type text,
  file_size_bytes bigint,
  content_hash text not null,
  storage_path text,
  status text not null default 'queued' check (status in ('queued', 'reading', 'indexing', 'analyzing', 'ready', 'failed')),
  error_message text,
  visibility text not null default 'organization' check (visibility in ('organization', 'admins_only')),
  document_date date,
  summary text,
  page_count int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. Document Chunks (pgvector 768-d)
create table if not exists public.document_chunks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  chunk_index int not null,
  page_label text not null,
  section_title text,
  text text not null,
  token_count int not null default 0,
  embedding vector(768) not null,
  metadata jsonb not null default '{}'::jsonb,
  document_date date,
  created_at timestamptz not null default now()
);

-- 5. Structured Memory: Decisions, Problems, Historical Events, Facts
create table if not exists public.decisions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  decision_text text not null,
  rationale text,
  decision_date date,
  people text[] not null default '{}',
  source_label text,
  status text not null default 'active' check (status in ('active', 'superseded')),
  superseded_by uuid references public.decisions(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.problems (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  description text not null,
  symptoms text,
  root_cause text,
  solution text,
  status text not null default 'open' check (status in ('open', 'resolved', 'mitigated')),
  source_label text,
  embedding vector(768),
  created_at timestamptz not null default now()
);

create table if not exists public.historical_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  event_description text not null,
  event_date date,
  source_label text,
  created_at timestamptz not null default now()
);

create table if not exists public.facts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  subject text not null,
  predicate text not null,
  object_value text not null,
  statement text not null,
  fact_date date,
  source_label text,
  status text not null default 'active' check (status in ('active', 'outdated')),
  created_at timestamptz not null default now()
);

-- 6. Knowledge Entities & Relationships (Connections Graph)
create table if not exists public.knowledge_entities (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  name text not null,
  entity_type text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.knowledge_relationships (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  source_entity_id uuid not null references public.knowledge_entities(id) on delete cascade,
  target_entity_id uuid not null references public.knowledge_entities(id) on delete cascade,
  relationship_type text not null,
  source_label text,
  created_at timestamptz not null default now()
);

-- 7. Forgotten Knowledge Discoveries
create table if not exists public.discoveries (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  current_document_id uuid references public.documents(id) on delete cascade,
  current_problem_id uuid references public.problems(id) on delete cascade,
  current_issue_text text not null,
  current_source_label text,
  historical_document_id uuid not null references public.documents(id) on delete cascade,
  historical_problem_id uuid references public.problems(id) on delete set null,
  historical_issue_text text not null,
  historical_solution_text text not null,
  historical_source_label text,
  relevance_score double precision not null,
  relevance_label text not null default 'Medium' check (relevance_label in ('High', 'Medium')),
  explanation text not null,
  differences text not null,
  status text not null default 'new' check (status in ('new', 'reviewed', 'dismissed')),
  feedback text check (feedback in ('useful', 'not_relevant')),
  created_at timestamptz not null default now()
);

-- 8. Document Conflicts
create table if not exists public.document_conflicts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  older_fact_id uuid not null references public.facts(id) on delete cascade,
  newer_fact_id uuid not null references public.facts(id) on delete cascade,
  older_document_id uuid not null references public.documents(id) on delete cascade,
  newer_document_id uuid not null references public.documents(id) on delete cascade,
  older_statement text not null,
  newer_statement text not null,
  older_date date,
  newer_date date,
  older_source_label text,
  newer_source_label text,
  conflict_summary text not null,
  status text not null default 'open' check (status in ('open', 'resolved')),
  created_at timestamptz not null default now()
);

-- 9. Conversations & Messages
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null,
  title text not null default 'New conversation',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  interpretation text,
  citations jsonb not null default '[]'::jsonb,
  restricted_count int not null default 0,
  created_at timestamptz not null default now()
);

-- 10. Activity Log & Unanswered Questions (Information Gaps)
create table if not exists public.activity_log (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  summary text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.unanswered_questions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid,
  conversation_id uuid references public.conversations(id) on delete set null,
  question text not null,
  top_similarity double precision,
  reason text,
  created_at timestamptz not null default now()
);

-- Indexes
create index if not exists idx_memberships_user on public.memberships(user_id);
create index if not exists idx_documents_org_date on public.documents(org_id, document_date desc, created_at desc);
create index if not exists idx_documents_hash on public.documents(org_id, content_hash);
create index if not exists idx_chunks_org_doc on public.document_chunks(org_id, document_id);
create index if not exists idx_chunks_project on public.document_chunks(project_id);
create index if not exists idx_chunks_embedding_hnsw
  on public.document_chunks using hnsw (embedding vector_cosine_ops);

create index if not exists idx_problems_org_doc on public.problems(org_id, document_id);
create index if not exists idx_problems_embedding_hnsw
  on public.problems using hnsw (embedding vector_cosine_ops);

create index if not exists idx_decisions_org_date on public.decisions(org_id, decision_date desc);
create index if not exists idx_events_org_date on public.historical_events(org_id, event_date desc);
create index if not exists idx_facts_org_subj on public.facts(org_id, subject, predicate);
create index if not exists idx_discoveries_org_status on public.discoveries(org_id, status, created_at desc);
create index if not exists idx_conflicts_org on public.document_conflicts(org_id, created_at desc);
create index if not exists idx_conversations_org_user on public.conversations(org_id, user_id, updated_at desc);
create index if not exists idx_messages_conv on public.messages(conversation_id, created_at asc);
create index if not exists idx_activity_org on public.activity_log(org_id, created_at desc);
create index if not exists idx_unanswered_org on public.unanswered_questions(org_id, created_at desc);

-- Row Level Security (second layer; backend also enforces org_id & role)
alter table public.organizations enable row level security;
alter table public.memberships enable row level security;
alter table public.projects enable row level security;
alter table public.documents enable row level security;
alter table public.document_chunks enable row level security;
alter table public.decisions enable row level security;
alter table public.problems enable row level security;
alter table public.historical_events enable row level security;
alter table public.facts enable row level security;
alter table public.knowledge_entities enable row level security;
alter table public.knowledge_relationships enable row level security;
alter table public.discoveries enable row level security;
alter table public.document_conflicts enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.activity_log enable row level security;
alter table public.unanswered_questions enable row level security;

create or replace function public.is_org_member(target_org_id uuid)
returns boolean
language sql
stable
security definer
as $$
  select exists (
    select 1
    from public.memberships m
    where m.org_id = target_org_id
      and m.user_id = auth.uid()
  );
$$;

create policy "Members can view their organizations"
  on public.organizations for select
  using (public.is_org_member(id));

create policy "Users can view their own memberships"
  on public.memberships for select
  using (user_id = auth.uid());

create policy "Org members can read projects"
  on public.projects for select
  using (public.is_org_member(org_id));

create policy "Org members can read permitted documents"
  on public.documents for select
  using (
    public.is_org_member(org_id)
    and (
      visibility = 'organization'
      or exists (
        select 1 from public.memberships m
        where m.org_id = documents.org_id
          and m.user_id = auth.uid()
          and m.role = 'admin'
      )
    )
  );

create policy "Org members can read chunks of permitted documents"
  on public.document_chunks for select
  using (
    public.is_org_member(org_id)
    and exists (
      select 1 from public.documents d
      where d.id = document_chunks.document_id
        and (
          d.visibility = 'organization'
          or exists (
            select 1 from public.memberships m
            where m.org_id = d.org_id
              and m.user_id = auth.uid()
              and m.role = 'admin'
          )
        )
    )
  );

create policy "Org members can read decisions"
  on public.decisions for select using (public.is_org_member(org_id));
create policy "Org members can read problems"
  on public.problems for select using (public.is_org_member(org_id));
create policy "Org members can read events"
  on public.historical_events for select using (public.is_org_member(org_id));
create policy "Org members can read facts"
  on public.facts for select using (public.is_org_member(org_id));
create policy "Org members can read entities"
  on public.knowledge_entities for select using (public.is_org_member(org_id));
create policy "Org members can read relationships"
  on public.knowledge_relationships for select using (public.is_org_member(org_id));
create policy "Org members can read discoveries"
  on public.discoveries for select using (public.is_org_member(org_id));
create policy "Org members can read conflicts"
  on public.document_conflicts for select using (public.is_org_member(org_id));
create policy "Users can read their conversations"
  on public.conversations for select using (public.is_org_member(org_id) and user_id = auth.uid());
create policy "Users can read messages in their conversations"
  on public.messages for select using (public.is_org_member(org_id));
create policy "Org members can read activity"
  on public.activity_log for select using (public.is_org_member(org_id));
create policy "Org members can read unanswered questions"
  on public.unanswered_questions for select using (public.is_org_member(org_id));

-- Filtered cosine similarity search function
create or replace function public.match_chunks(
  query_embedding vector(768),
  match_org_id uuid,
  match_count int default 8,
  allowed_visibilities text[] default array['organization'],
  filter_project_id uuid default null,
  exclude_document_id uuid default null
)
returns table (
  id uuid,
  document_id uuid,
  document_title text,
  project_id uuid,
  project_name text,
  page_label text,
  section_title text,
  text text,
  visibility text,
  document_date date,
  similarity double precision
)
language sql
stable
as $$
  select
    dc.id,
    dc.document_id,
    d.title as document_title,
    dc.project_id,
    p.name as project_name,
    dc.page_label,
    dc.section_title,
    dc.text,
    d.visibility,
    coalesce(dc.document_date, d.document_date) as document_date,
    1 - (dc.embedding <=> query_embedding) as similarity
  from public.document_chunks dc
  join public.documents d on d.id = dc.document_id
  left join public.projects p on p.id = dc.project_id
  where dc.org_id = match_org_id
    and d.status = 'ready'
    and d.visibility = any(allowed_visibilities)
    and (filter_project_id is null or dc.project_id = filter_project_id)
    and (exclude_document_id is null or dc.document_id <> exclude_document_id)
  order by dc.embedding <=> query_embedding asc
  limit match_count;
$$;
