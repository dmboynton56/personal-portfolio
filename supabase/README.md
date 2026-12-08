# Sports Edge Supabase Setup

This folder keeps the SQL migrations that provision the `games`, `odds_snapshots`, `model_predictions`, `features`, `model_runs`, and `games_today_enriched` view for Sports Edge, plus LLM Advisor telemetry tables.

## Prerequisites
- A Supabase project (or self-hosted Postgres 15+).
- Supabase CLI installed locally (`npm i -g supabase` or `brew install supabase/tap/supabase`).
- The following secrets available for the Next.js server runtime (never expose them to the browser):
  - `SUPABASE_URL`
  - `SUPABASE_SERVICE_ROLE_KEY`
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_ANON_KEY`

## Apply the schema
1. Authenticate the CLI:
   ```bash
   supabase login
   ```
2. Link the CLI to your project (only once):
   ```bash
   supabase link --project-ref <your-ref>
   ```
3. Push the migrations in this folder:
   ```bash
   supabase db push --file supabase/migrations/001_sports_edge_schema.sql
   supabase db push --file supabase/migrations/002_add_week_column.sql
   supabase db push --file supabase/migrations/004_add_actual_scores.sql
   supabase db push --file supabase/migrations/005_llm_advisor_telemetry.sql
   supabase db push --file supabase/migrations/007_llm_advisor_order_events.sql
   supabase db push --file supabase/migrations/008_add_mlb_serving_columns.sql
   supabase db push --file supabase/migrations/009_world_cup_serving_tables.sql
   ```
   Migration `008` (MLB league constraint + probable pitcher columns) was applied to production on 2026-05-25.
4. Confirm the view returns rows:
   ```bash
   supabase db query 'select * from games_today_enriched limit 5;'
   supabase db query 'select * from world_cup_matches_enriched limit 5;'
   ```

## Local development
If you run `supabase start`, the same migration file can be applied against the local dockerized Postgres instance. Update your `.env.local` with the local URL + service key so `/api/sports-edges` queries the dev database.


### Odds API hydration

Odds ingestion now runs in the `sports-edge` repository (`data-core/scripts/sync_odds.py` inside `daily-refresh.yml`). This portfolio project no longer exposes a writer endpoint for odds updates.

### Sports Edge serving API

The portfolio serves Sports Edge data through `GET /api/sports-edges`. That route reads Supabase `games` and `model_predictions` and returns a cacheable payload for the project page. Sports Edge writes for `games`, `odds_snapshots`, `model_predictions`, and final scores are owned by the `sports-edge` repository workflows. MLB rows are probability-only and use nullable `home_probable_pitcher` / `away_probable_pitcher` display fields.

World Cup forecasts use dedicated serving tables from migration `009`: `world_cup_matches`, `world_cup_match_predictions`, `world_cup_team_probabilities`, `world_cup_model_runs`, and the `world_cup_matches_enriched` view. The same `/api/sports-edges` route returns them under the `worldCup` payload key.

### LLM Advisor telemetry ingest

**Production path:** `llm-advisor/.github/workflows/eod_aggregate.yml` runs `scripts/run_eod_aggregate.py`, which upserts into:

- `llm_advisor_backtest_runs`
- `llm_advisor_backtest_trades`
- `llm_advisor_runtime_heartbeats`
- `llm_advisor_order_events`

Schema: `supabase/migrations/005_llm_advisor_telemetry.sql` (applied 2026-05-21) plus `007_llm_advisor_order_events.sql` (applied 2026-05-23). Requires GitHub secrets on the `llm-advisor` repo: `SUPABASE_DB_HOST`, `SUPABASE_DB_PORT`, `SUPABASE_DB_NAME`, `SUPABASE_DB_USER`, `SUPABASE_DB_PASSWORD`.

**Local debugging only:** `POST /api/llm-advisor/metrics` can parse local artifacts when `LLM_ADVISOR_CRON_SECRET` and `LLM_ADVISOR_DAILY_NEWS_DIR` are set.

### Portfolio document search

The bundled site manifest is built by `npm run build`. For database reads, apply the `portfolio_document_search` and `version_portfolio_document_index` migrations in order. Only the service role may publish or search. The deployed manifest digest selects a consistent snapshot, and the bundled search handles unavailable or mismatched database versions.

The Actions workflow publishes automatically from main. For manual publication, use a current full checkout of main and the same server-side credentials and model settings as CI.

```sh
npm run build
npm run build:rag-embeddings
RAG_SOURCE_GENERATION="$(git rev-list --first-parent --count HEAD)" npm run sync:rag-index
RAG_SEARCH_BACKEND=postgres npm run eval:retrieval -- --lexical
```

The database uses exact cosine search with 768-dimensional vectors. Publication replaces rows transactionally and removes deleted passages. See the [indexing workflow](../.github/workflows/README.md) for deployment order and retries.
