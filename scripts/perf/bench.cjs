const load = require('./load.cjs')
const revision = process.argv[2]
const game = load('components/MancalaGame.tsx', ['initBoard', 'MancalaAI'], {}, revision)
const ats = load('app/api/sports-edges/ats-weekly/route.ts', ['buildPayload'],
  { '@/lib/supabase': { supabase: null } }, revision)
const ai = new game.MancalaAI(8)
const board = game.initBoard()

function measure(label, fn, iterations) {
  for (let i = 0; i < 6; i++) fn()
  const samples = []
  for (let batch = 0; batch < 21; batch++) {
    const start = performance.now()
    for (let i = 0; i < iterations; i++) fn()
    samples.push((performance.now() - start) / iterations)
  }
  samples.sort((a, b) => a - b)
  console.log(label, 'median ms', samples[10].toFixed(4), 'p95 ms', samples[19].toFixed(4))
}

// Same fixed-depth opening used by the playable demo's Suggest button.
measure('Mancala opening depth 8', () => ai.bestMove({ board, currentPlayer: 1 }), 2)
for (const [league, count] of [['NFL', 272], ['NBA', 1230]]) {
  const games = Array.from({ length: count }, (_, i) => ({
    id: String(i), week: league === 'NFL' ? 1 + Math.floor(i / 16) : null,
    game_time_utc: new Date(Date.UTC(2025, 8, 1 + Math.floor(i / 12))).toISOString(),
    home_score: 100 + i % 17, away_score: 108
  }))
  const predictions = games.map(g => ({ game_id: g.id, my_spread: -2, asof_ts: g.game_time_utc }))
  const rows = ats.buildPayload.length === 4 ? games : games.map((g, i) => ({ ...g, model_predictions: [predictions[i]] }))
  measure(league + ' ATS aggregation', () => ats.buildPayload(league, 2025, rows, predictions), 100)
}
