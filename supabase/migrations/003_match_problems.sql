-- Filtered cosine similarity search across historical problems
create or replace function public.match_problems(
  query_embedding vector(768),
  match_org_id uuid,
  match_count int default 6,
  allowed_visibilities text[] default array['organization'],
  exclude_document_id uuid default null
)
returns table (
  id uuid,
  document_id uuid,
  document_title text,
  project_id uuid,
  project_name text,
  description text,
  symptoms text,
  root_cause text,
  solution text,
  status text,
  source_label text,
  document_date date,
  similarity double precision
)
language sql
stable
as $$
  select
    pr.id,
    pr.document_id,
    d.title as document_title,
    pr.project_id,
    p.name as project_name,
    pr.description,
    pr.symptoms,
    pr.root_cause,
    pr.solution,
    pr.status,
    pr.source_label,
    d.document_date,
    1 - (pr.embedding <=> query_embedding) as similarity
  from public.problems pr
  join public.documents d on d.id = pr.document_id
  left join public.projects p on p.id = pr.project_id
  where pr.org_id = match_org_id
    and pr.embedding is not null
    and d.status = 'ready'
    and d.visibility = any(allowed_visibilities)
    and (exclude_document_id is null or pr.document_id <> exclude_document_id)
  order by pr.embedding <=> query_embedding asc
  limit match_count;
$$;
