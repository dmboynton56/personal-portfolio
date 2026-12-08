import { promises as fs } from 'fs'
import path from 'path'
import profile from '../embedding-profile.cjs'
import { supabase } from '@/lib/supabase'
import { getGoogleAccessToken } from '@/lib/chatbot/google'
import type {
  ChatScope,
  SearchDocsInput,
  SearchDocsOutput
} from '@/lib/chatbot/types'

type Passage = {
  id: string
  source: string
  title: string
  content: string
  part: number
}
type Candidate = Passage & {
  lexical_rank?: number | null
  semantic_rank?: number | null
  following?: string | null
}
type IndexedPassage = Passage & { section: number; scopes: ChatScope[]; embedding?: number[] }

const dataDir = path.join(process.cwd(), 'public', 'data')
const modelId = profile.model
const stopWords = new Set([
  'a',
  'an',
  'and',
  'are',
  'as',
  'at',
  'be',
  'by',
  'for',
  'from',
  'has',
  'have',
  'how',
  'i',
  'in',
  'is',
  'it',
  'of',
  'on',
  'or',
  'our',
  'that',
  'the',
  'this',
  'to',
  'what',
  'when',
  'where',
  'which',
  'with',
  'you',
  'your'
])

const queryEmbeddingCache = new Map<string, { embedding: number[]; expiresAt: number }>()
const tokenize = (text: string) => Array.from(new Set(
  text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .match(/[a-z0-9_]+/g)?.filter(token => !stopWords.has(token)) ?? []
))

type Manifest = { digest: string; chunks: IndexedPassage[] }
let manifestCache: Promise<Manifest> | undefined
const manifest = () => manifestCache ??= fs.readFile(path.join(dataDir, 'rag_manifest.json'), 'utf8')
  .then(raw => JSON.parse(raw) as Manifest)
  .catch(error => { manifestCache = undefined; throw error })
let indexCache: Promise<IndexedPassage[]> | undefined
async function loadIndex(): Promise<IndexedPassage[]> {
  const { chunks } = await manifest()
  try {
    const artifact = JSON.parse(await fs.readFile(path.join(dataDir, 'rag_embeddings.json'), 'utf8'))
    if (profile.compatible(artifact)) {
      const byId = new Map<string, IndexedPassage>(artifact.chunks.map((c: IndexedPassage) => [c.id, c]))
      for (const chunk of chunks) {
        const saved = byId.get(chunk.id)
        if (saved?.content === chunk.content && saved.embedding?.length === 768 && saved.embedding.every(Number.isFinite)) chunk.embedding = saved.embedding
      }
    }
  } catch { /* The text index also works without an embedding artifact. */ }
  return chunks
}

const cosineSimilarity = (a: number[], b: number[]) => {
  let dot = 0
  let normA = 0
  let normB = 0

  for (let index = 0; index < a.length; index += 1) {
    dot += a[index] * b[index]
    normA += a[index] * a[index]
    normB += b[index] * b[index]
  }

  if (!normA || !normB) return 0
  return dot / (Math.sqrt(normA) * Math.sqrt(normB))
}

const embedQuery = async (message: string): Promise<number[]> => {
  const cacheKey = message.toLowerCase().trim()
  const cached = queryEmbeddingCache.get(cacheKey)
  if (cached && cached.expiresAt > Date.now()) return cached.embedding

  const projectId =
    process.env.VERTEX_AI_PROJECT ||
    process.env.GCP_PROJECT_ID ||
    process.env.BIGQUERY_PROJECT_ID
  const location = process.env.VERTEX_AI_LOCATION || process.env.GCP_LOCATION || 'us-central1'
  if (!projectId) throw new Error('Missing Google project id for query embeddings.')

  const accessToken = await getGoogleAccessToken()
  if (!accessToken) throw new Error('Missing Google access token for query embeddings.')

  const endpoint = `https://${location}-aiplatform.googleapis.com/v1/projects/${projectId}/locations/${location}/publishers/google/models/${modelId}:predict`
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      instances: [{ content: message, task_type: 'RETRIEVAL_QUERY' }]
    }),
    signal: AbortSignal.timeout(10000)
  })

  if (!response.ok) {
    throw new Error(
      `Query embedding request failed (${response.status})`
    )
  }

  const payload = await response.json()
  const prediction = payload.predictions?.[0]
  const embedding =
    prediction?.embeddings?.values || prediction?.values || prediction?.embedding
  if (!Array.isArray(embedding) || embedding.length !== 768 || !embedding.every(Number.isFinite)) {
    throw new Error('Query embedding response did not include a vector.')
  }

  if (queryEmbeddingCache.size >= 256) {
    const oldest = queryEmbeddingCache.keys().next().value
    if (oldest !== undefined) queryEmbeddingCache.delete(oldest)
  }
  queryEmbeddingCache.set(cacheKey, {
    embedding,
    expiresAt: Date.now() + 5 * 60 * 1000
  })
  return embedding
}

