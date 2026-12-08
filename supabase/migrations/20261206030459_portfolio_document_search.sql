create schema if not exists extensions;
create extension if not exists vector with schema extensions;
set local search_path = pg_catalog, extensions, public;

create table if not exists public.portfolio_doc_chunks (
  id text primary key,
  source text not null,
  title text not null,
  section integer not null,
  part integer not null,
  scopes text[] not null,
  content text not null,
  content_hash text not null,
  model text not null,
  embedding vector(768) not null,
  terms tsvector generated always as (
    setweight(to_tsvector('english', title), 'A') ||
    setweight(to_tsvector('english', content), 'B')
  ) stored,
  unique (source, section, part)
);

create index if not exists portfolio_doc_terms on public.portfolio_doc_chunks using gin (terms);
alter table public.portfolio_doc_chunks enable row level security;
revoke all on public.portfolio_doc_chunks from public, anon, authenticated;
grant select, insert, update, delete on public.portfolio_doc_chunks to service_role;

-- Publish the whole corpus in one transaction. Readers see one complete version.
create or replace function public.replace_portfolio_docs(passages jsonb, embedding_model text)
returns integer language plpgsql security invoker set search_path = pg_catalog, extensions, public as $$
declare
  count_rows integer;
begin
  if jsonb_array_length(passages) is null or jsonb_array_length(passages) = 0 or nullif(embedding_model, '') is null then
    raise exception 'A populated index and embedding model are required';
  end if;
  lock table public.portfolio_doc_chunks in share row exclusive mode;
  insert into public.portfolio_doc_chunks as saved
    (id, source, title, section, part, scopes, content, content_hash, model, embedding)
  select p.id, p.source, p.title, p.section, p.part, p.scopes, p.content, p."contentHash", embedding_model, p.embedding
  from jsonb_to_recordset(passages) as p(id text, source text, title text, section integer, part integer,
    scopes text[], content text, "contentHash" text, embedding vector(768))
  on conflict (id) do update set title = excluded.title, scopes = excluded.scopes, content = excluded.content,
    content_hash = excluded.content_hash, model = excluded.model, embedding = excluded.embedding
  where (saved.content_hash, saved.model, saved.title, saved.scopes) is distinct from
        (excluded.content_hash, excluded.model, excluded.title, excluded.scopes);
  delete from public.portfolio_doc_chunks c where not exists (
    select 1 from jsonb_array_elements(passages) p where p->>'id' = c.id
  );
  select count(*) into count_rows from public.portfolio_doc_chunks;
  return count_rows;
end;
$$;

-- Both ranks use the same scoped corpus. The application fuses the candidates
-- and applies the same portfolio-specific ranking rules as the offline path.
create or replace function public.search_portfolio_docs(
  search_terms text[], query_vector vector(768), embedding_model text, project_scope text, candidate_count integer
) returns table (id text, source text, title text, content text, part integer, following text,
                 lexical_rank bigint, semantic_rank bigint)
language sql stable security invoker set search_path = pg_catalog, extensions, public as $$
  with query as (
    select to_tsquery('english', coalesce(string_agg(quote_literal(term), ' | '), '')) q
    from unnest(search_terms) term where term ~ '^[[:alnum:]_]+$'
  ), lexical as (
    select c.id, row_number() over (order by ts_rank_cd(c.terms, q) desc, c.id) r
    from public.portfolio_doc_chunks c cross join query
    where project_scope = any(c.scopes) and c.terms @@ q
      and (cardinality(search_terms) < 3 or (
        select count(*) from unnest(search_terms) term
        where c.terms @@ plainto_tsquery('english', term)
      ) >= 2 or exists (
        select 1 from unnest(search_terms) term
        where position('_' in term) > 0 and position(term in lower(c.content)) > 0
      ))
    order by r limit least(greatest(candidate_count, 1), 80)
  ), semantic as (
    select c.id, row_number() over (order by c.embedding <=> query_vector, c.id) r
    from public.portfolio_doc_chunks c
    where project_scope = any(c.scopes) and c.model = embedding_model and query_vector is not null
      and (c.embedding <=> query_vector) < 0.45
    order by r limit least(greatest(candidate_count, 1), 80)
  )
  select c.id, c.source, c.title, c.content, c.part, n.content, l.r, s.r
  from lexical l full join semantic s using (id)
  join public.portfolio_doc_chunks c on c.id = coalesce(l.id, s.id)
  left join public.portfolio_doc_chunks n on n.source = c.source and n.section = c.section
    and n.part = c.part + 1 and project_scope = any(n.scopes)
$$;

revoke all on function public.replace_portfolio_docs(jsonb, text),
  public.search_portfolio_docs(text[], vector, text, text, integer) from public, anon, authenticated;
grant execute on function public.replace_portfolio_docs(jsonb, text),
  public.search_portfolio_docs(text[], vector, text, text, integer) to service_role;
