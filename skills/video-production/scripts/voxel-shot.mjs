#!/usr/bin/env node
// Local shot builder. Keep the editable voxel source, static scenery and rigged
// character separate. The renderer owns the time step and encoding.
import { closeSync, existsSync, fstatSync, openSync, readSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'

const [command, ...args] = process.argv.slice(2)
const usage = 'voxel-shot.mjs status | mcp | run <froxel-tool> ... | character <actor.glb> <clip> | render ...'

function checkCharacter(path, clip) {
  if (!path || !clip || args.length !== 2) throw new Error(usage)
  const fd = openSync(path, 'r')
  try {
    const header = Buffer.alloc(20)
    const size = fstatSync(fd).size
    if (readSync(fd, header) !== header.length || header.toString('ascii', 0, 4) !== 'glTF' ||
        header.readUInt32LE(4) !== 2 || header.readUInt32LE(8) !== size ||
        header.toString('ascii', 16, 20) !== 'JSON') throw new Error('Expected a GLB 2.0 file: ' + path)
    const length = header.readUInt32LE(12)
    if (length % 4 || length > size - 20 || length > 64 * 1024 * 1024) {
      throw new Error('Invalid or oversized GLB JSON chunk')
    }
    const data = Buffer.alloc(length)
    if (readSync(fd, data) !== length) throw new Error('Incomplete GLB JSON chunk')
    const model = JSON.parse(data.toString('utf8'))
    if (model.asset?.version !== '2.0') throw new Error('Expected glTF asset version 2.0')
    // Reject dangling indices. A joint name alone does not bind it to a visible mesh.
    const ref = (list, id) => Number.isInteger(id) && id >= 0 ? list?.[id] : undefined
    const joints = new Set()
    for (const node of model.nodes ?? []) {
      const skin = ref(model.skins, node.skin)
      const mesh = ref(model.meshes, node.mesh)
      const weighted = mesh?.primitives?.some(({ attributes: a }) =>
        ref(model.accessors, a?.JOINTS_0) && ref(model.accessors, a?.WEIGHTS_0))
      if (weighted && skin) {
        for (const joint of skin.joints) if (ref(model.nodes, joint)) joints.add(joint)
      }
    }
    const action = model.animations?.find(a => a.name === clip)
    const animated = action?.channels?.filter(({ target, sampler }) => {
      const track = ref(action.samplers, sampler)
      return joints.has(target?.node) && ['translation', 'rotation', 'scale'].includes(target.path) &&
        ref(model.accessors, track?.input)?.count >= 2 && ref(model.accessors, track?.output)?.count >= 2
    }) ?? []
    if (!joints.size || !animated.length) throw new Error('Missing skinned character or joint animation "' + clip + '" in ' + path)
    console.log(JSON.stringify({ file: path, clip, joints: joints.size, jointChannels: animated.length }))
  } finally { closeSync(fd) }
}

function main() {
  if (command === 'character') return checkCharacter(...args)
  if (command === 'status' && args.length) throw new Error(usage)
  if (command === 'run' && !args.length) throw new Error(usage)
  if (!['status', 'mcp', 'run', 'render'].includes(command)) throw new Error(usage)
  const local = process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'AgentHub', 'design-tools')
  const root = process.env.AGENTHUB_DESIGN_TOOLS ||
    (local && existsSync(local) ? local : join(homedir(), 'AppData', 'Local', 'AgentHub', 'design-tools'))
  const froxel = resolve(root, 'froxel', 'froxel.exe')
  const renderer = resolve(root, 'cinematic-3d-video', 'scripts', 'render.mjs')
  const needed = command === 'status' ? [froxel, renderer] : [command === 'render' ? renderer : froxel]
  for (const file of needed) if (!existsSync(file)) throw new Error('Missing local tool: ' + file)
  if (command === 'status') return console.log(JSON.stringify({ froxel, renderer }, null, 2))
  if (command === 'mcp' && args.length) throw new Error('Only the isolated stdio session is supported.')
  const [binary, ...argv] = command === 'render' ? [process.execPath, renderer, ...args] : [froxel, command, ...args]
  const result = spawnSync(binary, argv, { stdio: 'inherit', windowsHide: true })
  if (result.error) throw result.error
  process.exitCode = result.status ?? 1
}

try { main() } catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