const toOutput = (
  chunks: Array<{ source: string; title: string; content: string }>
): SearchDocsOutput => ({
  snippets: chunks.map((chunk) => ({
    title: chunk.title,
    source: chunk.source,
    excerpt: chunk.content
  })),
  citations: chunks.map((chunk) => ({
    type: 'doc',
    title: chunk.title,
    source: chunk.source,
    url: chunk.source.startsWith('docs/')
      ? `https://github.com/dmboynton56/personal-portfolio/blob/${process.env.VERCEL_GIT_COMMIT_SHA || 'main'}/${chunk.source.split('/').map(encodeURIComponent).join('/')}`
      : chunk.source,
    snippet: chunk.content.slice(0, 280)
  }))
})

const isMethodologyQuery = (query: string) =>
  /\b(why|how|explain|method|methodology|risk|limitation|architecture|feature|calibration)\b/i.test(
    query
  )

const isSchemaQuery = (query: string) =>
  /\b(schema|bigquery|join|recipe|spread|cover|ats|warehouse|sql|table|column)\b/i.test(
    query
  )

const isPortfolioOverviewQuery = (query: string) =>
  /\b(portfolio|showcases?|projects?\b|work samples?|case studies?|flagships?|deep dives?|carousel|on this site|this site)\b/i.test(
    query
  ) ||
  /\bwhat\b.*\b(include|projects?|showcase|built|offer|have)\b/i.test(query)

const isSiteProfileQuery = (query: string) =>
  /\b(who is|who's|about (me|you|drew)|background|bio|engineer|contact|reach|hire|hiring|email|e-mail|phone|linkedin|github|social|resume|résumé|cv)\b/i.test(
    query
  ) ||
  /\bdrew\b/i.test(query) ||
  /\bboynton\b/i.test(query)

const isResumeQuery = (query: string) =>
  /\b(resume|résumé|cv|curriculum vitae)\b/i.test(query) ||
  /\b(download|view|open|get)\b.*\b(pdf|resume|résumé|cv)\b/i.test(query) ||
  /\b(pdf)\b.*\b(download|view|open|get)\b/i.test(query)

const isProjectCatalogQuery = (query: string) =>
  /\b(sports edge|llm advisor|matchpoint|nba|hall of fame|hof|mancala|simple fitness|housecluster|heatmap|ictml|flagship|carousel|project)\b/i.test(
    query
  )

const sourceBoost = (source: string, query: string, title = '') => {
  if (/Portfolio projects on the homepage/i.test(title) && isPortfolioOverviewQuery(query)) return 16
  if (source.startsWith('https://') && /mancala/i.test(title) && /mancala/i.test(query)) return 24
  const projectNames = [
    ['matchpoint', /\bmatchpoint\b/i],
    ['sports-edge', /\bsports[ -]edge\b/i],
    ['llm-advisor', /\bllm[ -]advisor\b/i],
    ['nba-hof', /\bnba[ -]hof\b|\bhall of fame\b/i]
  ] as const
  if (projectNames.some(([slug, pattern]) =>
    pattern.test(query) && source.includes(`/${slug}/`)
  )) return 16 + (/^what is\b/i.test(title) ? 10 : /notes for assistants/i.test(title) ? -12 : 0)
  if (isResumeQuery(query)) {
    if (source === 'docs/project-knowledge/drew-resume.md') return 12
    if (source === 'docs/project-knowledge/site-profile.md') return 6
  }
  if (isSiteProfileQuery(query)) {
    if (source === 'docs/project-knowledge/site-profile.md') return 10
    if (source === 'docs/project-knowledge/drew-resume.md') return 4
    if (source.startsWith('docs/project-knowledge/sports-edge/')) return -4
    if (source.startsWith('docs/project-knowledge/llm-advisor/')) return -3
    if (source.startsWith('docs/project-knowledge/nba-hof')) return -3
    if (source.startsWith('docs/project-knowledge/matchpoint/')) return -3
  }
  if (isPortfolioOverviewQuery(query) || isProjectCatalogQuery(query)) {
    if (source === 'docs/project-knowledge/question-index.md') return 2
    if (source === 'docs/project-knowledge/site-profile.md') return 1
  }
  if (isSchemaQuery(query)) {
    if (source === 'docs/warehouse-schema.txt') return 6
    if (source === 'docs/metric-definitions.txt') return 5
    if (source === 'docs/data-dictionary.txt') return 3
  }
  if (!isMethodologyQuery(query)) return 0
  if (source === 'docs/data-dictionary.txt') return -2
  if (source === 'docs/metric-definitions.txt') return 4
  if (source.includes('/project-knowledge/')) return 3
  if (source.includes('/model-cards/')) return 2
  return 0
}

