// Run from a project staging copy with the optional glTF toolchain.
import { readFile, writeFile } from 'node:fs/promises'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { meshopt, resample } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer'

const [input, output, ...extra] = process.argv.slice(2)
if (!input || !output || extra.length || ![input, output].every(p => /\.glb$/i.test(p)))
  throw Error('Expected source.glb and a fresh candidate.glb')
const bytes = await readFile(input)
if (bytes.toString('ascii', 0, 4) !== 'glTF' || bytes.readUInt32LE(4) !== 2 ||
    bytes.readUInt32LE(8) !== bytes.length || bytes.toString('ascii', 16, 20) !== 'JSON')
  throw Error('Expected a GLB 2.0 container')
const json = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)))
if (!json.animations?.length || json.extensionsUsed?.length || json.extensionsRequired?.length ||
    JSON.stringify(json).includes('"extensions":') ||
    [...json.buffers, ...(json.images ?? [])].some(item => 'uri' in item))
  throw Error('Use an embedded animated GLB without extensions or external resources')

function names(items, label) {
  const values = items.map(item => item.getName())
  if (new Set(values).size !== values.length || values.some(name => !name.trim()))
    throw Error('Need unique, named ' + label)
  return values
}

function signature(doc) {
  const root = doc.getRoot()
  const clips = root.listAnimations()
  const nodes = root.listNodes()
  const named = new Set(nodes.filter(n => n.getName()).map(n => n.getName()))
  if (nodes.filter(n => n.getName()).length !== named.size) throw Error('Duplicate node name')
  return {
    clips: names(clips, 'clips'),
    channels: clips.map(clip => clip.listChannels().map(ch => {
      const node = ch.getTargetNode()
      const s = ch.getSampler()
      const t = s.getInput().getArray()
      if (!node?.getName() || !t.length || t.some((v,i) => !Number.isFinite(v) || v < 0 || (i && t[i-1] >= v)) ||
          !s.getOutput().getArray().every(Number.isFinite)) throw Error('Invalid channel or unnamed target')
      return [node.getName(), ch.getTargetPath(), s.getInterpolation(), t[0], t[t.length-1]]
    })),
    rigs: root.listSkins().map(s => names(s.listJoints(), 'joints')),
    morphs: root.listMeshes().map(m => {
      const ids = m.getExtras().targetNames ?? []
      if (m.listPrimitives().some(p => p.listTargets().length !== ids.length) ||
          new Set(ids).size !== ids.length || ids.some(id => !id.trim()))
        throw Error('Need unique morph targetNames')
      return ids
    })
  }
}

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder
})
const doc = await io.readBinary(bytes)
const before = signature(doc)
await doc.transform(resample(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }))
const candidate = await io.writeBinary(doc)
const after = signature(await io.readBinary(candidate))
if (JSON.stringify(before) !== JSON.stringify(after)) throw Error('Rig, animation or morph contract changed')
await writeFile(output, candidate, { flag: 'wx' })
console.log(JSON.stringify({ sourceBytes: bytes.length, candidateBytes: candidate.length,
  clips: before.clips, joints: before.rigs.map(r => r.length), morphs: before.morphs,
  status: 'candidate only, compare deformed poses in the host' }))
