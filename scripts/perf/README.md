# Portfolio backend and Mancala audit

Baseline `539e89b`. Implementation commits `ad1ec50` and `a86c169`. Measurements use the production route and game functions, fixture data, and the committed npm lock on an Apple M2 running macOS 27.2 and Node 25.8.0. Database tests used PostgreSQL 14.13 and PostgREST 12.2.12 over loopback. Production latency, traffic frequency and database plans remain unmeasured.

## Results

Times are milliseconds per invocation. The game benchmark uses the initial 48-stone board and the playable depth of eight. Aggregation uses 272 NFL games with 17 week buckets or 1,230 NBA games with null weeks. Each CPU benchmark warms up six times, then takes 21 batches of two searches or 100 aggregations. Fixture construction, compilation, I/O and JSON serialization are outside the CPU timers. The picker timer includes the SDK, HTTP, body measurement and actual database reads on each of 21 calls after warmup.

| Operation | Baseline median / p95 | Revised median / p95 |
| --- | ---: | ---: |
| Suggest an opening move | 5.9821 / 6.2182 | 2.7905 / 2.9471 |
| NFL ATS aggregate | 0.0648 / 0.0892 | 0.0206 / 0.0278 |
| NBA ATS aggregate | 0.2760 / 0.3478 | 0.1555 / 0.1633 |
| NFL week picker | 5.2078 / 7.9430 | 4.2783 / 6.9323 |

The NFL picker returned the same 17 options with 3 → 2 requests and 45,274 → 3,936 uncompressed response-body bytes. The 16-game NFL board used 2 → 1 requests and 10,028 → 6,494 bytes. Timing varied across runs, including a picker median of 6.12 → 6.69 ms. Request and byte counts were repeatable for this fixture.

With a 1,000-row service ceiling and 1,230 scored NBA games, the old selector returned 999 dates and the old ATS route returned 503 on its long prediction request. The new selector returned all 1,229 dates with predictions. ATS returned 200 with 1,227 wins, one push and 1,228 grades. One game had no prediction and another had a latest prediction with no spread. An additional 1,001-game season sharing one kickoff exercised the composite cursor across a page break. Its only forecast was on the final game and retained fallback week 1,001.

The five modified production files together went from **2,857 to 2,354 lines** (−17.6%) and **95,083 to 84,146 bytes** (−11.5%). The harnesses and SQL fixture add 298 lines and 13,991 bytes. Combined, those files changed by −205 lines and +3,054 bytes, excluding this report. Neither stretch goal was reached.

## Architecture and invariant inventory

