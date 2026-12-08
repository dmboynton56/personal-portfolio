// Test the SDK's real request serialization against the disposable PostgREST fixture.
const assert = require('node:assert/strict')
const { PostgrestClient } = require('@supabase/postgrest-js')
const load = require('./load.cjs')
const revision = process.argv[2]
let requests = 0
let bytes = 0
const supabase = new PostgrestClient('http://127.0.0.1:55932', {
  fetch: async (url, init) => {
    requests++
    const response = await fetch(url, init)
    bytes += (await response.clone().arrayBuffer()).byteLength
    return response
  }
})
const mocks = { '@/lib/supabase': { supabase, isMissingTableError: () => false } }
const selectors = load('app/api/sports-edges/route.ts', ['loadAvailableWeeks', 'loadAvailableDates', 'loadNflEdges', 'loadNbaEdges', 'loadMlbEdges'], mocks, revision)
const ats = load('app/api/sports-edges/ats-weekly/route.ts', [], mocks, revision)
async function run() {
  const expected = Array.from({ length: 17 }, (_, i) => i + 1)
  await selectors.loadAvailableWeeks()
  const elapsed = []
  for (let i = 0; i < 21; i++) {
    requests = bytes = 0
    const start = performance.now()
    assert.deepEqual(await selectors.loadAvailableWeeks(), expected)
    elapsed.push(performance.now() - start)
  }
  elapsed.sort((a, b) => a - b)
  console.log('NFL picker', { requests, bytes, medianMs: elapsed[10], p95Ms: elapsed[19] })
  delete process.env.SPORTS_EDGE_MODEL_NAME
  requests = bytes = 0
  const nfl = await selectors.loadNflEdges({ week: 1 })
  assert.equal(nfl.games.length, 16)
  assert.equal(nfl.games[0].modelSpread, -9)
  assert.equal(nfl.games[0].bookSpread, null)
  console.log('NFL board', { requests, bytes })
  const nba = await selectors.loadNbaEdges({ date: '2025-01-01' })
  assert.equal(nba.games[0].modelVersion, '2')
  assert.equal((await selectors.loadMlbEdges({ date: '2025-01-01' })).games[0].modelVersion, 'b')
  process.env.SPORTS_EDGE_MODEL_NAME = ' earlier '
  assert.equal((await selectors.loadMlbEdges({ date: '2025-01-01' })).games[0].modelVersion, 'a')
  process.env.SPORTS_EDGE_MODEL_NAME = 'unavailable'
  assert.equal(await selectors.loadMlbEdges({ date: '2025-01-01' }), null)
  delete process.env.SPORTS_EDGE_MODEL_NAME
  const dates = await selectors.loadAvailableDates('NBA')
  const response = await ats.GET(new Request('http://localhost/api/sports-edges/ats-weekly?league=NBA&season=2025'))
  const { data } = await response.json()
  console.log('NBA', { dates: dates.length, status: response.status, graded: data.summary.gradedGames })
  if (!revision) {
    assert.equal(dates.length, 1229)
    assert.equal(dates[0], new Date(Date.UTC(2025, 0, 1229)).toISOString().slice(0, 10))
    assert.equal(dates.at(-1), '2025-01-01')
    assert.equal(response.status, 200)
    assert.equal(data.summary.wins, 1227)
    assert.equal(data.summary.pushes, 1)
    assert.equal(data.summary.gradedGames, 1228)
    const stats = load('app/api/mancala-stats/route.ts', [], mocks)
    const post = body => stats.POST(new Request('http://localhost', { method: 'POST', body }))
    for (const bad of ['{', 'null', '{}', '{"winner":3}']) assert.equal((await post(bad)).status, 400)
    const before = await (await stats.GET()).json()
    const winners = [1, 1, 1, 1, 2, 0]
    const saved = await Promise.all(winners.map(winner => post(JSON.stringify({ winner }))))
    assert.ok(saved.every(r => r.status === 200))
    const after = await (await stats.GET()).json()
    assert.equal(after.p1_wins, before.p1_wins + 4)
    assert.equal(after.p2_wins, before.p2_wins + 1)
    assert.equal(after.ties, before.ties + 1)
    const tiePage = await ats.GET(new Request('http://localhost/api/sports-edges/ats-weekly?league=NFL&season=2024'))
    assert.equal((await tiePage.json()).data.weekly[0].week, 1001)
    const readsBeforeCache = requests
    const cached = await ats.GET(new Request('http://localhost/api/sports-edges/ats-weekly?league=NBA&season=2025'))
    assert.deepEqual((await cached.json()).data, data)
    assert.equal(requests, readsBeforeCache)
  }
}
run().catch(error => { console.error(error); process.exitCode = 1 })
