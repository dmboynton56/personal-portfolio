import { NextRequest, NextResponse } from 'next/server'
import {
  sportsEdgeMockData,
  SportsEdgePayload,
  NflGameEdge,
  NbaGameEdge,
  MlbGameEdge,
  WorldCupGroupRankRow,
  WorldCupMatchEdge,
  WorldCupTeamProbability
} from '@/lib/sportsEdgeData'
import { ApiEnvelope, ApiSource, STALE_THRESHOLDS, toApiMeta } from '@/lib/freshness'
import { supabase } from '@/lib/supabase'

const DEFAULT_LOOKBACK_DAYS = Number(
  process.env.SPORTS_EDGE_LOOKBACK_DAYS ?? 1
)
const DEFAULT_HORIZON_DAYS = Number(
  process.env.SPORTS_EDGE_LOOKAHEAD_DAYS ?? 9
)

type SupabaseGameRow = {
  id: string
  league: string
  season: number
  week?: number | null
  game_time_utc: string
  home_team: string
  away_team: string
  book_spread?: number | null
  home_score?: number | null
  away_score?: number | null
  home_probable_pitcher?: string | null
  away_probable_pitcher?: string | null
}

type SupabasePredictionRow = {
  my_spread: number | null
  my_home_win_prob: number | null
  model_version: string | null
  asof_ts: string | null
}

type SupabaseWorldCupMatchRow = {
  match_id: string
  external_match_id: string
  season: number
  stage: string
  group_name: string | null
  kickoff_utc: string | null
  home_team: string
  away_team: string
  status: string | null
  home_score: number | null
  away_score: number | null
  model_name: string | null
  model_version: string | null
  home_win_prob: number | null
  draw_prob: number | null
  away_win_prob: number | null
  home_knockout_win_prob: number | null
  away_knockout_win_prob: number | null
  projected_home_goals: number | null
  projected_away_goals: number | null
  prediction_ts: string | null
}

type SupabaseWorldCupTeamProbabilityRow = {
  team: string
  group_name: string | null
  model_name: string | null
  model_version: string | null
  simulation_ts: string | null
  simulations: number | null
  bracket_source: string | null
  rating: number | null
  round_of_32_prob: number | null
  round_of_16_prob: number | null
  quarterfinal_prob: number | null
  semifinal_prob: number | null
  final_prob: number | null
  champion_prob: number | null
  group_rank_probs: {
    rank_1?: number | null
    rank_2?: number | null
    rank_3?: number | null
    rank_4?: number | null
  } | null
}

type WeekWindow = {
  start: Date
  end: Date
}

type LoadedEdges = {
  games: NflGameEdge[]
  season: number
  week: number
  label: string
}

type LoadOptions = {
  week?: number
  date?: string
}

type LoadedNbaEdges = {
  games: NbaGameEdge[]
  season: number
  date: string
  label: string
}

type LoadedMlbEdges = {
  games: MlbGameEdge[]
  season: number
  date: string
  label: string
}

type LoadedWorldCup = {
  matches: WorldCupMatchEdge[]
  season: number
  label: string
  updatedAt: string
  simulations: number
  bracketSource: string
  teamProbabilities: WorldCupTeamProbability[]
  groupRankProbabilities: Record<string, WorldCupGroupRankRow[]>
}

const parseIsoDate = (value?: string | null) => {
  if (!value) return null
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

const getWeekWindow = (): WeekWindow => {
  const envStart = parseIsoDate(process.env.SPORTS_EDGE_WEEK_START)
  const envEnd = parseIsoDate(process.env.SPORTS_EDGE_WEEK_END)

  if (envStart && envEnd && envStart < envEnd) {
    return { start: envStart, end: envEnd }
  }

  const now = new Date()
  const start = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  )
  start.setUTCDate(start.getUTCDate() - DEFAULT_LOOKBACK_DAYS)
  const end = new Date(start)
  end.setUTCDate(end.getUTCDate() + DEFAULT_HORIZON_DAYS)
  end.setUTCHours(23, 59, 59, 999)

  return { start, end }
}

