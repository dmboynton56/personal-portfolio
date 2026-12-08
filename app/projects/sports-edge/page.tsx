'use client'

import React from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { ProjectLayout } from '@/components/ProjectLayout'
import { ProjectChat } from '@/components/chat/ProjectChat'
import { Activity, Database, Server, TrendingUp, ArrowUpRight } from 'lucide-react'
import { useProjectMetrics } from '@/hooks/useProjectMetrics'

export default function SportsEdgePage() {
    const { metrics, isLoading, error } = useProjectMetrics('sports-edge')

    return (
        <ProjectLayout
            title="Sports Edge"
            description="Public ops dashboard with graded predictions, data-quality monitoring, and fail-closed sportsbook price checks. BigQuery warehouse, Cloud Run serving, GitHub Actions pipelines covering NBA, NFL, MLB, PGA, CBB, and World Cup."
            tags={['Python', 'BigQuery', 'GCP', 'Next.js', 'LightGBM', 'Supabase']}
            repoUrl="https://github.com/dmboynton56/sports-edge"
            liveUrl="https://sports-edge.drewboynton.com"
            liveUrlLabel="Open Operations Dashboard"
            metrics={metrics?.metrics}
            metricsSource={metrics?.source}
            metricsGeneratedAt={metrics?.generatedAt}
            isLoadingMetrics={isLoading}
            metricsError={error}
            belowHero={<ProjectChat scope="sports-edge" />}
            heroImage={
                <div className="relative w-full h-full flex items-center justify-center bg-zinc-950 rounded-xl overflow-hidden border border-zinc-800">
                    <Image
                        src="/images/projects/sports-edge/sports-edge-ops-dashboard.png"
                        alt="Sports Edge ops dashboard"
                        fill
                        className="object-contain p-2"
                        sizes="(max-width: 768px) 100vw, 50vw"
                    />
                </div>
            }
        >
            <section className="space-y-4">
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-6">
                    <h2 className="text-2xl font-bold mb-2">Live ops dashboard</h2>
                    <p className="text-muted-foreground mb-4">
                        Graded predictions, data-quality page, sportsbook price freshness, and cross-league results
                        live at the standalone ops dashboard. Board health, current candidate counts, and odds availability
                        status update as the serving pipeline and sportsbook data refresh.
                    </p>
                    <Link
                        href="https://sports-edge.drewboynton.com"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 rounded-lg min-h-11 bg-emerald-800 px-5 py-2.5 font-semibold text-white transition-colors hover:bg-emerald-900"
                    >
                        Open the live ops dashboard
                        <ArrowUpRight className="h-4 w-4" />
                    </Link>
                </div>
            </section>
            {/* Architecture Section */}
            <section className="space-y-6">
                <h2 className="text-3xl font-bold">System Architecture</h2>
                <dl className="grid gap-4 md:grid-cols-3">
                    <div className="border-t border-border py-4">
                        <dt className="font-semibold">Data ingestion</dt>
                        <dd className="mt-2 text-sm leading-relaxed text-muted-foreground">Daily GitHub Actions refresh league schedules, odds, and curated artifacts in BigQuery.</dd>
                    </div>
                    <div className="border-t border-border py-4">
                        <dt className="font-semibold">Feature engineering</dt>
                        <dd className="mt-2 text-sm leading-relaxed text-muted-foreground">League-specific pipelines compute rolling form, rest, and matchup features.</dd>
                    </div>
                    <div className="border-t border-border py-4">
                        <dt className="font-semibold">Inference</dt>
                        <dd className="mt-2 text-sm leading-relaxed text-muted-foreground">Python models produce predictions. Supabase serves the model outputs to the website and APIs.</dd>
                    </div>
                </dl>
            </section>

            {/* Code Highlight */}
            <section className="space-y-6">
                <h2 className="text-3xl font-bold">Pipeline Logic</h2>
                <p className="text-lg text-muted-foreground">
                    The daily refresh is fully scripted in GitHub Actions and runs every day at 13:00 UTC.
                    This is the production job skeleton that orchestrates data, features, inference, and serving sync:
                </p>
                <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden text-sm">
                    <div className="bg-zinc-950 px-4 py-2 border-b border-zinc-800 flex items-center gap-2">
                        <span className="ml-2 text-zinc-400 font-mono text-xs">.github/workflows/daily-refresh.yml</span>
                    </div>
                    <pre tabIndex={0} className="p-4 overflow-x-auto font-mono text-zinc-300">
                        {`schedule:
  - cron: "0 13 * * *"  # 13:00 UTC daily

steps:
  - python scripts/backfill_nba_raw.py ...
  - python scripts/backfill_nfl_raw.py ...
  - python scripts/build_feature_snapshots.py --league NBA ...
  - python scripts/build_feature_snapshots.py --league NFL ...
  - python -m src.pipeline.refresh_nba --model-version v3
  - python -m src.pipeline.refresh_nfl --model-version v1
  - python -m src.pipeline.refresh_mlb --model-version v3
  - python scripts/sync_bq_to_supabase.py --league NBA --append
  - python scripts/sync_bq_to_supabase.py --league NFL --append
  - python scripts/sync_bq_to_supabase.py --league MLB --append
  - python scripts/sync_odds.py ...`}
                    </pre>
                </div>
            </section>

            <section className="space-y-6">
                <h2 className="text-3xl font-bold">Observed Output Snapshot</h2>
                <p className="text-lg text-muted-foreground">
                    These values come from committed artifacts in the repository (not synthetic placeholders).
                </p>
                <div className="grid md:grid-cols-2 gap-4">
                    <div className="bg-card border border-border rounded-xl p-5">
                        <div className="flex items-center gap-2 mb-2">
                            <Activity className="w-4 h-4 text-emerald-500" />
                            <h3 className="font-semibold">PGA Simulation Run</h3>
                        </div>
                        <p className="text-sm text-muted-foreground">
                            Latest meta bundle records <strong>80 players</strong> and <strong>50,000 simulations</strong> with an as-of date of <strong>2026-04-07</strong>.
                        </p>
                    </div>
                    <div className="bg-card border border-border rounded-xl p-5">
                        <div className="flex items-center gap-2 mb-2">
                            <TrendingUp className="w-4 h-4 text-blue-500" />
                            <h3 className="font-semibold">Serving and Freshness</h3>
                        </div>
                        <p className="text-sm text-muted-foreground">
                            The web dashboard export includes a generated timestamp and per-player outputs (expected SG, sim win/top-k rates, model heads, and probability estimates).
                        </p>
                    </div>
                    <div className="bg-card border border-border rounded-xl p-5">
                        <div className="flex items-center gap-2 mb-2">
                            <Server className="w-4 h-4 text-purple-500" />
                            <h3 className="font-semibold">Automation Contract</h3>
                        </div>
                        <p className="text-sm text-muted-foreground">
                            Production refresh executes daily at 13:00 UTC and runs NBA, NFL, and probability-only MLB generation before syncing to Supabase.
                        </p>
                    </div>
                    <div className="bg-card border border-border rounded-xl p-5">
                        <div className="flex items-center gap-2 mb-2">
                            <Database className="w-4 h-4 text-amber-500" />
                            <h3 className="font-semibold">CBB + PGA Context</h3>
                        </div>
                        <p className="text-sm text-muted-foreground">
                            CBB and PGA documentation/workflows are integrated in `data-core/docs` and cache artifacts, so project knowledge is broader than only NBA/NFL/MLB.
                        </p>
                    </div>
                </div>
            </section>

            <section className="space-y-6">
                <h2 className="text-3xl font-bold">Season Metrics</h2>
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-6">
                    <h3 className="text-xl font-bold mb-2">Live ATS tracking</h3>
                    <p className="text-muted-foreground mb-4">
                        High-level ATS record, flat-unit ROI, per-game edges, and league breakdowns live at the 
                        standalone ops dashboard. This deep-dive page focuses on architecture and pipeline story.
                    </p>
                    <Link
                        href="https://sports-edge.drewboynton.com"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 rounded-lg min-h-11 bg-emerald-800 px-5 py-2.5 font-semibold text-white transition-colors hover:bg-emerald-900"
                    >
                        View live season metrics
                        <ArrowUpRight className="h-4 w-4" />
                    </Link>
                </div>
            </section>

            <section className="space-y-6">
                <h2 className="text-3xl font-bold">Benchmark vs Live Metrics</h2>
                <div className="rounded-xl border border-border bg-card p-5 text-muted-foreground">
                    <p>
                        Deep-dive claims are split into two classes: <strong>observed live artifacts</strong> (workflow schedules, generated dashboards, cached model outputs)
                        and <strong>benchmark targets</strong> (for example, CBB log-loss bands in planning docs). Benchmarks are treated as goals/comparators, not as
                        claimed production performance unless tied to a dated output artifact.
                    </p>
                </div>
            </section>


        </ProjectLayout>
    )
}
