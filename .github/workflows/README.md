# Portfolio search indexing

The production build command is `npm run build`. Its postbuild step reads the prerendered homepage and static case studies, then atomically writes the manifest used by that deployment. The chat function traces that file. A preview or rollback serves its own manifest even when the database contains a different digest.

GitHub Actions rebuilds from current main after content or code pushes, a successful production deployment status, the reusable workflow call from Sports Edge sync, a daily reconciliation run, or manual dispatch. The upstream workflow calls indexing explicitly because its bot push does not trigger another push workflow. A failed run can be retried from Actions. A non-fast-forward artifact push fails before database publication. The next run checks out current main.

## Publication sources

- Homepage profile, contact, selected work and project cards. Card wrappers use `id` and `data-rag-card` with a `data-rag-description` child. The playable Mancala depth is read from its implementation.
- Statically published `/projects/<slug>/` pages, their section text, links, and tables. The client-rendered changelog uses the same published JSON and display limit as the case study. Dynamic telemetry panels stay with the live tools.
- Markdown and text in the curated docs directories and named warehouse references. Sports Edge sync contributes upstream run provenance and its dashboard link. Live event, sample and odds values belong to the serving APIs.
- Text, Markdown and text-bearing PDF uploads under `public/docs/`. A scanned image needs a text layer for content search. Other assets and repository implementation files are outside the corpus.

## Runtime and credentials

Actions uses the existing Vertex service account (`GCP_SERVICE_ACCOUNT_JSON_BASE64` or `GCP_SERVICE_ACCOUNT_JSON`) and `VERTEX_AI_PROJECT` or `GCP_PROJECT_ID`. Set `VERTEX_AI_EMBEDDING_MODEL` and optional `RAG_EMBEDDING_REVISION` consistently in Actions and the deployment. Bump the revision on a new main commit to invalidate vectors if a model identifier is reused. CI needs contents write access to persist real vectors. The runtime can immediately search new text while vectors are pending.

For database rollout, apply both portfolio document migrations, configure the service-role secrets for the same Supabase project, then enable the Actions variable `RAG_SEARCH_BACKEND=postgres`. Dispatch the workflow, verify publication and matching retrieval, then enable the server variable. The publisher orders snapshots by first-parent commit count on main, which assumes ordinary fast-forward branch history. Recover a reverted release with a new revert commit. A deployment from unpublished sources still has its bundled index.

Run `npm run build`, `npm run test:rag`, `npm run test:chatbot` and `npm run eval:retrieval -- --lexical` for local verification. The ingestion fixtures exercise create, edit, delete, reuse, retry, transaction failure, stale publication and mismatched deployment recovery with local Postgres/pgvector and deterministic vectors.
