#!/usr/bin/env node
/**
 * Builds public/data/rag_embeddings.json from the local docs corpus.
 *
 * Auth:
 * - GOOGLE_APPLICATION_CREDENTIALS for local ADC/service-account files, or
 * - GCP_SERVICE_ACCOUNT_JSON / GCP_SERVICE_ACCOUNT_JSON_BASE64 for CI.
 */
import fs from 'fs/promises'
import { pathToFileURL } from 'node:url'
import path from 'path'
import { fileURLToPath } from 'url'
import { hash, validVector, readManifest, writeArtifact } from './rag-artifacts.mjs'
import { GoogleAuth } from 'google-auth-library'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.join(__dirname, '..')

const outPath = path.join(root, 'public', 'data', 'rag_embeddings.json')

async function loadEnvFile(filePath) {
  try {
    const raw = await fs.readFile(filePath, 'utf8')
    raw.split(/\r?\n/).forEach((line) => {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) return

      const separator = trimmed.indexOf('=')
      if (separator === -1) return

      const key = trimmed.slice(0, separator).trim()
      let value = trimmed.slice(separator + 1).trim()
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1)
      }
      if (key && process.env[key] === undefined) process.env[key] = value
    })
  } catch {
    // Optional local convenience only.
  }
}

await loadEnvFile(path.join(root, '.env.local'))
await loadEnvFile(path.join(root, '.env'))

const projectId = process.env.VERTEX_AI_PROJECT || process.env.GCP_PROJECT_ID || process.env.BIGQUERY_PROJECT_ID
const location = process.env.VERTEX_AI_LOCATION || process.env.GCP_LOCATION || 'us-central1'
const { default: profile } = await import('../lib/chatbot/embedding-profile.cjs')
const { model, taskType } = profile
const batchSize = Number.parseInt(process.env.RAG_EMBEDDING_BATCH_SIZE || '16', 10)


function parseJsonCredentials(raw) {
  if (!raw?.trim()) return undefined
  const parsed = JSON.parse(raw)
  if (parsed.private_key) parsed.private_key = parsed.private_key.replace(/\\n/g, '\n')
  return parsed
}

function googleAuth() {
  const credentials =
    parseJsonCredentials(process.env.GCP_SERVICE_ACCOUNT_JSON) ||
    parseJsonCredentials(
      process.env.GCP_SERVICE_ACCOUNT_JSON_BASE64
        ? Buffer.from(process.env.GCP_SERVICE_ACCOUNT_JSON_BASE64, 'base64').toString('utf8')
        : undefined
    )

  return new GoogleAuth({
    scopes: ['https://www.googleapis.com/auth/cloud-platform'],
    credentials
  })
}

async function prepareCredentialFileEnv() {
  const credentialPath = process.env.GOOGLE_APPLICATION_CREDENTIALS
  if (!credentialPath?.trim()) return

  if (process.platform !== 'win32' && /^[a-z]:[\\/]/i.test(credentialPath)) {
    console.warn('Ignoring GOOGLE_APPLICATION_CREDENTIALS because it is a Windows path in this environment.')
    delete process.env.GOOGLE_APPLICATION_CREDENTIALS
    return
  }

  const resolvedPath = path.isAbsolute(credentialPath) ? credentialPath : path.resolve(root, credentialPath)
  try {
    await fs.access(resolvedPath)
    process.env.GOOGLE_APPLICATION_CREDENTIALS = resolvedPath
  } catch {
    console.warn('Ignoring GOOGLE_APPLICATION_CREDENTIALS because the file is not readable in this environment.')
    delete process.env.GOOGLE_APPLICATION_CREDENTIALS
  }
}

async function getAccessToken() {
  await prepareCredentialFileEnv()
  const auth = googleAuth()
  const token = await auth.getAccessToken()
  if (!token) throw new Error('Unable to obtain a Google access token for Vertex AI embeddings.')
  return token
}

async function embedBatch(texts, accessToken) {
  const endpoint = `https://${location}-aiplatform.googleapis.com/v1/projects/${projectId}/locations/${location}/publishers/google/models/${model}:predict`
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      instances: texts.map((content) => ({ content, task_type: taskType }))
    }),
    signal: AbortSignal.timeout(30000)
  })

  if (!response.ok) {
    throw new Error(`Vertex embedding request failed (${response.status}): ${await response.text()}`)
  }

  const payload = await response.json()
  return (payload.predictions || []).map((prediction) => prediction.embeddings?.values || prediction.values || prediction.embedding)
}

async function withRetry(fn, attempts = 3) {
  let lastError
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await fn()
    } catch (error) {
      lastError = error
      if (attempt === attempts) break
      await new Promise((resolve) => setTimeout(resolve, 750 * attempt))
    }
  }
  throw lastError
}

function chunkArray(values, size) {
  const chunks = []
  for (let i = 0; i < values.length; i += size) chunks.push(values.slice(i, i + size))
  return chunks
}

export async function buildEmbeddings(manifest, previous, embed, profileUsed = profile) {
  const { chunks } = manifest
  const vectors = new Map()
  if (profileUsed.compatible(previous)) {
    for (const chunk of previous.chunks) {
      if (validVector(chunk.embedding)) vectors.set(hash(chunk.content), chunk.embedding)
    }
  }
  const missing = [...new Map(chunks.filter(c => !vectors.has(c.contentHash)).map(c => [c.contentHash, c])).values()]
  for (const batch of chunkArray(missing, batchSize > 0 ? batchSize : 16)) {
    const embeddings = await withRetry(async () => {
      const result = await embed(batch.map(c => c.content))
      if (result.length !== batch.length || result.some(v => !validVector(v))) throw new Error('Embedding response shape mismatch')
      return result
    })
    batch.forEach((chunk, i) => vectors.set(chunk.contentHash, embeddings[i]))
  }
  return { version: 3, provider: profileUsed.provider, model: profileUsed.model, revision: profileUsed.revision,
    taskType: profileUsed.taskType, digest: manifest.digest,
    chunks: chunks.map(({ id, source, title, content, contentHash }) => ({
      id, source, title, content, embedding: vectors.get(contentHash)
    })) }
}

async function main() {
  const manifest = await readManifest(root)
  let previous
  try { previous = JSON.parse(await fs.readFile(outPath, 'utf8')) }
  catch (error) { if (error.code !== 'ENOENT') throw error }
  let token
  const artifact = await buildEmbeddings(manifest, previous, async texts => {
    if (!projectId) throw new Error('Missing Vertex AI project for new passages')
    token ??= await getAccessToken()
    return embedBatch(texts, token)
  })
  await writeArtifact(outPath, artifact)
  console.log(`Built embeddings for ${artifact.chunks.length} passages`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()
