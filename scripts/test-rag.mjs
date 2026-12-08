// Fully local indexing, pgvector publication and deployment-version checks.
import test from 'node:test'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { vector } from '@electric-sql/pglite-pgvector'
import { readCorpus } from './rag-corpus.mjs'
import { digest, writeArtifact } from './rag-artifacts.mjs'
import { buildEmbeddings } from './build-rag-embeddings.mjs'
import { indexPayload } from './sync-rag-index.mjs'
import loadTs from './load-ts.cjs'
import runRetrieval from './eval-retrieval.cjs'
import profile from '../lib/chatbot/embedding-profile.cjs'

const root = process.cwd()
const vectorFor = text => Array.from({length: 768}, (_, i) => (i === text.length % 768 ? 1 : 0))
async function localPg() {
  const pg = new PGlite({ extensions: { vector } })
  await pg.exec('create role anon; create role authenticated; create role service_role bypassrls')
  const dir = path.join(root, 'supabase/migrations')
  for (const name of (await fs.readdir(dir)).filter(n => /portfolio_document/.test(n)).sort()) {
    await pg.exec('begin;' + await fs.readFile(path.join(dir, name), 'utf8') + 'commit;')
  }
  await pg.exec('grant usage on schema extensions to service_role; set role service_role;')
  return pg
}
const publish = (pg, p) => pg.query('select public.publish_portfolio_docs($1,$2,$3,$4) n',
  [JSON.stringify(p.passages), p.embedding_model, p.corpus_digest, p.generation])
const query = (pg, p) => pg.query('select * from public.search_published_portfolio_docs($1,$2,$3,$4,$5,$6)',
  [p.search_terms, p.query_vector && JSON.stringify(p.query_vector), p.embedding_model, p.project_scope, p.candidate_count, p.expected_digest])

test('published changes, vector reuse, failed writes, replay, stale builds and rollbacks', async t => {
  await fs.mkdir(path.join(root, '.next'), {recursive:true})
  const dir = await fs.mkdtemp(path.join(root, '.next/rag-test-'))
  t.after(() => fs.rm(dir, {recursive:true, force:true}))
  async function write(file, body) {
    const target = path.join(dir, file)
    await fs.mkdir(path.dirname(target), {recursive:true})
    await fs.writeFile(target, body)
  }
  await write('CNAME','example.org')
  await write('public/docs/visitors.txt','The pelicanquartz exhibit opens in April.')
  await write('docs/project-knowledge/note.md','## Release notes\nPublic document.')
  await write('docs/project-knowledge/private/local.md','private_canary')
  await write('docs/debug.txt','private_canary')
  await write('docs/project-knowledge/sports-edge/sync-state.md','## Sync metadata\nUpstream run id: cobalt\n## Current PGA event\nlive_canary')
  await write('.next/prerender-manifest.json', JSON.stringify({routes:{'/projects/matchpoint':{}}}))
  await write('.next/server/app/index.html','<article data-rag-card="lilac" id="lilac"><div data-rag-description><h3>Lilac</h3>Garden mapping</div><form>private_canary</form></article>')
  await write('.next/server/app/projects/matchpoint.html','<main><div><h1>MatchPoint</h1>Public project</div><section><h2>Architecture</h2>Unique sapphire lookup</section><section><h2>Live Monitoring Dashboard</h2>live_canary</section></main>')
  const manifestFile = path.join(dir, 'public/data/rag_manifest.json')
  const vectorFile = path.join(dir, 'public/data/rag_embeddings.json')
  await fs.mkdir(path.dirname(manifestFile))
  const build = async () => {
    const chunks = await readCorpus(dir)
    const manifest = {version:3, digest:digest(chunks), chunks}
    await writeArtifact(manifestFile, manifest)
    return manifest
  }
  const initial = await build()
  assert.doesNotMatch(JSON.stringify(initial), /private_canary|live_canary/)
  assert.ok(initial.chunks.some(c => c.source === 'https://example.org/#lilac' && c.content.includes('Garden mapping')))
  const embed = texts => Promise.resolve(texts.map(vectorFor))
  const previous = await buildEmbeddings(initial, null, embed)
  await writeArtifact(vectorFile, previous)
  const a = await indexPayload(dir, 10)
  const pg = await localPg()
  t.after(() => pg.close())
  await publish(pg, a)
  const results = (token, corpus, vec = null, model = a.embedding_model) => query(pg, {
    search_terms:[token], query_vector:vec, embedding_model:model, project_scope:'default', candidate_count:20, expected_digest:corpus.digest })
  assert.equal((await results('pelicanquartz', initial)).rows[0].source,'https://example.org/docs/visitors.txt')
  await write('public/docs/visitors.txt','The marigoldquartz exhibit opens in May.')
  await write('docs/project-knowledge/sports-edge/sync-state.md','## Sync metadata\nUpstream run id: indigo')
  await fs.unlink(path.join(dir,'docs/project-knowledge/note.md'))
  const next = await build()
  assert.notEqual(initial.digest, next.digest)
  await assert.rejects(indexPayload(dir,11), /Rebuild embeddings/)
  await assert.rejects(results('pelicanquartz',next), /revision is not indexed/)
  let attempt = 0
  const updated = await buildEmbeddings(next, previous, async texts => {
    assert.equal(texts.length,2)
    if (++attempt === 1) throw new Error('temporary provider error')
    return embed(texts)
  })
  assert.equal(attempt,2)
  for (const incompatible of [{revision:'other'}, {model:'other'}, {provider:'other'}, {taskType:'other'}]) {
    let count = 0
    await buildEmbeddings(next, {...previous, ...incompatible}, texts => {
      count += texts.length
      return embed(texts)
    })
    assert.equal(count,new Set(next.chunks.map(c => c.content)).size)
  }
  await writeArtifact(vectorFile, updated)
  const b = await indexPayload(dir, 11)
  await assert.rejects(publish(pg,{...b, passages:[{...b.passages[0],embedding:[1]}]}))
  assert.equal((await results('pelicanquartz',initial)).rows.length,1)
  await publish(pg,b)
  await publish(pg,b)
  assert.equal((await results('pelicanquartz',next)).rows.length,0)
  assert.equal((await results('marigoldquartz',next)).rows.length,1)
  assert.equal((await results('cobalt',next)).rows.length,0)
  assert.equal((await results('indigo',next)).rows.length,1)
  assert.equal((await pg.query("select count(*)::int n from public.portfolio_doc_chunks where source like '%/note.md'")).rows[0].n,0)
  assert.ok((await results('nohits',next,b.passages[0].embedding)).rows.some(r=>r.semantic_rank))
  assert.equal((await results('nohits',next,b.passages[0].embedding,'another model')).rows.length,0)
  await assert.rejects(publish(pg,a), /Superseded/)
  await assert.rejects(publish(pg,{...a, generation:11}), /conflicting/)
  await assert.rejects(results('marigoldquartz',initial), /revision is not indexed/)
  await pg.exec('reset role; set role anon')
  await assert.rejects(publish(pg,b), /permission denied/)
})