const todayUtcDate = () => new Date().toISOString().split('T')[0]

const resolveLeagueDate = (
  explicitDate: string | undefined,
  availableDates: string[]
) => {
  if (explicitDate) return explicitDate
  if (availableDates.length > 0) return availableDates[0]
  return todayUtcDate()
}

const getDateWindow = (): WeekWindow => {
  const envStart = parseIsoDate(process.env.SPORTS_EDGE_DATE_START)
  const envEnd = parseIsoDate(process.env.SPORTS_EDGE_DATE_END)

  if (envStart && envEnd && envStart < envEnd) {
    return { start: envStart, end: envEnd }
  }

  const now = new Date()
  const start = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  )
  start.setUTCDate(start.getUTCDate() - DEFAULT_LOOKBACK_DAYS)
  start.setUTCHours(0, 0, 0, 0)
  const end = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  )
  end.setUTCDate(end.getUTCDate() + DEFAULT_HORIZON_DAYS)
  end.setUTCHours(23, 59, 59, 999)

  return { start, end }
}

const determineSeason = (rows: SupabaseGameRow[]) => {
  const fromRow = rows.find((row) => Number.isFinite(row.season))?.season
  const envSeason = Number(process.env.SPORTS_EDGE_SEASON)
  return Number.isFinite(fromRow)
    ? fromRow
    : Number.isFinite(envSeason)
      ? envSeason
      : sportsEdgeMockData.nfl.season
}

const determineWeek = (rows: SupabaseGameRow[]) => {
  const fromRow = rows.find((row) => Number.isFinite(row.week))?.week
  const envWeek = Number(process.env.SPORTS_EDGE_WEEK)
  return Number.isFinite(fromRow ?? undefined)
    ? (fromRow as number)
    : Number.isFinite(envWeek)
      ? envWeek
      : sportsEdgeMockData.nfl.week
}

const formatDateLabel = (value: string) => {
  const dateObj = new Date(value)
  return dateObj.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC'
  })
}

const resolveGameDateLabel = (
  games: SupabaseGameRow[],
  dateFilter?: string
) => {
  if (dateFilter) {
    return {
      date: dateFilter,
      label: formatDateLabel(dateFilter)
    }
  }

  const firstGameDate = parseIsoDate(games[0]?.game_time_utc)
  if (firstGameDate) {
    const date = firstGameDate.toISOString().split('T')[0]
    return {
      date,
      label: formatDateLabel(date)
    }
  }

  const date = new Date().toISOString().split('T')[0]
  return { date, label: 'Today' }
}

const mapGameToNflEdge = (
  game: SupabaseGameRow,
  prediction: SupabasePredictionRow
): NflGameEdge => {
  const modelSpread = prediction.my_spread ?? (game.book_spread != null ? game.book_spread : 0)
  const actualHomeScore = game.home_score ?? null
  const actualAwayScore = game.away_score ?? null
  
  // Calculate spreadHit: true if the actual margin covers the predicted spread
  // my_spread is the predicted margin from home team's perspective (negative = home favored, positive = home underdog)
  // Home covers if actualMargin is better than -my_spread (i.e., actualMargin > -my_spread)
  // For negative spreads (home favored): home covers if actualMargin >= |spread| (home wins by at least that much)
  // For positive spreads (home underdog): home covers if actualMargin > -spread (home loses by less than spread OR wins)
  let spreadHit: boolean | null = null
  if (actualHomeScore != null && actualAwayScore != null && prediction.my_spread != null) {
    const actualMargin = actualHomeScore - actualAwayScore
    // Home covers if actualMargin > -my_spread
    // This works for both negative and positive spreads
    spreadHit = actualMargin > -modelSpread
  }
  
  return {
    gameId: game.id,
    homeTeam: game.home_team,
    awayTeam: game.away_team,
    kickoffUtc: game.game_time_utc,
    bookSpread: game.book_spread ?? null,
    modelSpread,
    homeWinProb: prediction.my_home_win_prob ?? 0.5,
    modelVersion: prediction.model_version ?? 'sports-edge-weekly',
    predictionUpdated: prediction.asof_ts ?? game.game_time_utc,
    note: 'Sports Edge weekly snapshot from Supabase.',
    actualHomeScore,
    actualAwayScore,
    spreadHit
  }
}

