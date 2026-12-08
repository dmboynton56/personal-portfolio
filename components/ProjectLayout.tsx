import React from 'react'
import { Header } from '@/components/Header'
import { ArrowLeft, Activity } from 'lucide-react'
import Link from 'next/link'
import { cn } from '@/lib/utils'
import { ProjectActionButtons } from '@/components/ProjectActionButtons'
import { ProjectMetric, MetricSource, getIcon } from '@/lib/metrics'
import { track } from '@vercel/analytics'

interface ProjectLayoutProps {
    title: string
    description: string
    tags: string[]
    repoUrl?: string
    liveUrl?: string
    liveUrlLabel?: string
    metrics?: ProjectMetric[] | readonly ProjectMetric[]
    metricsSource?: MetricSource
    metricsGeneratedAt?: string
    /** Renders after the title/description/hero grid and before KPIs (e.g. project chat). */
    belowHero?: React.ReactNode
    children: React.ReactNode
    heroImage?: React.ReactNode // Pass a component or image for the right side of hero
    isLoadingMetrics?: boolean
    metricsError?: string | null
}

export function ProjectLayout({
    title,
    description,
    tags,
    repoUrl,
    liveUrl,
    liveUrlLabel = 'View Live',
    metrics,
    metricsSource,
    metricsGeneratedAt,
    belowHero,
    children,
    heroImage,
    isLoadingMetrics,
    metricsError,
}: ProjectLayoutProps) {
    return (
        <div className="min-h-screen bg-background text-foreground">
            <div className="relative z-50">
                <Header />
            </div>

            <main className="container mx-auto px-4 py-8 pt-24">
                {/* Back Button */}
                <Link
                    href="/#work"
                    className="inline-flex min-h-11 items-center text-muted-foreground hover:text-foreground mb-4 transition-colors"
                >
                    <ArrowLeft className="w-4 h-4 mr-2" />
                    Back to work
                </Link>

                {/* Hero Section */}
                <div className={cn("mb-10 grid items-center gap-6 md:mb-14 md:gap-10", heroImage && "lg:grid-cols-2")}>
                    <div>
                        <h1 className="mb-4 text-4xl font-bold tracking-tight text-foreground md:text-5xl">
                            {title}
                        </h1>
                        <p className="mb-5 max-w-2xl text-lg leading-relaxed text-muted-foreground">
                            {description}
                        </p>

                        <ProjectActionButtons
                            liveUrl={liveUrl}
                            liveUrlLabel={liveUrlLabel}
                            repoUrl={repoUrl}
                            className="mb-5"
                            onLiveClick={() => track('view_live_clicked', { project: title })}
                            onRepoClick={() => track('view_code_clicked', { project: title })}
                        />

                        <ul aria-label="Technologies" className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                            {tags.map((tag) => (
                                <li key={tag}>{tag}</li>
                            ))}
                        </ul>
                    </div>

                    {heroImage && (
                        <div className="relative aspect-video overflow-hidden rounded-xl border border-border bg-card">
                            {heroImage}
                        </div>
                    )}
                </div>

                {belowHero && <div className="mb-16">{belowHero}</div>}

                {/* Metrics Grid */}
                {(metrics || isLoadingMetrics || metricsError) && (
                    <div className="mb-16">
                        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
                            <h2 className="text-xl font-semibold">Key Performance Indicators</h2>
                            {metricsSource && (
                                <div className="text-xs text-muted-foreground flex items-center gap-2">
                                    <span className={cn(
                                        "px-2 py-0.5 rounded-full border",
                                        metricsSource === 'supabase' ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-300" :
                                            metricsSource === 'local-files' ? "bg-amber-500/10 border-amber-500/20 text-amber-800 dark:text-amber-300" :
                                                metricsSource === 'degraded' ? "bg-red-500/10 border-red-500/20 text-red-700 dark:text-red-300" :
                                                "bg-zinc-500/10 border-zinc-500/20 text-muted-foreground"
                                    )}>
                                        {metricsSource.toUpperCase().replace('-', ' ')}
                                    </span>
                                    {metricsGeneratedAt && (
                                        <span>Updated {new Date(metricsGeneratedAt).toLocaleString()}</span>
                                    )}
                                </div>
                            )}
                        </div>

                        {metricsError ? (
                            <div className="bg-red-500/10 border border-red-500/20 text-red-700 dark:text-red-300 p-4 rounded-xl text-sm">
                                {metricsError}
                            </div>
                        ) : isLoadingMetrics ? (
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 motion-safe:animate-pulse">
                                {[1, 2, 3, 4].map((i) => (
                                    <div key={i} className="bg-card border border-border p-6 rounded-xl h-28" />
                                ))}
                            </div>
                        ) : (
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                {metrics?.map((metric, index) => (
                                    <div
                                        key={index}
                                        className="min-w-0 border-t border-border p-3 sm:p-5"
                                    >
                                        <div className="flex items-center text-muted-foreground mb-2">
                                            {getIcon(metric.iconName, <Activity className="w-4 h-4 mr-2" />)}
                                            <span className="text-sm font-medium ml-2">{metric.label}</span>
                                        </div>
                                        <div className="break-words text-xl font-bold sm:text-2xl">
                                            {metric.value}
                                            {metric.trend && (
                                                <span className={cn(
                                                    "ml-2 text-xs font-medium",
                                                    metric.trend === 'up' ? "text-emerald-700 dark:text-emerald-300" :
                                                        metric.trend === 'down' ? "text-red-700 dark:text-red-300" :
                                                            "text-muted-foreground"
                                                )}>
                                                    <span aria-hidden="true">{metric.trend === 'up' ? '↑' : metric.trend === 'down' ? '↓' : '→'}</span>
                                                    <span className="sr-only">{metric.trend === 'up' ? 'Up' : metric.trend === 'down' ? 'Down' : 'Steady'}</span>
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {/* Main Content Content */}
                <div className="space-y-16">
                    {children}
                </div>
            </main>

            {/* Simple Footer */}
            <footer className="border-t border-border mt-24 py-12 text-center text-muted-foreground">
                <p>© {new Date().getFullYear()} Drew Boynton. All rights reserved.</p>
            </footer>
        </div>
    )
}
