// Revision 1 includes legacy version-2 artifacts from the same Vertex model and task.
const model = process.env.VERTEX_AI_EMBEDDING_MODEL || 'text-embedding-004'
const revision = process.env.RAG_EMBEDDING_REVISION || '1'
const taskType = 'RETRIEVAL_DOCUMENT'
const provider = 'vertex-ai'
const key = JSON.stringify([provider, model, revision, taskType, 768])
const compatible = artifact => artifact?.provider === provider && artifact.model === model &&
  artifact.taskType === taskType && (artifact.revision ?? '1') === revision
module.exports = { model, revision, taskType, provider, key, compatible }