// A left embed keeps unpredicted games in the date/season label inputs. Fetch
// the newest matching row per game in SQL so revisions cannot consume a global row cap.
const gamesWithLatestPrediction = (league: 'NFL' | 'NBA' | 'MLB') => {
  let query = supabase!.from('games')
    .select('id, league, season, week, game_time_utc, home_team, away_team, book_spread, home_score, away_score, home_probable_pitcher, away_probable_pitcher, model_predictions(my_spread, my_home_win_prob, model_version, asof_ts)')
    .eq('league', league)
    .order('asof_ts', { referencedTable: 'model_predictions', ascending: false })
    .order('id', { referencedTable: 'model_predictions' })
    .limit(1, { referencedTable: 'model_predictions' })
  const model = process.env.SPORTS_EDGE_MODEL_NAME?.trim()
  if (model) query = query.eq('model_predictions.model_name', model)
  return query
}

const loadNflEdges = async (
  options: LoadOptions = {}
): Promise<LoadedEdges | null> => {
  if (!supabase) return null

  const weekFilter = Number.isFinite(options.week) ? (options.week as number) : undefined
  const defaultWindow = getWeekWindow()

  let gamesQuery = gamesWithLatestPrediction('NFL')

  if (typeof weekFilter === 'number') {
    gamesQuery = gamesQuery.eq('week', weekFilter)
  } else {
    gamesQuery = gamesQuery
      .gte('game_time_utc', defaultWindow.start.toISOString())
      .lt('game_time_utc', defaultWindow.end.toISOString())
  }

  const { data: games, error: gamesError } = await gamesQuery.order(
    'game_time_utc',
    { ascending: true }
  )

  if (gamesError) {
    console.warn(
      'Supabase error when loading games for weekly window.',
      gamesError
    )
    return null
  }

  if (!games?.length) {
    return null
  }

  const mappedGames = games
    .map((game) => {
      const prediction = game.model_predictions[0]
      return prediction ? mapGameToNflEdge(game, prediction) : null
    })
    .filter((value): value is NflGameEdge => Boolean(value))

  if (!mappedGames.length) {
    return null
  }

  const season = determineSeason(games)
  const week = typeof weekFilter === 'number' ? weekFilter : determineWeek(games)
  const label = process.env.SPORTS_EDGE_WEEK_LABEL || `Week ${week}`

  return {
    games: mappedGames,
    season: season ?? 2025,
    week,
    label
  }
}

// Page by the value used in the picker. Games tied on the cursor contribute
// the same option, so skipping the remaining ties cannot lose an option.
const loadAvailableWeeks = async () => {
  const weeks = new Set<number>()
  if (!supabase) return []
  let lastWeek: number | undefined
  for (;;) {
    let query = supabase.from('games').select('week, model_predictions!inner()')
      .eq('league', 'NFL').not('week', 'is', null)
      .order('week', { ascending: true }).limit(1000)
    if (lastWeek !== undefined) query = query.gt('week', lastWeek)
    const { data, error } = await query
    if (error) console.warn('Supabase error when gathering available NFL weeks.', error)
    if (!data?.length) break
    for (const row of data) weeks.add(row.week)
    lastWeek = data[data.length - 1].week
  }
  return Array.from(weeks)
}

