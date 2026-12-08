import { NextRequest, NextResponse } from 'next/server'
import { isMissingTableError, supabase } from '@/lib/supabase'
import { ApiEnvelope, STALE_THRESHOLDS, toApiMeta } from '@/lib/freshness'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type League = 'NBA' | 'NFL'

type GameRow = {
    id: string
    week: number | null
    game_time_utc: string
    home_score: number
    away_score: number
    model_predictions: Array<{ my_spread: number | null; asof_ts: string | null }>
}

type AtsBucket = {
    league: League
    season: number
    week: number
    label: string
    wins: number
    losses: number
    pushes: number
    gradedGames: number
    atsPct: number | null
    roiPct: number | null
    updatedAt: string | null
}

type AtsPayload = {
    league: League
    season: number
    summary: Omit<AtsBucket, 'week' | 'label'>
    weekly: AtsBucket[]
}

const VALID_LEAGUES = new Set<League>(['NBA', 'NFL'])
const WIN_PROFIT_AT_MINUS_110 = 100 / 110
const ATS_CACHE_TTL_MS = 15 * 60 * 1000

const responseCache = new Map<
    string,
    { expiresAt: number; response: ApiEnvelope<AtsPayload> }
>()

const inferCurrentSeason = () => {
    const now = new Date()
    return now.getUTCFullYear() - (now.getUTCMonth() < 7 ? 1 : 0)
}

const parseLeague = (value: string | null): League => {
    const normalized = value?.toUpperCase()
    return VALID_LEAGUES.has(normalized as League) ? (normalized as League) : 'NBA'
}

const parseSeason = (value: string | null) => {
    const parsed = Number(value)
    return value?.trim() && Number.isInteger(parsed) ? parsed : inferCurrentSeason()
}

const toNumber = (value: number | string | null | undefined) => {
    if (value == null) return null
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
}

const emptySummary = (league: League, season: number): AtsPayload['summary'] => ({
    league, season, wins: 0, losses: 0, pushes: 0, gradedGames: 0,
    atsPct: null, roiPct: null, updatedAt: null
})

const emptyPayload = (league: League, season: number): AtsPayload => ({
    league, season, summary: emptySummary(league, season), weekly: []
})

const finishBucket = (bucket: AtsPayload['summary']) => {
    const risked = bucket.wins + bucket.losses
    bucket.gradedGames = risked + bucket.pushes
    if (risked) {
        bucket.atsPct = bucket.wins / risked
        bucket.roiPct = (bucket.wins * WIN_PROFIT_AT_MINUS_110 - bucket.losses) / risked
    }
}

const buildPayload = (league: League, season: number, games: GameRow[]): AtsPayload => {
    const summary = emptySummary(league, season)
    const byWeek = new Map<number, AtsBucket>()
    for (const [index, game] of games.entries()) {
        const prediction = game.model_predictions[0]
        const spread = toNumber(prediction?.my_spread)
        const home = toNumber(game.home_score)
        const away = toNumber(game.away_score)
        if (spread == null || home == null || away == null) continue

        const week = game.week ?? index + 1
        let bucket = byWeek.get(week)
        if (!bucket) {
            bucket = { ...emptySummary(league, season), week, label: `Week ${week}` }
            byWeek.set(week, bucket)
        }
        const margin = home - away + spread
        const outcome = Math.abs(margin) < 0.001 ? 'pushes' : margin > 0 ? 'wins' : 'losses'
        bucket[outcome]++
        summary[outcome]++
        const ts = prediction.asof_ts ?? game.game_time_utc
        if (!bucket.updatedAt || ts > bucket.updatedAt) bucket.updatedAt = ts
        if (!summary.updatedAt || ts > summary.updatedAt) summary.updatedAt = ts
    }

    const weekly = Array.from(byWeek.values()).sort((a, b) => a.week - b.week)
    for (const bucket of weekly) finishBucket(bucket)
    finishBucket(summary)
    return { league, season, summary, weekly }
}

