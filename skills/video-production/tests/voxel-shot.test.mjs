import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const tool = fileURLToPath(new URL('../scripts/voxel-shot.mjs', import.meta.url))

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'voxel shot test-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const file = join(root, 'actor.glb')
  function call(...args) {
    const result = spawnSync(process.execPath, [tool, ...args], {
      env: { ...process.env, AGENTHUB_DESIGN_TOOLS: root },
      cwd: root, encoding: 'utf8', windowsHide: true, timeout: 10000,
    })
    assert.ifError(result.error)
    return result
  }
  return { file, call }
}

// Minimal JSON-only fixture tests the metadata guard. It is not a playable asset.
function glb(edit = () => {}) {
  const model = {
    asset: { version: '2.0' },
    nodes: [{ mesh: 0, skin: 0 }, { name: 'Hip' }],
    meshes: [{ primitives: [{ attributes: { JOINTS_0: 0, WEIGHTS_0: 1 } }] }],
    skins: [{ joints: [1] }],
    accessors: [{ count: 3 }, { count: 3 }, { count: 2 }, { count: 2 }],
    animations: [{ name: 'Walk', samplers: [{ input: 2, output: 3 }],
      channels: [{ sampler: 0, target: { node: 1, path: 'rotation' } }] }],
  }
  edit(model)
  const data = JSON.stringify(model)
  const chunk = Buffer.from(data.padEnd(Math.ceil(data.length / 4) * 4))
  const header = Buffer.alloc(20)
  header.write('glTF')
  header.writeUInt32LE(2, 4)
  header.writeUInt32LE(20 + chunk.length, 8)
  header.writeUInt32LE(chunk.length, 12)
  header.write('JSON', 16)
  return Buffer.concat([header, chunk])
}

test('a named joint track passes offline and a different action fails', t => {
  const { file, call } = fixture(t)
  writeFileSync(file, glb())
  assert.deepEqual(JSON.parse(call('character', file, 'Walk').stdout),
    { file, clip: 'Walk', joints: 1, jointChannels: 1 })
  assert.equal(call('character', file, 'Run').status, 1)
  assert.match(call('status').stderr, /Missing local tool/)
})

test('reject scenery, dangling references, single keys and unrelated node animation', t => {
  const { file, call } = fixture(t)
  for (const edit of [
    m => { delete m.nodes[0].skin },
    m => { m.nodes[0].mesh = 10 },
    m => { delete m.meshes[0].primitives[0].attributes.WEIGHTS_0 },
    m => { m.animations[0].channels[0].target.node = 0 },
    m => { m.animations[0].channels[0].sampler = 99 },
    m => { m.accessors[2].count = 1 },
  ]) {
    writeFileSync(file, glb(edit))
    assert.match(call('character', file, 'Walk').stderr, /Missing skinned character/)
  }
})

test('reject truncated files and invalid chunk sizes before parsing', t => {
  const { file, call } = fixture(t)
  const bad = glb()
  bad.writeUInt32LE(0xffffffff, 12)
  for (const bytes of [bad.subarray(0, 10), bad.subarray(0, 100), bad]) {
    writeFileSync(file, bytes)
    assert.equal(call('character', file, 'Walk').status, 1)
  }
})
