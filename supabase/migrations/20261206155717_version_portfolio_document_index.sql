set local search_path = pg_catalog, extensions, public;
create schema if not exists portfolio_index;
revoke all on schema portfolio_index from public, anon, authenticated;
grant usage on schema portfolio_index to service_role;

-- The unversioned operations must no longer be accessible as Data API RPCs.
alter function public.replace_portfolio_docs(jsonb, text) set schema portfolio_index;
alter function public.search_portfolio_docs(text[], vector, text, text, integer) set schema portfolio_index;

create table portfolio_index.publication (
  singleton boolean primary key default true check (singleton),
  generation bigint not null,
  digest text not null,
  embedding_model text not null
);
grant select, insert, update on portfolio_index.publication to service_role;

create function public.publish_portfolio_docs(passages jsonb, embedding_model text, corpus_digest text, generation bigint)
returns integer language plpgsql security invoker set search_path = pg_catalog as $$
declare
  previous portfolio_index.publication%rowtype;
  total integer;
begin
  if corpus_digest is null or corpus_digest !~ '^[0-9a-f]{64}$' or generation is null or generation < 1 then
    raise exception 'Invalid publication version';
  end if;
  lock table portfolio_index.publication in share row exclusive mode;
  select * into previous from portfolio_index.publication;
  if previous.generation > generation or (previous.generation = generation and
      (previous.digest, previous.embedding_model) is distinct from (corpus_digest, embedding_model)) then
    raise exception 'Superseded or conflicting index publication';
  end if;
  total := portfolio_index.replace_portfolio_docs(passages, embedding_model);
  insert into portfolio_index.publication values (true, generation, corpus_digest, embedding_model)
    on conflict (singleton) do update set generation = excluded.generation,
    digest = excluded.digest, embedding_model = excluded.embedding_model;
  return total;
end;
$$;

-- STABLE keeps the version check and candidate reads on the same query snapshot.
create function public.search_published_portfolio_docs(
  search_terms text[], query_vector vector(768), embedding_model text, project_scope text,
  candidate_count integer, expected_digest text
) returns table (id text, source text, title text, content text, part integer, following text,
                 lexical_rank bigint, semantic_rank bigint)
language plpgsql stable security invoker set search_path = pg_catalog, extensions as $$
begin
  if not exists (select 1 from portfolio_index.publication p where p.digest = expected_digest) then
    raise exception 'Requested site revision is not indexed';
  end if;
  return query select * from portfolio_index.search_portfolio_docs(
    search_terms, query_vector, embedding_model, project_scope, candidate_count);
end;
$$;

revoke all on function public.publish_portfolio_docs(jsonb, text, text, bigint),
  public.search_published_portfolio_docs(text[], vector, text, text, integer, text) from public, anon, authenticated;
grant execute on function public.publish_portfolio_docs(jsonb, text, text, bigint),
  public.search_published_portfolio_docs(text[], vector, text, text, integer, text) to service_role;