| Contract | Evidence and disposition |
| --- | --- |
| A picker option exists iff at least one qualifying game has a prediction | The schema links predictions to games by foreign key. A PostgREST inner embed filters parent rows before the service limit. Page cursors advance strictly by week or kickoff, and skipped ties have the same option. This proves termination and completeness for a fixed finite snapshot. The local database exercises the actual serialized queries. On a database error the picker can serve a partial list, as the old chunk loop could. |
| A displayed board uses the newest matching prediction per game | Left embed, optional child model filter, descending as-of time, ascending UUID tie break and per-child limit one. This preserves unpredicted games for season/date labels. The old model-index fallback had no additional information once the SQL model filter was applied. Removed three client-side joins, unused window fields, and the selected-week timestamp sort. All inputs to the week label resolve to a finite number by the request parser, row check, environment check or fixed fixture fallback. Tests cover NFL, NBA, MLB, a missing line, multiple model versions and absent preferred model. |
| Missing data, a loss and a push are distinct | Previous counterexample: 10–10 and a null spread counted as a push. The revised grader requires both scores and a finite latest spread. A margin magnitude below 0.001 counts as a push. Each eligible game increments one mutually exclusive counter in its week and one in the summary. Summing weekly counts therefore yields season counts. Tests exhaust the 48 combinations in the two-game spread/week domain. No graded games means null hit rate and ROI. |
| ATS dates, chronology and memory | Reads page by (UTC kickoff, unique UUID), retaining the 5,000 scored-game cap. The fallback week is the game's one-based position among scored games, including games without a prediction. The grouping pass uses one bucket per observed week, followed by a sort of distinct weeks. The old append copied each partial week array, giving quadratic worst-case copying within a bucket. Timestamp maxima assume the database's uniform timestamptz serialization. Updates between page requests can affect a read. The cache holds at most 64 league/season responses for a worker and serves hits until the 15-minute deadline. Empty unconfigured responses require no database I/O. |
| Mancala conserves stones and captures after pickup | Pickup subtracts the exact sow count; each sow deposits one outside the opponent store. Capture transfers both pits into the player's store. Sweep transfers remaining pits once. A 13-stone lap can return to the just-emptied starting pit and capture. The prior board-before-pickup test suppressed this capture. Opposite pits now also line up on screen. |
| The search retains extra turns, terminal handling and first-best ties | The player to move comes from the last landing position. The terminal score includes both sweeps. A maximizing root can reject a later child bounded at or below its incumbent; a minimizing root uses the symmetric cutoff. Strict best-score replacement preserves first-best ties in ascending pit order. The search still examines eight plies in the playable demo. Removed the unreachable unpruned runtime mode and duplicate game-over scans; the independent test oracle performs exhaustive minimax. |
| Bounded game checks | For each player, enumerate all distributions of zero through three loose stones across 12 pits, plus full-board lap fixtures (12, 13, 14, 26 stones in each playable pit) and the opening. Compared 1,050 moves to an independent ring-based sowing oracle, 1,875 best moves at depths 1–3 to unpruned minimax, and checked 334 terminal cases. These bounds do not cover every reachable 48-stone position. |
| A reported successful stats update increments once per successful HTTP request | The old read–modify–write can lose a win when two requests read the same value. Conditional writes compare the original counter and retry only a confirmed zero-row update. Concurrent successful updates to one counter must observe distinct predecessor values in the absence of external resets. Six concurrent requests, including four wins for one player, produced exactly the six expected increments in PostgreSQL. Malformed/unknown winners now return 400. Five failed comparisons return 409. Duplicate independent submissions still count separately. |
| Browser controls | On the production build at 320×720, all 12 pits measured 44×44 CSS pixels, spanning x=23–297. At 1440×900 all measured 56×56. Verified suggestion, turn lockout during AI play, two-player moves and reset at both widths. The interactive board renders directly in the homepage instead of scaling down inside a 1280px mock laptop. The checkbox and buttons keep their ordinary keyboard semantics. |
| Freshness and other read paths | Health runs six bounded reads concurrently. The Sports Edge response marks boards with assembly time; an old forecast fetched today can look green. Project metrics can likewise label missing source time with the current time. The advisor route requests 120 runs, 2,500 trades, 50 heartbeats and 2,500 order events, then sorts in memory; a 1,000-row server cap can truncate trades/events before aggregation. Local artifacts and cached responses have different TTLs. These are existing coverage/semantics limits. Changing the meaning of published freshness and telemetry aggregates requires a coordinated data contract. |
| Remaining board limits | The individual NFL/NBA/MLB board still takes one parent result page; a date/week with more games than the service limit can truncate its board. NFL week queries can span seasons. World Cup selects a bounded set of team rows then filters by simulation timestamp. A timestamp alone does not prove that a full roster was published. Large-volume plans, multi-request snapshots, and production service configuration need deployment-side evidence. |

## Historical fixes and dispositions

This inventory covers the non-merge history reachable from the pinned baseline for the non-chat API, Sports Edge data, freshness/client, metrics refresh and Mancala game, plus adjacent UI and chat regression fixes. Automated document snapshots are inputs for retrieval. They do not modify these implementations.

