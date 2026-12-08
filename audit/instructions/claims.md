# Claim ledger at 539e89b

The inventory uses git blob sizes, including the downloadable résumé. The source of the chatbot corpus is the manifest builder's recursive docs walk. Its operational reports, checklists, “Notes for assistants”, MatchPoint specifications, model cards and citations are served to visitors or used to compose visitor answers. Removing that material would change the product and invalidate the comparison. The checklist is dual-use. Workflow READMEs and the database setup guide are human runbooks. CHANGELOG.md feeds the case study. README.md is the public project description.

No checked-in AGENTS.md, SKILL.md, Cursor rule, Copilot instruction, Claude instruction, or local skill directory was found. The ignored .cursorrules file was absent in the bound and main checkouts. Global Codex skills are runtime context. Structured config, workflow YAML, generated corpora and the main checkout's uncommitted Oxlint rules appear separately in the inventory. Main's staged removal of public/notebooks/README.md was not copied. Other staged or untracked WIP concerned implementation and executable lint rules.

## Standalone architecture guidance

Line numbers refer to the original STRUCTURE.md. Each row covers the individual statements in the indicated lines.

| Lines | Claim | Classification and disposition |
|---|---|---|
| 3–5 | Portfolio displays projects, recruiter metrics and grounded answers. Project repos own their pipelines. | Judgment about future scope. Candidate B. Public README already explains ownership. |
| 9–13 | Next/TypeScript, Tailwind, Supabase, BigQuery and Vertex each perform the listed roles. | Restates dependencies, route imports and provider calls. |
| 18–42 | Locations of chat, sports, telemetry, project metrics, project pages, components, docs, tools, freshness, data, images, generators and schema. | Each mapping restates the tree or module entry point. |
| 47–52 | Upstream sports jobs produce updates, features, predictions, odds and scores. Upstream trading jobs produce telemetry and persist it. Portfolio reads their tables. | Current routes restate code. Future ownership is judgment and also covered by the public README. |
| 54–56 | Legacy job is gone. ICTML is part of LLM Advisor. Old URL redirects. | First two describe history and public copy. Redirect is enforceable and now exercised through the page export against Next's redirect implementation. |
| 60–64 | Docs feed answers, changes rebuild embeddings, upstream artifacts refresh Sports Edge docs. | Restates builder and workflow inputs/triggers. |
| 66–72 | Three local rebuild/sync commands. | Restates package scripts. “Local testing only” is contradicted by CI. |
| 74–76 | Manifest is tracked, embeddings generated and ignored. | Restates or contradicts Git index and rebuild workflow. Both outputs are tracked. |
| 80 | Keep producer jobs upstream. | Judgment about ownership. Dual-use README covers it. |
| 81 | Keep only needed public static data. | Judgment about intended audience and need. |
| 82–83 | Keep local models and source notebooks out. Keep raw generated data out. | Known notebook/serialized model extensions are enforceable in CI. Distinguishing raw data from curated, served JSON requires reviewing its origin and use. |
| 84–85 | Align the public description and knowledge with deployment, serving tables and workflows. | Judgment about equivalent meaning. |

## Mixed-use instructions held constant

| File or section | Classification |
|---|---|
| README, project narrative and stack | Visitor context and code descriptions. Verification environment and commands restate .env.example and package scripts. Pre-ship test, lint and build are mechanically runnable. |
| Workflow READMEs, triggers/steps/outputs/concurrency, secret names, manual commands | Restate YAML and scripts. External upstream dispatch setup, permission troubleshooting, account provisioning and recovery are operator decisions or external prerequisites. |
| supabase/README, schemas/serving reads/POST behavior | Restates migrations and routes. CLI login/link/apply/query, environment isolation and production migration history are operator guidance/evidence. Public anon keys differ from service-role secrets. |
| public/notebooks/README | HTML exports and visitor links are a publishing convention. Whether to feature an upstream artifact is editorial judgment. Source notebooks are covered by the repository contract. |
| docs/chatbot-verification | Dated operational evidence and deployment checklist. Coverage statements refer to test-chatbot.cjs. A local mock cannot enforce the live service's behavior. |
| maintenance-checklist, cadence and evidence inputs | Review cadence is a process decision. Sync files and triggers restate automation. Choosing a current authoritative artifact is judgment. |
| maintenance-checklist, deep dives/staleness | Age from a known timestamp is mechanically computable. Choosing which artifact timestamps apply, labeling projections and resolving conflicting sources are editorial judgments. |
| maintenance-checklist, grounding/consistency/final gate | Frontmatter syntax and known generated fields can be checked. Existing documents use multiple provenance shapes. Whether an individual claim follows from evidence, needs a caveat, or is stale is judgment. |
| Corpus model cards, answer guidelines, FAQs and architecture specs | Instructions for the visitor chatbot or descriptions of other products. They have product semantics even if a coding agent never opens them. |
| .env.example and .gitignore comments | Operator setup and explanations of executable rules. Key material and the public configuration names are distinct. |

Retention decisions apply only to the tested standalone file. The inventory, rubric, probes and evidence live outside docs/ so they cannot become portfolio chatbot material through the baseline docs walker.
