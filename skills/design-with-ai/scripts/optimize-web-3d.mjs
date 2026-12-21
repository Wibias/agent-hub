import { spawnSync } from 'node:child_process'
import { readFileSync, mkdirSync, writeFileSync, statSync } from 'node:fs'
import { resolve, join, extname } from 'node:path'

const [binary, input, destination] = process.argv.slice(2)
if (!destination || extname(input).toLowerCase() !== '.glb') {
  throw Error('Expected absolute gltfpack path, static source.glb and fresh output directory')
}
const source = resolve(input)
const output = resolve(destination)
function inspect(file) {
  const b = readFileSync(file)
  if (b.toString('ascii', 0, 4) !== 'glTF' || b.readUInt32LE(8) !== b.length ||
      b.readUInt32LE(4) !== 2 || b.toString('ascii', 16, 20) !== 'JSON') throw Error('Invalid GLB')
  const g = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)))
  if (!g.meshes?.length || [...(g.images ?? []), ...g.buffers].some(x => x.uri) ||
      g.animations?.length || g.skins?.length || g.meshes.some(m => m.primitives.some(p => p.targets))) {
    throw Error('Use an embedded static GLB without skins, animation or morphs')
  }
  const names = key => (g[key] ?? []).map(o => o.name).filter(Boolean).sort()
  const triangles = g.meshes.flatMap(m => m.primitives).reduce((sum, p) => {
    if ((p.mode ?? 4) !== 4) throw Error('Only triangle meshes supported')
    return sum + g.accessors[p.indices ?? p.attributes.POSITION].count / 3
  }, 0)
  return { bytes: b.length, triangles, nodes: names('nodes'), materials: names('materials'),
    images: (g.images ?? []).map(i => i.mimeType), extensions: g.extensionsUsed ?? [] }
}
const original = inspect(source)
if (!statSync(resolve(binary)).isFile()) throw Error('Missing native gltfpack')
mkdirSync(output)
const levels = []
for (const [name, ratio, cap] of [['near', 1, 4096], ['mid', 0.5, 2048], ['far', 0.2, 1024]]) {
  const file = join(output, name + '.glb')
  const args = ['-i', source, '-o', file, '-c', '-kn', '-km', '-ke', '-tu', '-tj', '4',
    '-tl', String(cap), '-si', String(ratio)]
  const job = spawnSync(resolve(binary), args, { timeout: 300000, windowsHide: true, stdio: 'inherit' })
  if (job.error || job.status !== 0) throw job.error ?? Error('gltfpack failed: ' + job.status)
  const report = inspect(file)
  for (const key of ['nodes', 'materials']) {
    if (JSON.stringify(original[key]) !== JSON.stringify(report[key])) throw Error('Changed ' + key)
  }
  if (!report.triangles || report.triangles > (levels.at(-1) ?? original).triangles ||
      (original.images.length && !report.images.length) ||
      report.images.some(mime => mime !== 'image/ktx2')) throw Error('Check geometry and KTX2 output')
  levels.push({ name, ...report })
}
writeFileSync(join(output, 'levels.json'), JSON.stringify({original, levels}, null, 2), {flag: 'wx'})