| Commit(s) | Behavior and disposition |
| --- | --- |
| 0ea67dd, 7c86c2f, 19dcc31, c111ee6 | Retained dynamic playable board, reversed bottom-row click mapping, AI/hints and extra turns. Replaced the scaled interactive frame, corrected top-row opposition and capture after a lap. |
| 9f29a2a, 859ec88 | Retained Supabase stats and server-only access, fixed lost updates and malformed winner handling. Kept project-metrics fallback contract. |
| 1fa3599, 6330fa5, 0c40bfc, 31e29c2 | Retained initial serving schema, mock fallback, book lines and prediction-backed weekly selection. Selection now happens at the database relation. |
| b38d9f0, 3e3b930, f3674a4 | Retained final scores, optional preferred model and NBA daily board. Verified latest model selection including an unavailable preference. |
| f740a86, a52e6c1 | Retained advisor telemetry and order lifecycle details. Local main already has substantial parser cleanup; row-ceiling caveat above remains. |
| fb5902b, de1a03c | Retained source/freshness envelopes, health checks, production-safe fallback and the removal of the obsolete odds endpoint. Production freshness meaning remains a decision. |
| cb91d4d, 72881e6 | Retained read-only sports board and null book spread. Verified the missing-line fixture stays null. |
| 262838b | Retained the ATS endpoint and response shape, corrected grade eligibility and the year-zero default from Number(null). Chat and SQL ownership stays with the retrieval lane. |
| a03d944, 15f9211 | Retained MLB winner/pitcher board and selected daily filters. The local fixtures verify actual daily loaders, empty preferred-model results and full selector history. |
| 7eaefe7 | Retained World Cup response and table contracts. Snapshot completeness is a publisher-side assumption. |
| ed3738b | Retained fetch timeouts, HTTP caching, ATS TTL and the scored-game ceiling. Added a worker cache size ceiling and removed game-ID list URLs. |
| 223a4d7, 3056d65, 2842bf6 | Kept live-dashboard CTA decisions and existing mocked scope/SQL regression checks. UI and retrieval commits are integrated independently. |

## Reproduce

From this checkout with the baseline commit locally available, run:

```sh
npm ci
node scripts/perf/properties.cjs
node scripts/perf/bench.cjs 539e89b
node scripts/perf/bench.cjs
npm run test:chatbot
npm run lint
npm run build
./node_modules/.bin/tsc --noEmit
```

For the database fixture, use an empty disposable PostgreSQL instance and PostgREST on loopback. The following is the local setup for the recorded measurements. Run in a shell with PostgreSQL tools and PostgREST on PATH. On the tested Mac, the standalone PostgREST binary needed `DYLD_LIBRARY_PATH="$(pg_config --libdir)"`. The SQL fixture seeds synthetic tables and grants permissions to its test role.

```sh
fixture_dir=$(mktemp -d)
initdb -A trust -D "$fixture_dir/db"
pg_ctl -D "$fixture_dir/db" -l "$fixture_dir/pg.log" -o "-h 127.0.0.1 -k '' -p 55931" start
psql -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -p 55931 -d postgres \
  -c 'create role anon' -c 'create role authenticated' \
  -f supabase/migrations/001_sports_edge_schema.sql \
  -f supabase/migrations/004_add_actual_scores.sql \
  -f supabase/migrations/008_add_mlb_serving_columns.sql \
  -c 'grant select on all tables in schema public to anon' -f scripts/perf/fixture.sql
PGRST_DB_URI="postgres://$USER@127.0.0.1:55931/postgres" PGRST_DB_ANON_ROLE=anon \
  PGRST_DB_MAX_ROWS=1000 PGRST_SERVER_HOST=127.0.0.1 PGRST_SERVER_PORT=55932 \
  postgrest >"$fixture_dir/http.log" 2>&1 &
rest_pid=$!
until curl -fsS 'http://127.0.0.1:55932/games?limit=0' >/dev/null; do sleep 1; done
node scripts/perf/postgrest.cjs 539e89b
node scripts/perf/postgrest.cjs
kill "$rest_pid"
pg_ctl -D "$fixture_dir/db" stop
```

## Integration

Apply the two implementation commits in order. A read-only merge simulation with UI head `b084b8e` identified one conflict in WorkSection. Keep the UI branch's project article, observation logic and placeholder; replace only the visible Mancala preview's DevicePreview/DeviceFrameset subtree with `<MancalaGame />`. The other previews retain their frames. The depth declaration and `new MancalaAI(aiDepth)` remain in the source targeted by retrieval.

Local main at `7376f1e` has uncommitted parser narrowing, hook-dependency, typing and dead-asset work. Retain its callback changes while applying the win-save error handling and pit labels. Its unused-pitIndex cleanup is superseded by the accessible pit names. The week/date helpers and window metadata removed here supersede local narrowing within those blocks. Preserve local narrowing elsewhere and the deployed branch's fetch-timeout fix. Project metrics, agent docs, lockfile, provider configuration and deployment are outside these commits.
