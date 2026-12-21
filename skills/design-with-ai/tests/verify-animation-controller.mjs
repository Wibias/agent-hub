import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Group, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { animationController, waveLayer } from '../scripts/animation-controller.mjs'

const dir = process.argv[2]
assert.ok(dir, 'Pass the extracted KinemIQ v1.0 directory')
globalThis.self = globalThis
globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} })
async function load(file) {
  const bytes = await readFile(join(dir, file + '.glb'))
  return new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '')
}
const clips = await Promise.all(
  ['Idle_relaxed', 'Walk_forwards', 'Run_jog_forwards'].map(
    async (name) => (await load('GLB/' + name)).animations[0],
  ),
)
const xyz = (bone) => bone.getWorldPosition(new Vector3())
async function trial(mode, sign) {
  const actor = (await load('KinemIQ_Mannequin')).scene
  const wrapper = new Group()
  wrapper.add(actor)
  const hand = actor.getObjectByName('hand_l'),
    toe = actor.getObjectByName('ball_l'),
    hip = actor.getObjectByName('pelvis')
  await assert.rejects(animationController(actor, [clips[0], clips[2], clips[1]], mode), /in order/)
  const c = await animationController(actor, clips, mode)
  const wave = waveLayer(actor)
  const [, walk, jog] = c.speeds
  const selections = new Set(),
    trace = []
  try {
    assert.throws(() => c.tick(NaN), /Invalid tick/)
    let previous = new Vector3()
    for (let i = 0; i < 720; i++) {
      wave.restore()
      const speed = i < 60 || i >= 600 ? 0 : i >= 180 && i < 300 ? jog : walk
      const p = c.tick(speed, i >= 360 && i < 480 ? (sign * Math.PI) / 4 : 0)
      wrapper.position.set(p.x, 0, p.z)
      wrapper.rotation.y = p.yaw
      selections.add(p.clip)
      const foot = xyz(toe)
      if (i >= 210 && i < 270) {
        wave.apply(i / 60, 1)
        assert.ok(xyz(hand).y > xyz(actor.getObjectByName('Head')).y)
        assert.ok(xyz(toe).distanceTo(foot) < 1e-6)
        assert.throws(() => wave.apply(i / 60, 1), /Restore/)
      }
      const h = xyz(hip)
      assert.ok(Math.hypot(h.x - p.x, h.z - p.z) < 0.4 && h.y > 0.5 && h.y < 1.1)
      assert.ok(wrapper.position.distanceTo(previous) < 0.11)
      if (i > 660) assert.ok(wrapper.position.distanceTo(previous) < 1e-6)
      trace.push([p.x, p.z, p.yaw, ...h.toArray(), ...foot.toArray()])
      previous.copy(wrapper.position)
    }
    assert.ok(sign * wrapper.position.x > 3 && wrapper.position.z > 15)
    assert.ok(Math.abs(wrapper.rotation.y - (sign * Math.PI) / 2) < 0.03)
    if (mode === 'match')
      for (const clip of [0, 1, 4, sign === 1 ? 2 : 3]) assert.ok(selections.has(clip))
    return trace
  } finally {
    c.dispose()
    assert.throws(() => c.tick(0), /Invalid tick/)
  }
}
for (const mode of ['blend', 'match']) {
  assert.deepEqual(await trial(mode, 1), await trial(mode, 1))
  await trial(mode, -1)
  console.log(mode, 'passed turns, wave, stop, replay and lifecycle')
}
