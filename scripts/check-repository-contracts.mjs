// Run from the repository root after installing the application's dependencies.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import ts from 'typescript'

const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0')
const artifacts = tracked.filter(file => /\.(ipynb|onnx|safetensors|joblib|pth|pt|pkl|pickle|h5|keras)$/i.test(file))
assert.deepEqual(artifacts, [], 'Keep source notebooks and serialized models in their owning project')

// Exercise Next's redirect through the existing legacy page entry point.
const route = resolve('app/projects/ictml/page.tsx')
const { outputText } = ts.transpileModule(readFileSync(route, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX }
})
const exports = {}
new Function('exports', 'require', outputText)(exports, createRequire(route))
await assert.rejects(async () => exports.default(), error =>
  /^NEXT_REDIRECT;[^;]+;\/projects\/llm-advisor\/?;30[78];?$/.test(error?.digest)
)
console.log('Portfolio repository contracts passed.')