export async function GET(request: NextRequest) {
    const url = new URL(request.url)
    const league = parseLeague(url.searchParams.get('league'))
    const season = parseSeason(url.searchParams.get('season'))
    const cacheKey = `${league}:${season}`
    const cached = responseCache.get(cacheKey)
    if (cached && cached.expiresAt > Date.now()) {
        return NextResponse.json(cached.response, {
            headers: {
                'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=3600'
            }
        })
    }

    if (!supabase) {
        const payload = emptyPayload(league, season)
        const response: ApiEnvelope<AtsPayload> = {
            data: payload,
            meta: toApiMeta(null, 'empty', STALE_THRESHOLDS.sportsEdge, {
                message: 'Supabase is not configured for Sports Edge ATS metrics.'
            })
        }

        return NextResponse.json(response, {
            headers: {
                'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=3600'
            }
        })
    }

    try {
        // Keep the historical 5000-game bound. A left embed preserves fallback
        // week numbers for games with no prediction. The limit is per game.
        const games: GameRow[] = []
        while (games.length < 5000) {
            const last = games.at(-1)
            let query = supabase.from('games')
                .select('id, week, game_time_utc, home_score, away_score, model_predictions(my_spread, asof_ts)')
                .eq('league', league).eq('season', season)
                .not('home_score', 'is', null).not('away_score', 'is', null)
                .order('game_time_utc').order('id')
                .order('asof_ts', { referencedTable: 'model_predictions', ascending: false })
                .order('id', { referencedTable: 'model_predictions' })
                .limit(1, { referencedTable: 'model_predictions' })
                .limit(Math.min(1000, 5000 - games.length))
            if (last) {
                const time = last.game_time_utc
                query = query.or(`game_time_utc.gt.${time},and(game_time_utc.eq.${time},id.gt.${last.id})`)
            }
            const { data, error } = await query
            if (error) throw error
            if (!data?.length) break
            games.push(...data)
        }

        if (!games?.length) {
            const payload = emptyPayload(league, season)
            const response: ApiEnvelope<AtsPayload> = {
                data: payload,
                meta: toApiMeta(null, 'empty', STALE_THRESHOLDS.sportsEdge, {
                    message: `No graded ${league} games found for ${season}.`
                })
            }

            return NextResponse.json(response)
        }

        const payload = buildPayload(league, season, games)
        const response: ApiEnvelope<AtsPayload> = {
            data: payload,
            meta: toApiMeta(
                payload.summary.updatedAt,
                payload.summary.gradedGames > 0 ? 'supabase' : 'empty',
                STALE_THRESHOLDS.sportsEdge,
                payload.summary.gradedGames > 0
                    ? undefined
                    : { message: `No ${league} games have both scores and predictions yet.` }
            )
        }

        if (responseCache.size >= 64) {
            const oldest = responseCache.keys().next().value
            if (oldest !== undefined) responseCache.delete(oldest)
        }
        responseCache.set(cacheKey, {
            expiresAt: Date.now() + ATS_CACHE_TTL_MS,
            response
        })
        return NextResponse.json(response, {
            headers: {
                'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=3600'
            }
        })
    } catch (error) {
        const errorId = `sports-edge-ats-${Date.now().toString(36)}`
        console.error(`[${errorId}] Failed to load Sports Edge ATS metrics`, error)

        const payload = emptyPayload(league, season)
        const response: ApiEnvelope<AtsPayload> = {
            data: payload,
            meta: toApiMeta(null, 'degraded', STALE_THRESHOLDS.sportsEdge, {
                degraded: true,
                errorId,
                message: isMissingTableError(error)
                    ? 'Sports Edge serving tables are not available yet.'
                    : 'Sports Edge ATS metrics could not be loaded.'
            })
        }

        return NextResponse.json(response, { status: 503 })
    }
}
