import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const tool = fileURLToPath(new URL('../scripts/optimize-web-3d.mjs', import.meta.url))

function glb(payload) {
  const json = Buffer.from(JSON.stringify(payload))
  const length = Math.ceil(json.length / 4) * 4
  const buffer = Buffer.alloc(length + 20, 32)
  buffer.write('glTF')
  buffer.writeUInt32LE(2, 4)
  buffer.writeUInt32LE(buffer.length, 8)
  buffer.writeUInt32LE(length, 12)
  buffer.write('JSON', 16)
  json.copy(buffer, 20)
  return buffer
}

for (const [kind, changes] of Object.entries({
  skeleton: { skins: [{}] },
  animation: { animations: [{}] },
  morphs: { meshes: [{ primitives: [{ targets: [{}] }] }] },
  external: { images: [{ uri: 'texture.png' }] }
})) {
  test('Reject ' + kind + ' before conversion', t => {
    const dir = mkdtempSync(join(tmpdir(), 'dwa-glb-'))
    t.after(() => rmSync(dir, { recursive: true, force: true }))
    const source = join(dir, 'source.glb')
    const out = join(dir, 'output')
    writeFileSync(source, glb({ buffers: [{}], meshes: [{ primitives: [] }], ...changes }))
    const job = spawnSync(process.execPath, [tool, 'missing-gltfpack', source, out], { encoding: 'utf8' })
    assert.equal(job.status, 1)
    assert.match(job.stderr, /embedded static GLB/)
    assert.equal(existsSync(out), false)
  })
}
