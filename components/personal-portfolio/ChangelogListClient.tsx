'use client'

import { useEffect, useState } from 'react'
import { Badge } from '@/components/ui/badge'

export type ChangelogEntry = {
    version: string
    title: string
    date: string | null
    groups: Array<{
        type: 'Added' | 'Changed' | 'Deprecated' | 'Removed' | 'Fixed' | 'Security'
        items: string[]
    }>
}

export type ChangelogPayload = {
    generatedAt: string
    entries: ChangelogEntry[]
}

const GROUP_COLORS: Record<ChangelogEntry['groups'][number]['type'], string> = {
    Added: 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-500/20',
    Changed: 'bg-blue-500/10 text-blue-800 dark:text-blue-300 border-blue-500/20',
    Deprecated: 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/20',
    Removed: 'bg-red-500/10 text-red-800 dark:text-red-300 border-red-500/20',
    Fixed: 'bg-purple-500/10 text-purple-800 dark:text-purple-300 border-purple-500/20',
    Security: 'bg-zinc-500/10 text-muted-foreground border-zinc-500/20',
}

function ChangelogListView({ data, limit = 8 }: { data: ChangelogPayload; limit?: number }) {
    const entries = data.entries.slice(0, limit)

    return (
        <div className="space-y-4">
            <ol className="divide-y divide-border">
                {entries.map((entry) => (
                    <li key={entry.version} className="py-5">
                        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                            {entry.date && (
                                <time className="text-xs font-mono text-muted-foreground">{entry.date}</time>
                            )}
                            <h3 className="text-base font-semibold text-foreground">
                                {entry.title && entry.title !== '—' ? entry.title : entry.version}
                            </h3>
                            {entry.version && entry.version !== 'Unreleased' && entry.version !== entry.date && (
                                <span className="text-xs text-muted-foreground font-mono">v{entry.version}</span>
                            )}
                        </div>
                        <div className="mt-3 space-y-3">
                            {entry.groups.map((group) => (
                                <div key={group.type} className="space-y-1.5">
                                    <Badge variant="outline" className={`text-xs ${GROUP_COLORS[group.type]}`}>
                                        {group.type}
                                    </Badge>
                                    <ul className="list-disc list-outside pl-5 text-sm text-muted-foreground space-y-1 marker:text-border">
                                        {group.items.map((item, i) => (
                                            <li key={i}>{item}</li>
                                        ))}
                                    </ul>
                                </div>
                            ))}
                        </div>
                    </li>
                ))}
            </ol>
            {data.entries.length > limit && (
                <p className="text-xs text-muted-foreground">
                    Showing the {limit} most recent entries out of {data.entries.length}.
                </p>
            )}
        </div>
    )
}

function ChangelogListEmpty() {
    return (
        <div className="rounded-xl border border-dashed border-border bg-card/50 p-6 text-sm text-muted-foreground">
            The changelog has no entries yet.
        </div>
    )
}

export function ChangelogList({ limit = 8 }: { limit?: number }) {
    const [data, setData] = useState<ChangelogPayload | null>(null)
    const [loaded, setLoaded] = useState(false)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        let cancelled = false
        fetch('/data/changelog.json')
            .then((r) => {
                if (!r.ok) throw new Error(`Failed to load changelog: ${r.status}`)
                return r.json() as Promise<ChangelogPayload>
            })
            .then((payload) => {
                if (!cancelled) {
                    setData(payload)
                    setLoaded(true)
                }
            })
            .catch((e) => {
                if (!cancelled) {
                    setError(e instanceof Error ? e.message : 'Failed to load changelog')
                    setLoaded(true)
                }
            })
        return () => {
            cancelled = true
        }
    }, [])

    if (!loaded) {
        return (
            <div className="rounded-xl border border-dashed border-border bg-card/50 p-6 text-sm text-muted-foreground">
                Loading changelog…
            </div>
        )
    }

    if (error) {
        return <p role="status" className="text-sm text-muted-foreground">The changelog could not be loaded.</p>
    }

    if (!data || data.entries.length === 0) {
        return <ChangelogListEmpty />
    }

    return <ChangelogListView data={data} limit={limit} />
}
