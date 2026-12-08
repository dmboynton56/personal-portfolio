import path from 'node:path'
import { readCorpus } from './rag-corpus.mjs'
import { digest, writeArtifact } from './rag-artifacts.mjs'

const chunks = await readCorpus(process.cwd())
await writeArtifact(path.resolve('public/data/rag_manifest.json'), { version: 3, digest: digest(chunks), chunks })
console.log(`Indexed ${chunks.length} passages from ${new Set(chunks.map(c => c.source)).size} sources`)
