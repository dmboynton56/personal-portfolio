const assert = require('node:assert/strict')
const load = require('./load.cjs')
const game = load('components/MancalaGame.tsx', [
  'MancalaAI', 'applyMove', 'initBoard', 'sweepRemainingStones'
])
const ats = load('app/api/sports-edges/ats-weekly/route.ts', ['buildPayload', 'parseSeason'],
  { '@/lib/supabase': { supabase: null } })

// Use a ring containing only legal destinations. Pit emptiness is observed after pickup.
const side = { 1: [0, 1, 2, 3, 4, 5], 2: [7, 8, 9, 10, 11, 12] }
const store = { 1: 6, 2: 13 }
const total = xs => xs.reduce((a, b) => a + b, 0)
const sumSide = (b, p) => total(side[p].map(i => b[i]))
function referenceMove(state, pit) {
  const { currentPlayer: p } = state
  const board = state.board.slice()
  const ring = [...side[1], ...(p === 1 ? [6] : []), ...side[2], ...(p === 2 ? [13] : [])]
  const start = ring.indexOf(pit)
  const count = board[pit]
  board[pit] = 0
  let target
  for (let k = 1; k <= count; k++) {
    target = ring[(start + k) % ring.length]
    if (k === count && side[p].includes(target) && board[target] === 0 && board[12 - target]) {
      board[store[p]] += board[12 - target] + 1
      board[12 - target] = 0
    } else board[target]++
  }
  return { board, currentPlayer: target === store[p] ? p : 3 - p }
}

function oracle(state, depth) {
  const { board, currentPlayer: p } = state
  const a = sumSide(board, 1)
  const b = sumSide(board, 2)
  const difference = board[6] - board[13]
  if (!a || !b) return { score: difference + a - b }
  if (!depth) return { score: difference }
  let best = { score: p === 1 ? -Infinity : Infinity }
  for (const pit of side[p].filter(i => board[i])) {
    const { score } = oracle(referenceMove(state, pit), depth - 1)
    if (p === 1 ? score > best.score : score < best.score) best = { score, pit }
  }
  return best
}

let moves = 0
let searches = 0
let terminals = 0
function check(state) {
  const { board, currentPlayer: p } = state
  if (!sumSide(board, 1) || !sumSide(board, 2)) {
    assert.equal(new game.MancalaAI(3).bestMove(state), null)
    terminals++
    return
  }
  Object.freeze(board)
  for (const pit of side[p].filter(i => board[i])) {
    const next = game.applyMove(state, pit)
    const expected = referenceMove(state, pit)
    assert.deepEqual(next.board, expected.board)
    assert.equal(next.nextPlayer, expected.currentPlayer)
    assert.equal(total(next.board), total(board))
    assert.equal(board[store[3 - p]], next.board[store[3 - p]])
    moves++
    if (!sumSide(next.board, 1) || !sumSide(next.board, 2)) {
      const swept = game.sweepRemainingStones(next.board)
      assert.equal(swept[6], next.board[6] + sumSide(next.board, 1))
      assert.equal(swept[13], next.board[13] + sumSide(next.board, 2))
      assert.equal(swept[6] + swept[13], total(board))
    }
  }
  for (const depth of [1, 2, 3]) {
    assert.equal(new game.MancalaAI(depth).bestMove(state), oracle(state, depth).pit)
    searches++
  }
}
const pits = [...side[1], ...side[2]]
function distribute(board, first, remaining) {
  for (const currentPlayer of [1, 2]) check({ board: board.slice(), currentPlayer })
  if (!remaining) return
  for (let i = first; i < pits.length; i++) {
    board[pits[i]]++
    distribute(board, i, remaining - 1)
    board[pits[i]]--
  }
}
distribute(Array(14).fill(0), 0, 3)
for (const p of [1, 2]) {
  for (const pit of side[p]) {
    for (const stones of [12, 13, 14, 26]) {
      const board = game.initBoard()
      board[pit] = stones
      check({ board, currentPlayer: p })
    }
  }
}
check({ board: game.initBoard(), currentPlayer: 1 })

const now = new Date()
const defaultSeason = now.getUTCFullYear() - Number(now.getUTCMonth() < 7)
for (const empty of [null, '', ' ', 'abc']) assert.equal(ats.parseSeason(empty), defaultSeason)
assert.equal(ats.parseSeason('2021'), 2021)
let atsCases = 0
for (const a of [null, -2, 0, 2]) for (const b of [null, -2, 0, 2]) {
  for (const secondWeek of [1, 2, null]) {
    const games = [a, b].map((spread, i) => ({
      week: i ? secondWeek : 1, game_time_utc: '2026-01-01', home_score: 10, away_score: 10,
      model_predictions: [{ my_spread: spread, asof_ts: null }]
    }))
    const { weekly, summary } = ats.buildPayload('NFL', 2026, games)
    for (const [key, value] of [['wins', 2], ['pushes', 0], ['losses', -2]]) {
      assert.equal(summary[key], [a, b].filter(x => x === value).length)
      assert.equal(total(weekly.map(w => w[key])), summary[key])
    }
    assert.equal(summary.gradedGames, [a, b].filter(x => x !== null).length)
    const risk = summary.wins + summary.losses
    assert.equal(summary.atsPct, risk ? summary.wins / risk : null)
    assert.equal(summary.roiPct, risk ? (summary.wins * (100 / 110) - summary.losses) / risk : null)
    atsCases++
  }
}
console.log({ moves, searches, terminals, atsCases })