const mapGameToNbaEdge = (
  game: SupabaseGameRow,
  prediction: SupabasePredictionRow
): NbaGameEdge => {
  const modelSpread = prediction.my_spread ?? (game.book_spread != null ? game.book_spread : 0)
  const actualHomeScore = game.home_score ?? null
  const actualAwayScore = game.away_score ?? null
  
  // Calculate spreadHit: same logic as NFL
  let spreadHit: boolean | null = null
  if (actualHomeScore != null && actualAwayScore != null && prediction.my_spread != null) {
    const actualMargin = actualHomeScore - actualAwayScore
    spreadHit = actualMargin > -modelSpread
  }
  
  return {
    gameId: game.id,
    homeTeam: game.home_team,
    awayTeam: game.away_team,
    tipoffUtc: game.game_time_utc,
    bookSpread: game.book_spread ?? null,
    modelSpread,
    homeWinProb: prediction.my_home_win_prob ?? 0.5,
    modelVersion: prediction.model_version ?? 'sports-edge-daily',
    predictionUpdated: prediction.asof_ts ?? game.game_time_utc,
    note: 'Sports Edge daily snapshot from Supabase.',
    actualHomeScore,
    actualAwayScore,
    spreadHit
  }
}

const mapGameToMlbEdge = (
  game: SupabaseGameRow,
  prediction: SupabasePredictionRow
): MlbGameEdge => {
  const actualHomeScore = game.home_score ?? null
  const actualAwayScore = game.away_score ?? null
  const homeWinProb = prediction.my_home_win_prob ?? 0.5
  let winnerHit: boolean | null = null

  if (actualHomeScore != null && actualAwayScore != null) {
    winnerHit = (homeWinProb >= 0.5) === (actualHomeScore > actualAwayScore)
  }

  return {
    gameId: game.id,
    homeTeam: game.home_team,
    awayTeam: game.away_team,
    firstPitchUtc: game.game_time_utc,
    homeWinProb,
    modelVersion: prediction.model_version ?? 'mlb-winner-v3',
    predictionUpdated: prediction.asof_ts ?? game.game_time_utc,
    note: 'MLB v3 home-win probability from Supabase.',
    homeProbablePitcher: game.home_probable_pitcher ?? null,
    awayProbablePitcher: game.away_probable_pitcher ?? null,
    actualHomeScore,
    actualAwayScore,
    winnerHit
  }
}

const buildDateGamesQuery = (
  league: 'NBA' | 'MLB',
  dateFilter: string | undefined,
  defaultWindow: WeekWindow
) => {
  let gamesQuery = gamesWithLatestPrediction(league)

  if (dateFilter) {
    const filterDate = new Date(dateFilter)
    const startOfDay = new Date(Date.UTC(
      filterDate.getUTCFullYear(),
      filterDate.getUTCMonth(),
      filterDate.getUTCDate(),
      0, 0, 0, 0
    ))
    const endOfDay = new Date(startOfDay)
    endOfDay.setUTCDate(endOfDay.getUTCDate() + 1)

    gamesQuery = gamesQuery
      .gte('game_time_utc', startOfDay.toISOString())
      .lt('game_time_utc', endOfDay.toISOString())
  } else {
    gamesQuery = gamesQuery
      .gte('game_time_utc', defaultWindow.start.toISOString())
      .lt('game_time_utc', defaultWindow.end.toISOString())
  }

  return gamesQuery.order('game_time_utc', { ascending: true })
}

const loadNbaEdges = async (
  options: LoadOptions = {}
): Promise<LoadedNbaEdges | null> => {
  if (!supabase) return null

  const dateFilter = options.date
  const defaultWindow = getDateWindow()

  const { data: games, error: gamesError } = await buildDateGamesQuery(
    'NBA',
    dateFilter,
    defaultWindow
  )

  if (gamesError) {
    console.warn(
      'Supabase error when loading NBA games for date window.',
      gamesError
    )
    return null
  }

  if (!games?.length) {
    return null
  }

  const mappedGames = games
    .map((game) => {
      const prediction = game.model_predictions[0]
      return prediction ? mapGameToNbaEdge(game, prediction) : null
    })
    .filter((value): value is NbaGameEdge => Boolean(value))

  if (!mappedGames.length) {
    return null
  }

  const season = determineSeason(games)
  
  const { date, label } = resolveGameDateLabel(games, dateFilter)


  return {
    games: mappedGames,
    season: season ?? 2024,
    date,
    label
  }
}

