'use client'

import Image from 'next/image'
import React from 'react'
import { ProjectLayout } from '@/components/ProjectLayout'
import { ProjectChat } from '@/components/chat/ProjectChat'
import { BarChart3, Cpu } from 'lucide-react'
import { useProjectMetrics } from '@/hooks/useProjectMetrics'

export default function NbaHofPage() {
  const { metrics, isLoading, error } = useProjectMetrics('nba-hof')

  return (
    <ProjectLayout
      title="NBA Hall of Fame Predictor"
      description="An interactive ML system that estimates Hall of Fame probability from career outcomes, peak performance indicators, and awards profile. The interface lets users query players and inspect model-backed reasoning."
      liveUrl="/#nba-hof-predictor"
      liveUrlLabel="Try the player search"
      tags={['Python', 'XGBoost', 'Next.js', 'TypeScript', 'Sports Analytics']}
      metrics={metrics?.metrics}
      metricsSource={metrics?.source}
      metricsGeneratedAt={metrics?.generatedAt}
      isLoadingMetrics={isLoading}
      metricsError={error}
      belowHero={<ProjectChat scope="nba-hof" />}
      heroImage={
        <Image
          src="/images/projects/nba-hof-top-20.png"
          alt="Chart of the model’s top Hall of Fame probability estimates"
          fill
          sizes="(max-width: 1023px) 100vw, 50vw"
          className="object-contain"
        />
      }
    >
      <section className="space-y-6">
        <h2 className="text-3xl font-bold">Model Design</h2>
        <div className="grid md:grid-cols-2 gap-6">
          <div className="bg-card border border-border p-6 rounded-xl space-y-3">
            <BarChart3 className="w-6 h-6 text-emerald-500" />
            <h3 className="font-semibold">Feature Set</h3>
            <p className="text-sm text-muted-foreground">
              Inputs combine volume stats, peak advanced metrics (PER/BPM/VORP), longevity, and accolades to capture both peak and career value.
            </p>
          </div>
          <div className="bg-card border border-border p-6 rounded-xl space-y-3">
            <Cpu className="w-6 h-6 text-blue-500" />
            <h3 className="font-semibold">Gradient Boosted Trees</h3>
            <p className="text-sm text-muted-foreground">
              XGBoost handles nonlinear interactions between awards, usage, and efficiency while remaining interpretable enough for per-player explanations.
            </p>
          </div>
        </div>
      </section>

      <section className="space-y-6">
        <h2 className="text-3xl font-bold">Prediction Pipeline</h2>
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden text-sm">
          <div className="bg-zinc-950 px-4 py-2 border-b border-zinc-800 font-mono text-xs text-zinc-400">predict_hof.py</div>
          <pre tabIndex={0} className="p-4 overflow-x-auto font-mono text-zinc-300">
            {`def predict_player(player_row):
    features = vectorize_player(player_row)
    probability = float(model.predict_proba(features)[0, 1])
    confidence = confidence_bucket(probability)

    return {
        "player": player_row["name"],
        "hof_probability": probability,
        "confidence": confidence,
        "reasoning": explain_prediction(model, features)
    }`}
          </pre>
        </div>
      </section>
    </ProjectLayout>
  )
}
