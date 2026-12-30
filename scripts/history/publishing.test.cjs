const assert = require('node:assert/strict')
const { execFileSync, spawnSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const yaml = require('js-yaml')

const replay = process.env.HISTORY_REPLAY === '1'
const read = (file, revision) => replay
  ? execFileSync('git', ['show', revision + ':' + file], { encoding: 'utf8' })
  : fs.readFileSync(file, 'utf8')

function fixture(t) {
  fs.mkdirSync('.next', { recursive: true })
  const cwd = fs.mkdtempSync(path.resolve('.next/history-'))
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }))
  function write(file, data) {
    const name = path.join(cwd, file)
    fs.mkdirSync(path.dirname(name), { recursive: true })
    fs.writeFileSync(name, data)
  }
  function run(args, env = {}) {
    const result = spawnSync(process.execPath, args, { cwd, env, encoding: 'utf8', timeout: 15000 })
    if (result.error) throw result.error
    assert.equal(result.signal, null)
    return result
  }
  return { cwd, write, run }
}

test('Sports Edge sync survives exhausted anonymous PGA listing quota', t => {
  const { cwd, write, run } = fixture(t)
  const workflow = yaml.load(read('.github/workflows/sync-sports-edge-docs.yml', '4460c5b'))
  const step = workflow.jobs.sync.steps.find(s => s.run === 'npm run sync:sports-edge-docs')
  const env = {}
  if (step.env.GITHUB_TOKEN === '${{ github.token }}') env.GITHUB_TOKEN = 'fixture'
  write('sync/sync.mjs', read('scripts/sync-sports-edge-docs.mjs', '4460c5b'))
  const evidence = 'docs/project-knowledge/evidence-register.md'
  write(evidence, '<!-- BEGIN SYNC:sports-edge-derived -->\n<!-- END SYNC:sports-edge-derived -->')
  write('public/data/project_metrics_fallback.json', '{}')
  const result = run(['--require', require.resolve('./upstream.cjs'), 'sync/sync.mjs'], env)
  assert.equal(result.status, 0, result.stderr)
  assert.match(fs.readFileSync(path.join(cwd, evidence), 'utf8'), /public_predictions\.meta\.json/)
})

test('a regenerated embedding artifact can be staged from a clean checkout', t => {
  const { cwd, write } = fixture(t)
  const artifact = 'public/data/rag_embeddings.json'
  write('.gitignore', read('.gitignore', 'c37bae2'))
  write(artifact, '{}')
  const git = (...args) => execFileSync('git', args, {
    cwd, env: { PATH: process.env.PATH, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' },
    stdio: 'pipe'
  })
  git('init', '--quiet')
  git('add', '--dry-run', artifact)
  if (!replay) execFileSync('git', ['ls-files', '--error-unmatch', artifact])
})

function manifestFixture(t) {
  const { cwd, write, run } = fixture(t)
  const builder = 'scripts/build-rag-manifest.mjs'
  if (replay) write(builder, read(builder, '539e89b'))
  write('CNAME', 'example.org')
  write('.next/prerender-manifest.json', '{"routes":{}}')
  write('.next/server/app/index.html',
    '<article id="demo" data-rag-card="demo"><div data-rag-description><h3>Demo</h3>Published project</div></article>')
  const output = 'public/data/rag_manifest.json'
  write(output, 'previous index')
  return {
    cwd,
    build: () => run([replay ? builder : path.resolve(builder)]),
    index: () => fs.readFileSync(path.join(cwd, output), 'utf8')
  }
}

test('missing docs fails without replacing the previous manifest', t => {
  const { build, index } = manifestFixture(t)
  const result = build()
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /ENOENT.*docs/)
  assert.equal(index(), 'previous index')
})

test('present but empty docs permits indexing a published site', t => {
  const { cwd, build, index } = manifestFixture(t)
  fs.mkdirSync(path.join(cwd, 'docs'))
  if (replay) {
    const candidate = require('../../audit/instructions/candidates.json').find(c => c.case === 'K')
    execFileSync('patch', ['-p0', '-s'], { cwd, input: candidate.diff })
  }
  const result = build()
  assert.equal(result.status, 0, result.stderr)
  assert.ok(JSON.parse(index()).chunks.some(c => c.content.includes('Published project')))
})

test('LLM Advisor overview and case study agree on the documented default model', () => {
  for (const file of ['docs/project-knowledge/llm-advisor/overview.md', 'app/projects/llm-advisor/page.tsx']) {
    const text = read(file, 'f29aa19')
    assert.ok(/OpenAI gpt-5\.4-nano/i.test(text), file + ' missing the documented default')
    assert.ok(!/Gemini/i.test(text), file + ' still names the old provider')
  }
})