const loadMlbEdges = async (
  options: LoadOptions = {}
): Promise<LoadedMlbEdges | null> => {
  if (!supabase) return null

  const dateFilter = options.date
  const defaultWindow = getDateWindow()

  const { data: games, error: gamesError } = await buildDateGamesQuery(
    'MLB',
    dateFilter,
    defaultWindow
  )

  if (gamesError) {
    console.warn(
      'Supabase error when loading MLB games for date window.',
      gamesError
    )
    return null
  }

  if (!games?.length) {
    return null
  }

  const mappedGames = games
    .map((game) => {
      const prediction = game.model_predictions[0]
      return prediction ? mapGameToMlbEdge(game, prediction) : null
    })
    .filter((value): value is MlbGameEdge => Boolean(value))

  if (!mappedGames.length) {
    return null
  }

  const season = determineSeason(games)
  const { date, label } = resolveGameDateLabel(games, dateFilter)

  return {
    games: mappedGames,
    season: season ?? 2026,
    date,
    label
  }
}

const loadAvailableDates = async (league: 'NBA' | 'MLB') => {
  const dates = new Set<string>()
  if (!supabase) return []
  let before: string | undefined
  for (;;) {
    let query = supabase.from('games').select('game_time_utc, model_predictions!inner()')
      .eq('league', league).order('game_time_utc', { ascending: false }).limit(1000)
    if (before) query = query.lt('game_time_utc', before)
    const { data, error } = await query
    if (error) console.warn(`Supabase error when gathering available ${league} dates.`, error)
    if (!data?.length) break
    for (const row of data) {
      const date = parseIsoDate(row.game_time_utc)
      if (date) dates.add(date.toISOString().slice(0, 10))
    }
    before = data[data.length - 1].game_time_utc
  }
  return Array.from(dates)
}

const mapWorldCupMatch = (row: SupabaseWorldCupMatchRow): WorldCupMatchEdge | null => {
  if (
    row.home_win_prob == null ||
    row.draw_prob == null ||
    row.away_win_prob == null
  ) {
    return null
  }

  return {
    matchId: row.external_match_id ?? row.match_id,
    stage: row.stage,
    groupName: row.group_name,
    kickoffUtc: row.kickoff_utc,
    homeTeam: row.home_team,
    awayTeam: row.away_team,
    homeWinProb: Number(row.home_win_prob),
    drawProb: Number(row.draw_prob),
    awayWinProb: Number(row.away_win_prob),
    homeKnockoutWinProb:
      row.home_knockout_win_prob == null
        ? null
        : Number(row.home_knockout_win_prob),
    awayKnockoutWinProb:
      row.away_knockout_win_prob == null
        ? null
        : Number(row.away_knockout_win_prob),
    projectedHomeGoals:
      row.projected_home_goals == null
        ? null
        : Number(row.projected_home_goals),
    projectedAwayGoals:
      row.projected_away_goals == null
        ? null
        : Number(row.projected_away_goals),
    modelVersion: row.model_version ?? 'world-cup-v0',
    predictionUpdated: row.prediction_ts ?? row.kickoff_utc ?? new Date().toISOString(),
    status: row.status,
    actualHomeScore: row.home_score ?? null,
    actualAwayScore: row.away_score ?? null
  }
}

