'use client'

import { ProjectLayout } from '@/components/ProjectLayout'
import { ChatPanel } from '@/components/chat/ChatPanel'
import { getScopeUICopy } from '@/components/chat/scope-copy'
import { ChangelogList } from '@/components/personal-portfolio/ChangelogListClient'
import { useProjectMetrics } from '@/hooks/useProjectMetrics'

export default function PersonalPortfolioPage() {
  const { metrics, isLoading, error } = useProjectMetrics('personal-portfolio')
  const chatCopy = getScopeUICopy('default')

  return (
    <ProjectLayout
      title="Personal Portfolio"
      description="A Next.js site for case studies, interactive demos, and project metrics. Its chat assistant uses Gemini on Vertex AI to answer questions about the work."
      tags={['TypeScript', 'Next.js', 'React', 'Tailwind', 'Supabase', 'BigQuery', 'Gemini / Vertex AI', 'RAG']}
      repoUrl="https://github.com/dmboynton56/personal-portfolio"
      liveUrl="/"
      liveUrlLabel="Open homepage"
      metrics={metrics?.metrics}
      metricsSource={metrics?.source}
      metricsGeneratedAt={metrics?.generatedAt}
      isLoadingMetrics={isLoading}
      metricsError={error}
      belowHero={
        <div className="rounded-xl border border-border bg-card p-4 md:p-6">
          <ChatPanel scope="default" variant="inline" {...chatCopy} />
        </div>
      }
    >
      <section id="architecture" className="max-w-3xl">
        <h2 className="mb-5 text-3xl font-bold">How the site works</h2>
        <dl className="divide-y divide-border">
          <div className="py-4">
            <dt className="text-lg font-semibold">Pages and API routes</dt>
            <dd className="mt-2 leading-relaxed text-muted-foreground">
              Next.js prerenders the homepage and case studies at build time. The browser
              fetches changing metrics through API routes, which also handle chat requests.
            </dd>
          </div>
          <div className="py-4">
            <dt className="text-lg font-semibold">Project metrics</dt>
            <dd className="mt-2 leading-relaxed text-muted-foreground">
              Upstream projects compute aggregates in BigQuery and publish selected results
              to Supabase. The site can fall back to a bundled snapshot when the serving
              database is unavailable. The metrics source and timestamp appear with the results.
            </dd>
          </div>
          <div className="py-4">
            <dt className="text-lg font-semibold">Chat retrieval</dt>
            <dd className="mt-2 leading-relaxed text-muted-foreground">
              Build scripts prepare a search index from portfolio sources using Vertex AI
              embeddings. For a question about how a project works, the assistant searches
              that index. For supported questions about recent outcomes, it can also query
              project metrics or warehouse summaries.
            </dd>
          </div>
        </dl>
      </section>

      <section id="changelog" className="space-y-4">
        <h2 className="text-3xl font-bold">Changelog</h2>
        <ChangelogList limit={10} />
      </section>
    </ProjectLayout>
  )
}
