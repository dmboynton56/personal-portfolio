const assert = require('node:assert/strict')
const test = require('node:test')
const load = require('../perf/load.cjs')

// Replay the pre-PR #7 route, scopes, search and warehouse code with the same
// local corpus as the current run. Stub only the external service boundaries.
const revision = process.env.HISTORY_REPLAY === '1' ? '9431ffc' : undefined
process.env.RAG_SEARCH_BACKEND = 'local'
process.env.BIGQUERY_PROJECT_ID = 'fixture'
global.fetch = async () => { throw new Error('Unexpected network request') }

function chat(generateGeminiText, BigQuery) {
  const { POST } = load('app/api/chat/route.ts', [], {
    '@/lib/chatbot/google': {
      getGoogleAccessToken: async () => null,
      getGoogleCredentials: async () => undefined,
      getGeminiModelId: () => 'fixture',
      generateGeminiText
    },
    '@/lib/supabase': { supabase: null },
    '@/lib/chatbot/tools/get-model-metrics': {},
    '@google-cloud/bigquery': { BigQuery }
  }, revision)
  return body => POST(new Request('http://localhost/api/chat', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  }))
}

test('MatchPoint starter supplies project evidence to synthesis and cites it first', async () => {
  let prompt
  const post = chat(async input => { prompt = input.prompt; return null })
  const response = await post({ message: 'Tell me about MatchPoint' })
  assert.equal(response.status, 200)
  const { answer, citations } = await response.json()
  assert.match(citations[0].source, /\/matchpoint\//)
  assert.ok(prompt.includes(citations[0].source))
  assert.match(prompt.split('TOOL EVIDENCE:').at(-1), /job search/i)
  assert.match(answer, /job search/i)
})

test('invalid home_score SQL stays unavailable after one failed repair', async () => {
  const badSql = 'SELECT AVG(home_score) FROM `fixture.raw_nba_game_logs`'
  const prompts = []
  const validations = []
  const executions = []
  function invalidColumn() {
    throw Object.assign(new Error('Unrecognized name: home_score'), { code: 400 })
  }
  class BigQuery {
    async createQueryJob(options) { validations.push(options); invalidColumn() }
    async query(options) { executions.push(options); invalidColumn() }
  }
  const post = chat(async ({ prompt }) => {
    prompts.push(prompt)
    // Repeating the invalid SQL must not hand the failure to answer synthesis.
    return prompt.includes('TOOL EVIDENCE:') ? 'The query returned no rows.' : badSql
  }, BigQuery)
  const response = await post({ scope: 'sports-edge', message: 'Average NBA home score in 2025?' })
  assert.equal(response.status, 200)
  const { answer } = await response.json()
  assert.doesNotMatch(answer, /no rows|no data/i)
  assert.match(answer, /could not complete|unavailable/i)
  assert.equal(executions.length, 0)
  assert.equal(prompts.length, 2)
  assert.match(prompts[1], /Unrecognized name: home_score/)
  assert.ok(prompts[1].includes(badSql))
  assert.equal(validations.length, 2)
  assert.ok(validations.every(v => v.dryRun && v.query.includes(badSql)))
})

test('numeric message returns 400 without leaking an exception or calling synthesis', async () => {
  let calls = 0
  const post = chat(async () => { calls++; return null })
  const response = await post({ message: 12 })
  assert.equal(response.status, 400)
  assert.doesNotMatch((await response.json()).error, /trim|TypeError|stack|not a function/i)
  assert.equal(calls, 0)
})
