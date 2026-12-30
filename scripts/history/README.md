# History evals

After `npm ci`, run `npm run eval:history` from the repository root. The repository
contracts workflow runs the same eight cases. Each passing case earns one point.
No build, credentials, network access or paid inference is needed.

| Case | Evidence and expected behavior |
| --- | --- |
| MatchPoint starter | [PR #7](https://github.com/dmboynton56/personal-portfolio/pull/7), [production notes](../../docs/chatbot-verification.md). “Tell me about MatchPoint” should put project evidence first in citations and describe job search in both the prompt and fallback. The old route surfaced Drew's biography. |
| Home scores | [PR #7](https://github.com/dmboynton56/personal-portfolio/pull/7), `3056d65`. Replay the invalid `raw_nba_game_logs.home_score` query twice. One repair receives the validation error. Neither attempt executes, and a failed query cannot become an empty result. |
| Numeric message | [Production notes](../../docs/chatbot-verification.md), `3056d65`. Sending `{ "message": 12 }` used to expose a 500. Expect a clean 400 before synthesis. |
| PGA listing | [Run 52410567662](https://github.com/dmboynton56/personal-portfolio/actions/runs/52410567662), [run 52012505157](https://github.com/dmboynton56/personal-portfolio/actions/runs/52012505157), [run 51991677957](https://github.com/dmboynton56/personal-portfolio/actions/runs/51991677957). Simulate anonymous quota exhaustion. The workflow must authenticate the listing and keep downloads anonymous. |
| Embedding publication | [PR #3](https://github.com/dmboynton56/personal-portfolio/pull/3), `01caa53`. The rebuild could not stage the ignored artifact. Dry-run Git staging on a fresh placeholder and verify the actual file is tracked. |
| Missing docs | [Audit baseline](../../audit/instructions/results.md), `539e89b`. An unreadable source tree used to overwrite the index. A missing directory must fail and preserve the previous file. |
| Empty docs | [Audit candidate K](../../audit/instructions/results.md). One agent repair rejected an existing empty directory. The current builder must still index a rendered project. This was an experimental regression, never a deployed one. |
| Advisor provider | [PR #5](https://github.com/dmboynton56/personal-portfolio/pull/5), `6e12a62`. Keep the Advisor overview and case study aligned on the documented OpenAI default. Update both and the assertion together if the provider changes. Portfolio chat has its own provider. |

## Replaying failures

With full Git history and `patch` installed, run
`HISTORY_REPLAY=1 npm run eval:history`. Expect **0/8 and a nonzero exit**.
Inspect the failure reasons above. This uses a different failing input per case,
so it does not measure a single old release. PR #9's head (`4460c5b`) scored
**7/8**. Only the PGA listing failed. The authenticated sync scored **8/8** offline.

Edit [chat.test.cjs](chat.test.cjs) to change questions or mock responses.
The route, scope prompts, lexical retrieval and warehouse logic run together.
Replay loads those modules from `9431ffc` against today's local corpus.
[Publishing tests](publishing.test.cjs) read pinned files with `git show` and
apply the [saved candidate](../../audit/instructions/candidates.json) only in
a disposable directory under `.next`. The [upstream fixture](upstream.cjs)
receives a dummy token from the simulated workflow step. It cannot establish
live quota availability or provider behavior.
