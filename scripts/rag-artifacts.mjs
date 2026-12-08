import fs from 'node:fs/promises'
import path from 'node:path'
import { createHash, randomUUID } from 'node:crypto'

export const hash = value => createHash('sha256').update(value).digest('hex')
export const digest = chunks => hash(JSON.stringify(chunks))
export const validVector = v => Array.isArray(v) && v.length === 768 && v.every(Number.isFinite)

export async function readManifest(root) {
  const manifest = JSON.parse(await fs.readFile(path.join(root, 'public/data/rag_manifest.json'), 'utf8'))
  if (!manifest.chunks?.length || manifest.digest !== digest(manifest.chunks)) throw new Error('Build a fresh RAG manifest')
  return manifest
}

export async function writeArtifact(file, data) {
  const tmp = file + '.' + randomUUID() + '.tmp'
  try {
    await fs.writeFile(tmp, JSON.stringify(data, null, 2) + '\n')
    await fs.rename(tmp, file)
  } finally { await fs.rm(tmp, { force: true }) }
}