async function localCandidates(scope: ChatScope, terms: string[], vector: number[] | null, limit: number) {
  indexCache ??= loadIndex().catch(error => { indexCache = undefined; throw error })
  const chunks = (await indexCache).filter(c => c.scopes.includes(scope))
  const passages = chunks.map(chunk => ({
    chunk, title: new Set(tokenize(chunk.title)), body: new Set(tokenize(chunk.content))
  }))
  const weights = terms.map(term => {
    const count = passages.filter(p => p.title.has(term) || p.body.has(term)).length
    return Math.log(1 + chunks.length / (count + 1))
  })
  const lexical = passages.map(({ chunk, title, body }) => ({
    chunk, score: terms.reduce((sum, term, i) =>
      sum + weights[i] * (Number(body.has(term)) + 2 * Number(title.has(term))), 0)
  })).filter(hit => hit.score > 0)
  const semantic = vector ? chunks.filter(c => c.embedding).map(chunk => ({
    chunk, score: cosineSimilarity(vector, chunk.embedding!)
  })).filter(hit => hit.score > 0.55) : []
  const candidates = new Map<string, Candidate>()
  const byId = new Map(chunks.map(c => [c.id, c]))
  for (const [hits, rank] of [[lexical, 'lexical_rank'], [semantic, 'semantic_rank']] as const) {
    hits.sort((a, b) => b.score - a.score || a.chunk.id.localeCompare(b.chunk.id))
    hits.slice(0, limit).forEach(({ chunk }, i) => {
      const candidate = candidates.get(chunk.id) || {
        ...chunk, following: byId.get(`${chunk.source}#${chunk.section}.${chunk.part + 1}`)?.content
      }
      candidates.set(chunk.id, { ...candidate, [rank]: i + 1 })
    })
  }
  return Array.from(candidates.values())
}

function resolveQuery(input: SearchDocsInput) {
  const previous = input.history?.filter(turn => turn.role === 'user' && turn.content !== input.query).at(-1)
  if (previous && /\b(that|those|which ones|it|they|them)\b/i.test(input.query)) {
    return previous.content.slice(-400) + ' ' + input.query
  }
  return input.query
}

function fuse(candidates: Candidate[], query: string, limit: number) {
  const reciprocal = (rank?: number | null) => rank ? 1 / (12 + Number(rank)) : 0
  const score = (c: Candidate) => reciprocal(c.lexical_rank) + reciprocal(c.semantic_rank) +
    sourceBoost(c.source, query, c.title) * 0.003
  const ranked = candidates.sort((a, b) => score(b) - score(a) || a.id.localeCompare(b.id))
  const selected: Passage[] = []
  const covered = new Set<string>()
  for (const c of ranked) {
    if (covered.has(c.id)) continue
    let content = c.content
    if (c.following) {
      // The next passage starts within the final 400 characters of this one.
      let overlap = Math.min(400, c.following.length, content.length)
      while (overlap && !content.endsWith(c.following.slice(0, overlap))) overlap--
      content += (overlap ? '' : '\n') + c.following.slice(overlap)
      covered.add(c.id.replace(/\.\d+$/, '.' + (c.part + 1)))
    }
    selected.push({ ...c, content, title: c.title + (c.part || c.following ? ` (part ${c.part + 1})` : '') })
    if (selected.length === limit) break
  }
  return toOutput(selected)
}

export const searchDocs = async (input: SearchDocsInput): Promise<SearchDocsOutput> => {
  const query = resolveQuery(input)
  const queryTerms = tokenize(input.query)
  const terms = tokenize(input.project && query !== input.query
    ? query.replace(/\b(nba|hall of fame|predictor|sports edge|llm advisor|matchpoint)\b/gi, '')
    : query)
  if (!terms.length) return toOutput([])
  const limit = Math.min(20, Math.max(1, input.topK ?? 4))
  const pool = Math.max(24, limit * 4)
  const scope = input.project || 'default'
  const vector = await embedQuery(query).catch(() => null)
  if (process.env.RAG_SEARCH_BACKEND === 'postgres' && supabase) {
    try {
      const { data, error } = await supabase.rpc('search_published_portfolio_docs', {
        expected_digest: (await manifest()).digest,
        search_terms: terms, query_vector: vector, embedding_model: profile.key,
        project_scope: scope, candidate_count: pool
      })
      if (error) throw error
      return fuse(data ?? [], input.query, limit)
    } catch {
      console.warn('Postgres document search unavailable, using the bundled index.')
    }
  }
  // Within a project, the larger lexical pool needs only the follow-up's own
  // terms. Postgres also uses context to satisfy its multi-term evidence gate.
  const localTerms = input.project && queryTerms.length >= 2 ? queryTerms : terms
  return fuse(await localCandidates(scope, localTerms, vector, pool), input.query, limit)
}
