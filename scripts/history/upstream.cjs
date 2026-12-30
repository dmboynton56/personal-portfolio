// Preloaded only in the disposable sync process. Never use the host environment.
const assert = require('node:assert/strict')
const fixtures = {
  'performance_history.json': { generatedAt: '2026-12-28', records: [] },
  'current.json': { event: { name: 'Fixture' } },
  cache: [{ type: 'file', name: 'public_predictions.meta.json', download_url: 'https://fixture/meta' }],
  meta: { n_sims: 100 }
}
global.fetch = async (url, options) => {
  const key = new URL(url).pathname.split('/').pop()
  const auth = new Headers(options.headers).get('authorization')
  if (key === 'cache') {
    assert.equal(url, 'https://api.github.com/repos/dmboynton56/sports-edge/contents/data-core/notebooks/cache')
    if (!auth) return new Response(null, { status: 403, statusText: 'rate limit exceeded' })
    assert.equal(auth, 'Bearer fixture')
    assert.equal(options.redirect, 'error')
  } else {
    assert.equal(auth, null, 'Do not forward workflow credentials to downloads')
  }
  assert.ok(Object.hasOwn(fixtures, key))
  return Response.json(fixtures[key])
}
