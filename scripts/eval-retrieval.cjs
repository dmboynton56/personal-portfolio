const assert = require('node:assert/strict')
const loadTs = require('./load-ts.cjs')
const { chunks } = require('../public/data/rag_manifest.json')

// Each positive case needs the cited source AND supporting text in a top-four passage.
const cases = [
  ['contact', 'How can I contact Drew?', null, 'site-profile.md', 'gmail.com'],
  ['resume', 'Where can I download a PDF of the CV?', 'matchpoint', 'drew-resume.md', '/docs/drew-boynton-resume-2026.pdf'],
  ['exact identifier', 'What is llm_advisor_runtime_heartbeats used for?', 'llm-advisor', 'architecture.md', 'loop freshness'],
  ['score recipe', 'How do I calculate cover_margin?', 'sports-edge', 'warehouse-schema.txt', 'actual_margin + p.predicted_spread'],
  ['paraphrase', 'Where are job postings kept separately from candidate accounts?', 'matchpoint', '/matchpoint/', 'Turso'],
  ['follow-up', 'Which ones measure peak performance?', 'nba-hof', 'nba-hof-xgboost.txt', 'peakBPM', 'What features does the Hall of Fame predictor use?'],
  ['dataset', 'Does the player pool include retired players?', 'nba-hof', 'nba-hof-xgboost.txt', 'active and retired players'],
  ['playable depth', 'What is the playable Mancala search depth?', null, '/#', '8 plies'],
  ['project card', 'What technology is used in Advanced Data Cluster Sorting?', null, '/#', 'Gaussian Mixture Models'],
  ['case-study table', 'What is the compensation weight in the MatchPoint two-stage matching table?', 'matchpoint', '/projects/matchpoint/', 'Compensation 7.5%'],
  ['out of scope', 'Sourdough levain hydration percentages?', 'matchpoint', null]
]

async function run(searchDocs) {
  let hits = 0
  const times = []
  for (const [name, query, project, source, evidence, previous] of cases) {
    const start = performance.now()
    const result = await searchDocs({
      query, project: project ?? undefined, topK: 4,
      history: previous ? [{ role: 'user', content: previous }] : []
    })
    times.push(performance.now() - start)
    assert.ok(result.snippets.length <= 4)
    result.snippets.forEach((snippet, index) => {
      assert.equal(result.citations[index]?.source, snippet.source)
      assert.equal(result.citations[index]?.title, snippet.title)
      assert.ok(chunks.some(chunk =>
        chunk.scopes.includes(project || 'default') && chunk.source === snippet.source &&
        snippet.excerpt.startsWith(chunk.content)
      ), 'Returned passage outside the requested scope or out of date')
    })
    const found = source
      ? result.snippets.some(s => s.source.includes(source) && s.excerpt.includes(evidence))
      : result.snippets.length === 0
    hits += Number(found)
    console.log(found ? 'PASS' : 'MISS', name, ...(found ? [] : result.snippets.map(s => s.title)))
  }
  times.sort((a, b) => a - b)
  const middle = Math.floor(times.length / 2)
  const median = (times[middle] + times[Math.floor((times.length - 1) / 2)]) / 2
  console.log(`${hits}/${cases.length} cases passed, median ${Math.round(median)} ms`)
  return hits === cases.length
}

async function main() {
  const mocks = {}
  const lexical = process.argv.includes('--lexical')
  if (lexical) mocks['@/lib/chatbot/google'] = { getGoogleAccessToken: async () => null }

  let completed = 0
  if (process.env.RAG_SEARCH_BACKEND === 'postgres') {
    const { supabase } = loadTs('lib/supabase.ts')
    assert.ok(supabase, 'Configure the Supabase client before evaluating Postgres')
    // A local fallback can serve a visitor, but cannot verify a database rollout.
    mocks['@/lib/supabase'] = { supabase: { rpc: async (name, args) => {
      const result = await supabase.rpc(name, args)
      if (result.error) console.error('Database retrieval failed', result.error.code)
      if (!result.error && (lexical || args.query_vector?.length === 768)) completed++
      return result
    } } }
  }
  const ok = await run(loadTs('lib/chatbot/tools/search-docs.ts', mocks).searchDocs)
  if (process.env.RAG_SEARCH_BACKEND === 'postgres') {
    assert.equal(completed, cases.length, 'Every case must exercise the configured database search')
  }
  if (!ok) process.exitCode = 1
}

module.exports = run
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1 })
