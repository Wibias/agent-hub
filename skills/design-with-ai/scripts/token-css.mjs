// Build a small reviewed token subset. No executable config or file globs.
import StyleDictionary from 'style-dictionary'
import { readFile, writeFile } from 'node:fs/promises'

const [mode, input, output, ...extra] = process.argv.slice(2)
if (!['build', 'check'].includes(mode) || !input || !output || extra.length)
  throw Error('Expected build|check tokens.json variables.css')
const tokens = JSON.parse(await readFile(input, 'utf8'))
const names = new Set()
function visit(node, path = []) {
  if (!node || typeof node !== 'object' || Array.isArray(node) || path.length > 10)
    throw Error('Invalid group ' + path.join('.'))
  if (Object.hasOwn(node, 'value')) {
    if (!path.length || Object.keys(node).length !== 1 || typeof node.value !== 'string' ||
        !/^(?:#[\da-fA-F]{3}(?:[\da-fA-F]{3})?|#[\da-fA-F]{8}|(?:0|[1-9]\d*)(?:\.\d+)?(?:px|rem|ms|%)?|\{[a-z][a-z0-9.-]*\})$/.test(node.value))
      throw Error('Expected a simple color, dimension, number or alias at ' + path.join('.'))
    const name = path.join('-')
    if (names.has(name)) throw Error('Ambiguous CSS variable ' + name)
    names.add(name)
    return
  }
  for (const [k,v] of Object.entries(node)) {
    if (!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(k) || k in Object.prototype)
      throw Error('Invalid token segment ' + k)
    visit(v, [...path, k])
  }
}
visit(tokens)
if (!names.size) throw Error('Empty tokens')
const sd = new StyleDictionary({
  tokens, log: { warnings: 'error' },
  platforms: { css: { transforms: ['name/kebab'], files: [{
    destination: 'variables.css', format: 'css/variables',
    options: { showFileHeader: false, outputReferences: true }
  }] } }
})
const [{ output: css }] = await sd.formatPlatform('css')
const actual = [...css.matchAll(/^\s*--([a-z0-9-]+):/gm)].map(m => m[1])
if (actual.length !== names.size || new Set(actual).size !== names.size ||
    actual.some(name => !names.has(name))) throw Error('Generated names changed')
if (mode === 'build') await writeFile(output, css, { flag: 'wx' })
else if ((await readFile(output,'utf8')).replaceAll('\r\n','\n') !== css.replaceAll('\r\n','\n'))
  throw Error('Token drift. Compare with a fresh build before updating the approved CSS.')
console.log(mode, names.size, 'variables')
