// Compile the actual route/component in isolation, including a historical revision for benchmarks.
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const Module = require('node:module')
const path = require('node:path')
const ts = require('typescript')

module.exports = function load(file, names, mocks = {}, revision) {
  const filename = path.resolve(file)
  const source = revision
    ? execFileSync('git', ['show', revision + ':' + file], { encoding: 'utf8' })
    : fs.readFileSync(filename, 'utf8')
  const mod = new Module(filename, module)
  mod.filename = filename
  mod.paths = Module._nodeModulePaths(path.dirname(filename))
  const original = mod.require.bind(mod)
  mod.require = name => {
    if (Object.hasOwn(mocks, name)) return mocks[name]
    if (name.startsWith('@/')) return load(name.slice(2) + '.ts', [], mocks, revision)
    return original(name)
  }
  const compiled = ts.transpileModule(source + '\nexport { ' + names.join(', ') + ' }', {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true }
  })
  mod._compile(compiled.outputText, filename)
  return mod.exports
}