const mapWorldCupTeamProbability = (
  row: SupabaseWorldCupTeamProbabilityRow
): WorldCupTeamProbability => ({
  team: row.team,
  groupName: row.group_name,
  rating: row.rating == null ? null : Number(row.rating),
  roundOf32Prob: Number(row.round_of_32_prob ?? 0),
  roundOf16Prob: Number(row.round_of_16_prob ?? 0),
  quarterfinalProb: Number(row.quarterfinal_prob ?? 0),
  semifinalProb: Number(row.semifinal_prob ?? 0),
  finalProb: Number(row.final_prob ?? 0),
  championProb: Number(row.champion_prob ?? 0),
  groupRankProbs: {
    rank1: row.group_rank_probs?.rank_1 ?? null,
    rank2: row.group_rank_probs?.rank_2 ?? null,
    rank3: row.group_rank_probs?.rank_3 ?? null,
    rank4: row.group_rank_probs?.rank_4 ?? null
  }
})

const buildGroupRankProbabilities = (
  rows: SupabaseWorldCupTeamProbabilityRow[]
): Record<string, WorldCupGroupRankRow[]> => {
  const grouped: Record<string, WorldCupGroupRankRow[]> = {}
  rows.forEach((row) => {
    if (!row.group_name) return
    grouped[row.group_name] = grouped[row.group_name] ?? []
    grouped[row.group_name].push({
      team: row.team,
      rating: row.rating == null ? null : Number(row.rating),
      rank1: Number(row.group_rank_probs?.rank_1 ?? 0),
      rank2: Number(row.group_rank_probs?.rank_2 ?? 0),
      rank3: Number(row.group_rank_probs?.rank_3 ?? 0),
      rank4: Number(row.group_rank_probs?.rank_4 ?? 0)
    })
  })

  Object.values(grouped).forEach((groupRows) => {
    groupRows.sort((a, b) => {
      const firstRankDiff = b.rank1 - a.rank1
      if (firstRankDiff !== 0) return firstRankDiff
      const secondRankDiff = b.rank2 - a.rank2
      if (secondRankDiff !== 0) return secondRankDiff
      return (b.rating ?? 0) - (a.rating ?? 0)
    })
  })

  return grouped
}

const loadWorldCup = async (): Promise<LoadedWorldCup | null> => {
  if (!supabase) return null

  const preferredModelName =
    process.env.WORLD_CUP_MODEL_NAME?.trim() || 'sports_edge_world_cup'
  const season = Number(process.env.WORLD_CUP_SEASON ?? 2026)

  let matchesQuery = supabase
    .from('world_cup_matches_enriched')
    .select(
      [
        'match_id',
        'external_match_id',
        'season',
        'stage',
        'group_name',
        'kickoff_utc',
        'home_team',
        'away_team',
        'status',
        'home_score',
        'away_score',
        'model_name',
        'model_version',
        'home_win_prob',
        'draw_prob',
        'away_win_prob',
        'home_knockout_win_prob',
        'away_knockout_win_prob',
        'projected_home_goals',
        'projected_away_goals',
        'prediction_ts'
      ].join(', ')
    )
    .eq('season', season)

  if (preferredModelName) {
    matchesQuery = matchesQuery.eq('model_name', preferredModelName)
  }

  const { data: matchRows, error: matchesError } = await matchesQuery.order(
    'kickoff_utc',
    { ascending: true, nullsFirst: false }
  )

  if (matchesError) {
    console.warn('Supabase error when loading World Cup matches.', matchesError)
    return null
  }

  const matches = ((matchRows ?? []) as unknown as SupabaseWorldCupMatchRow[])
    .map((row) => mapWorldCupMatch(row))
    .filter((value): value is WorldCupMatchEdge => Boolean(value))

  let teamQuery = supabase
    .from('world_cup_team_probabilities')
    .select(
      [
        'team',
        'group_name',
        'model_name',
        'model_version',
        'simulation_ts',
        'simulations',
        'bracket_source',
        'rating',
        'round_of_32_prob',
        'round_of_16_prob',
        'quarterfinal_prob',
        'semifinal_prob',
        'final_prob',
        'champion_prob',
        'group_rank_probs'
      ].join(', ')
    )

  if (preferredModelName) {
    teamQuery = teamQuery.eq('model_name', preferredModelName)
  }

  const { data: teamRows, error: teamsError } = await teamQuery
    .order('simulation_ts', { ascending: false })
    .order('champion_prob', { ascending: false })
    .limit(120)

  if (teamsError) {
    console.warn('Supabase error when loading World Cup team probabilities.', teamsError)
    return null
  }

  const typedTeamRows = (teamRows ?? []) as unknown as SupabaseWorldCupTeamProbabilityRow[]
  const latestSimulationTs = typedTeamRows.find((row) => row.simulation_ts)?.simulation_ts
  const latestRows = latestSimulationTs
    ? typedTeamRows.filter((row) => row.simulation_ts === latestSimulationTs)
    : typedTeamRows
  const teamProbabilities = latestRows.map(mapWorldCupTeamProbability)
  const groupRankProbabilities = buildGroupRankProbabilities(latestRows)

  if (!matches.length && !teamProbabilities.length) {
    return null
  }

  const updatedAtCandidates = [
    ...matches.map((match) => Date.parse(match.predictionUpdated)),
    ...latestRows
      .map((row) => Date.parse(row.simulation_ts ?? ''))
      .filter((ms) => Number.isFinite(ms))
  ].filter((ms) => Number.isFinite(ms))

  const updatedAt = updatedAtCandidates.length
    ? new Date(Math.max(...updatedAtCandidates)).toISOString()
    : new Date().toISOString()

  return {
    matches,
    season,
    label: `${season} tournament forecast`,
    updatedAt,
    simulations: latestRows[0]?.simulations ?? 0,
    bracketSource: latestRows[0]?.bracket_source ?? 'unknown',
    teamProbabilities,
    groupRankProbabilities
  }
}

