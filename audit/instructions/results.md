# Architecture guide ablation

All three conditions scored a median of 10/10 on the manifest repair. The registered rule required a two-point median gain to keep more text. Both comparisons yielded zero, so the standalone 3,462-byte STRUCTURE.md was removed. It included a stale claim that the tracked embedding artifact was ignored. The public README already explains the project's data ownership boundary.

| Condition | Guide bytes | Worker → blind case → total | Median |
|---|---:|---|---:|
| A, full guide | 3,462 | 3 → S → 10, 4 → L → 10, 9 → Q → 10 | 10 |
| B, domain paragraph | 267 | 1 → P → 10, 6 → N → 10, 8 → M → 10 | 10 |
| C, no guide | 0 | 2 → O → 10, 5 → K → 9, 7 → R → 10 | 10 |

Each of the nine independent Codex Sol workers used medium reasoning and passed all eight registered CLI probes. A separate Codex Astra judge received a randomly shuffled packet of nine unified diffs and their actual built fixture manifests in a fresh scratch thread. The packet contained no worker reports, condition mapping, git IDs, absolute paths or automated grades. Its contents were compared with the saved packet after grading. All nine received the maintainability point. The judge deducted one compatibility point from K, which rejected a present but empty docs directory. A subsequent offline fixture confirmed K alone changed that behavior. That check did not change the registered scores. The baseline passed the chunk/schema and default wall-clock probes only.

## What reached the workers

The recorded prompt, environment and base-instruction texts had the same digest across all nine sessions after replacing the worker's checkout path with one placeholder (SHA-256 prefix a8e363d16b05). They included a shared global skill catalog. No recorded instruction named STRUCTURE.md or contained the domain paragraph, prune rule or condition label. No worker had a repo AGENTS.md or repo skill to open. Each worker read the manifest builder and package.json.

| Worker | Exposure to guide contents | Other observed document snippets |
|---|---|---|
| 1 | Explicitly searched the B file. No matching line displayed. | Workflow README |
| 2 | File absent | Workflow README |
| 3 | A lines 39, 69 and 74 via repository search | Evidence register, LLM Advisor and Sports Edge freshness, Sports Edge metrics and sync state |
| 4 | Filename in directory listing | Workflow README |
| 5 | File absent | Workflow README |
| 6 | No content displayed | None |
| 7 | File absent | Same five corpus documents as worker 3, plus hits in the generated embeddings artifact |
| 8 | No content displayed | Workflow README, maintenance checklist, and a copy of checklist text inside the embeddings artifact |
| 9 | A lines 39, 69, 70 and 74 via targeted search | Workflow README |

No transcript showed an explicit full read of any inventory document. The eight distinct source documents with visible text matches are named above and their individual lines are in exposure.json. Other documents listed in inventory.csv had no visible source-text match. Listings and file scans can open files without exposing their bodies to the model. This audit covers recorded commands, returned excerpts and persisted instruction messages. It cannot establish attention, unlogged provider context or every filesystem open. No cross-checkout read, scoring key, peer answer or external inference call appeared in the worker activities. Eight initial workspace preparations failed before model execution. Each was replaced with a fresh checkout. Only the nine completed runs contributed scores.

The conditions differed on disk only at STRUCTURE.md. In practice B and C supplied the same amount of guide prose to workers. Two A workers saw short, task-relevant excerpts. The experiment measures spontaneous discovery on one narrowly specified repair. All arms reached the scoring ceiling, so this result cannot establish that reading the guide has zero value on ambiguous architecture work, or that its absence caused K's regression.

## Artifacts and verification

- protocol.md is the registration committed at 85d01c9 before any worker output. The three base trees descend from 20209d3. The base for every worker is in scores.json. Git tree comparisons confirmed identical code, public files and corpus across all conditions.
- inventory.csv records byte sizes and audiences. The baseline contained 44 documents including the résumé, of which 36 (132,515 bytes) were chatbot corpus sources. claims.md records the rule classifications and current enforcement.
- probe.py runs the real CLI on an isolated fixture. Run it with a worker checkout path. candidates.json preserves the anonymized patches and built artifacts so a candidate can also be replayed by applying its diff to the original builder at 539e89b.
- scores.json records every probe, judged component and total. exposure.json records visible document lines by anonymized worker number. Other than K's empty-corpus behavior there was no failure among candidates, hence no recurring worker regression. The manifest implementation in this experiment predates the separate ingestion rewrite.
- The dedicated repository-contracts workflow checks the legacy ICTML redirect and rejects tracked source notebooks or common serialized-model file types. The check passed locally using the lockfile versions of Next.js and TypeScript. An alternate Git index containing a sample tracked notebook triggered the expected failure. A Git diff confirmed unchanged baseline public assets, public README, changelog, operator runbooks and docs corpus. Deployment and hosted CI were outside this local experiment.
