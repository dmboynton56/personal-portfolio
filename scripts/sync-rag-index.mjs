import { pathToFileURL } from 'node:url'
import fs from 'node:fs/promises'
import { createClient } from '@supabase/supabase-js'
import profile from '../lib/chatbot/embedding-profile.cjs'
import { readManifest, validVector } from './rag-artifacts.mjs'

export async function indexPayload(root, generation) {
  if (!Number.isSafeInteger(generation) || generation < 1) throw new Error('A positive main-branch generation is required')
  const artifact = JSON.parse(await fs.readFile(root + '/public/data/rag_embeddings.json', 'utf8'))
  const manifest = await readManifest(root)
  if (!profile.compatible(artifact) || artifact.digest !== manifest.digest) throw new Error('Rebuild embeddings for this manifest and model')
  const byId = new Map(artifact.chunks.map(c => [c.id, c]))
  const passages = manifest.chunks.map(c => {
    const saved = byId.get(c.id)
    if (saved?.content !== c.content || !validVector(saved.embedding)) throw new Error('Rebuild embeddings for ' + c.id)
    return { ...c, embedding: saved.embedding }
  })
  return { passages, embedding_model: profile.key, corpus_digest: manifest.digest, generation }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const payload = await indexPayload(process.cwd(), Number(process.env.RAG_SOURCE_GENERATION))
  const client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
  const { data, error } = await client.rpc('publish_portfolio_docs', payload)
  if (error) throw new Error(error.message)
  if (data !== payload.passages.length) throw new Error('Published row count mismatch')
  console.log(`Published ${data} passages for ${payload.corpus_digest}`)
}