export async function GET(request: NextRequest) {
  const weekParam = request.nextUrl.searchParams.get('week')
  const dateParam = request.nextUrl.searchParams.get('date')
  const nbaDateParam =
    request.nextUrl.searchParams.get('nbaDate') ?? dateParam ?? undefined
  const mlbDateParam =
    request.nextUrl.searchParams.get('mlbDate') ?? dateParam ?? undefined
  const requestedWeek = weekParam ? Number(weekParam) : undefined
  const normalizedWeek =
    typeof requestedWeek === 'number' && Number.isFinite(requestedWeek)
      ? requestedWeek
      : undefined

  let responseSource: ApiSource = 'fallback-cache'
  let payload: SportsEdgePayload = {
    ...sportsEdgeMockData,
    nfl: {
      ...sportsEdgeMockData.nfl,
      availableWeeks:
        sportsEdgeMockData.nfl.availableWeeks ?? [sportsEdgeMockData.nfl.week]
    },
    nba: {
      ...sportsEdgeMockData.nba,
      availableDates: sportsEdgeMockData.nba.availableDates ?? []
    },
    mlb: {
      ...sportsEdgeMockData.mlb,
      availableDates: sportsEdgeMockData.mlb.availableDates ?? []
    },
    worldCup: {
      ...sportsEdgeMockData.worldCup
    }
  }

  if (supabase) {
    try {
      // Always load available weeks/dates independently, regardless of whether loadEdges returns data
      // This fixes the bug where dropdown only shows options from the current window
      const [availableWeeks, availableNbaDates, availableMlbDates, worldCup] = await Promise.all([
        loadAvailableWeeks(),
        loadAvailableDates('NBA'),
        loadAvailableDates('MLB'),
        loadWorldCup()
      ])

      const resolvedNbaDate = resolveLeagueDate(nbaDateParam ?? undefined, availableNbaDates)
      const resolvedMlbDate = resolveLeagueDate(mlbDateParam ?? undefined, availableMlbDates)
      
      // Load NFL edges
      const nflEdges = await loadNflEdges({ week: normalizedWeek })
      if (nflEdges) {
        responseSource = 'supabase'
        payload = {
          ...payload,
          nfl: {
            season: nflEdges.season,
            week: nflEdges.week,
            label: nflEdges.label,
            updatedAt: new Date().toISOString(),
            games: nflEdges.games,
            availableWeeks:
              availableWeeks.length > 0
                ? availableWeeks
                : payload.nfl.availableWeeks
          }
        }
      } else {
        // Even if no edges returned, update availableWeeks if we found any
        if (availableWeeks.length > 0) {
          payload = {
            ...payload,
            nfl: {
              ...payload.nfl,
              availableWeeks
            }
          }
        }
        console.warn(
          'No NFL edges returned from Supabase window. Serving mock payload.'
        )
      }

      // Load NBA edges
      const nbaEdges = await loadNbaEdges({ date: resolvedNbaDate })
      if (nbaEdges) {
        responseSource = 'supabase'
        payload = {
          ...payload,
          nba: {
            season: nbaEdges.season,
            date: nbaEdges.date,
            label: nbaEdges.label,
            updatedAt: new Date().toISOString(),
            games: nbaEdges.games,
            availableDates:
              availableNbaDates.length > 0
                ? availableNbaDates
                : payload.nba.availableDates
          }
        }
      } else if (availableNbaDates.length > 0 || nbaDateParam) {
        responseSource = 'supabase'
        payload = {
          ...payload,
          nba: {
            ...payload.nba,
            date: resolvedNbaDate,
            label: formatDateLabel(resolvedNbaDate),
            games: [],
            availableDates: availableNbaDates
          }
        }
        console.warn(
          'No NBA edges returned for selected date. Serving empty board with available dates.'
        )
      } else {
        console.warn(
          'No NBA edges returned from Supabase window. Serving mock payload.'
        )
      }

      // Load MLB edges
      const mlbEdges = await loadMlbEdges({ date: resolvedMlbDate })
      if (mlbEdges) {
        responseSource = 'supabase'
        payload = {
          ...payload,
          mlb: {
            season: mlbEdges.season,
            date: mlbEdges.date,
            label: mlbEdges.label,
            updatedAt: new Date().toISOString(),
            games: mlbEdges.games,
            availableDates:
              availableMlbDates.length > 0
                ? availableMlbDates
                : payload.mlb.availableDates
          }
        }
      } else if (availableMlbDates.length > 0 || mlbDateParam) {
        responseSource = 'supabase'
        payload = {
          ...payload,
          mlb: {
            ...payload.mlb,
            date: resolvedMlbDate,
            label: formatDateLabel(resolvedMlbDate),
            games: [],
            availableDates: availableMlbDates
          }
        }
        console.warn(
          'No MLB edges returned for selected date. Serving empty board with available dates.'
        )
      } else {
        console.warn(
          'No MLB edges returned from Supabase window. Serving mock payload.'
        )
      }

      if (worldCup) {
        responseSource = 'supabase'
        payload = {
          ...payload,
          worldCup
        }
      } else {
        console.warn(
          'No World Cup probabilities returned from Supabase. Serving empty World Cup board.'
        )
      }
    } catch (error) {
      console.warn(
        'Unexpected error while fetching Supabase edges. Serving mock data.',
        error
      )
    }
  } else {
    console.warn(
      'Supabase credentials missing. Serving mock sports edge payload.'
    )
  }

  const updatedAtCandidates = [
    payload.nfl.updatedAt,
    payload.nba.updatedAt,
    payload.mlb.updatedAt,
    payload.worldCup.updatedAt
  ]
    .map((ts) => Date.parse(ts))
    .filter((ms) => Number.isFinite(ms)) as number[]
  const newestUpdatedAt = updatedAtCandidates.length
    ? new Date(Math.max(...updatedAtCandidates)).toISOString()
    : new Date().toISOString()

  const response: ApiEnvelope<SportsEdgePayload> = {
    data: payload,
    meta: toApiMeta(newestUpdatedAt, responseSource, STALE_THRESHOLDS.sportsEdge)
  }

  return NextResponse.json(response, {
    headers: {
      'Cache-Control': 'public, s-maxage=21600, stale-while-revalidate=43200'
    }
  })
}