test('real site questions use the migrated database and an unmatched deployment serves bundled content', async t => {
  const pg = await localPg()
  t.after(() => pg.close())
  const {chunks, digest: hash} = JSON.parse(await fs.readFile('public/data/rag_manifest.json','utf8'))
  await publish(pg,{passages:chunks.map(c=>({...c, embedding:vectorFor(c.content)})),
    embedding_model:profile.key,corpus_digest:hash,generation:20})
  let requests = 0
  let mismatch = false
  process.env.RAG_SEARCH_BACKEND = 'postgres'
  const {searchDocs} = loadTs('lib/chatbot/tools/search-docs.ts', {
    '@/lib/chatbot/google': {getGoogleAccessToken:async()=>null},
    '@/lib/supabase': {supabase:{rpc:async (name, args) => {
      assert.equal(name,'search_published_portfolio_docs')
      const p = mismatch ? {...args, expected_digest:'0'.repeat(64)} : args
      const {rows} = await query(pg,p)
      requests++
      return {data:rows}
    }}}
  })
  assert.ok(await runRetrieval(searchDocs))
  assert.equal(requests,11)
  mismatch = true
  const result = await searchDocs({query:'What is the playable Mancala search depth?'})
  assert.match(result.snippets[0].excerpt,/8 plies/)
  assert.equal(requests,11)
})

test('upstream sync reconciles its generated files on replay', async t => {
  const dir = await fs.mkdtemp(path.join(root, '.next/upstream-test-'))
  t.after(() => fs.rm(dir, { recursive:true, force:true }))
  const docs = path.join(dir, 'docs/project-knowledge')
  const data = path.join(dir, 'public/data')
  const scripts = path.join(dir, 'scripts')
  await Promise.all([docs,data,scripts].map(p => fs.mkdir(p, { recursive:true })))
  const evidence = path.join(docs, 'evidence-register.md')
  const fallback = path.join(data, 'project_metrics_fallback.json')
  await fs.writeFile(evidence, '## Sports Edge\n<!-- BEGIN SYNC:sports-edge-derived -->\n<!-- END SYNC:sports-edge-derived -->')
  await fs.writeFile(fallback, '{}')
  await fs.copyFile('scripts/sync-sports-edge-docs.mjs',path.join(scripts,'sync.mjs'))
  await fs.writeFile(path.join(scripts,'upstream.cjs'), `
    global.fetch = async url => {
      const fixtures = {
        'performance_history.json': {generatedAt: '2026-01-01', records:[]},
        'current.json': {event:{name:'Mock PGA'}},
        'cache': [{type:'file', name:'public_predictions.meta.json', download_url:'https://fixture/meta'}],
        'meta': {n_sims:100}
      }
      const payload=fixtures[url.split('/').pop()]
      if (!payload) throw new Error('Unexpected URL')
      return {ok:true,json:async()=>payload}
    }`)
  const sync = () => execFileSync(process.execPath,['--require','./scripts/upstream.cjs','scripts/sync.mjs'],{
    cwd:dir, env:{PATH:process.env.PATH,SYNC_SOURCE:'fixture',SYNC_RUN_ID:'101'}, encoding:'utf8'
  })
  sync()
  const saved = await fs.readFile(fallback,'utf8')
  const generated = await fs.readFile(path.join(docs,'sports-edge/sync-state.md'),'utf8')
  assert.match(generated,/Upstream run id:\*\* 101/)
  assert.match(await fs.readFile(evidence,'utf8'),/public_predictions.meta.json/)
  assert.match(sync(),/No changes/)
  await fs.writeFile(fallback,'{}')
  sync()
  assert.equal(await fs.readFile(fallback,'utf8'),saved)
  assert.equal(await fs.readFile(path.join(docs,'sports-edge/sync-state.md'),'utf8'),generated)
})
