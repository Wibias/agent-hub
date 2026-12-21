// Opt-in Windows rig probe. Use the reviewed KinemIQ v1.0 GLB archive only.
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { test } from 'node:test'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { kinematicWalker, kinemap } from '../scripts/character-locomotion.mjs'
import { makeGrip } from '../scripts/contact-lock.mjs'

const root = resolve(process.argv[2] || 'kin')
const load = async (path) => {
  const data = await readFile(resolve(root, path))
  // Geometry-only probe. Do not fetch textures or sidecars.
  const loader = new GLTFLoader().register((parser) => ({
    name: 'neutral',
    beforeRoot() {
      if ([...parser.json.buffers, ...(parser.json.images ?? [])].some((item) => item.uri))
        throw Error('Expected embedded GLB data')
      parser.json.materials = parser.json.materials?.map((m) => ({ name: m.name }))
    },
  }))
  return loader.parseAsync(Uint8Array.from(data).buffer, '')
}
const mannequin = async () => (await load('KinemIQ_Mannequin.glb')).scene
const v = (...a) => new T.Vector3(...a)

test('35 clips bind, animate and seek on the weighted mannequin', async () => {
  const model = await mannequin()
  const files = (await readdir(resolve(root, 'GLB'))).filter((f) => f.endsWith('.glb'))
  assert.equal(files.length, 35)
  const bones = []
  model.traverse((o) => {
    if (o.isBone) bones.push(o)
  })
  assert.equal(bones.length, 66)
  for (const file of files) {
    const {
      animations: [clip],
    } = await load('GLB/' + file)
    assert.ok(clip.validate() && clip.duration > 0, file)
    for (const t of clip.tracks) assert.ok(model.getObjectByName(t.name.split('.')[0]), t.name)
    const mixer = new T.AnimationMixer(model)
    mixer.clipAction(clip).play()
    const sample = (t) => {
      mixer.setTime(t * clip.duration)
      model.updateMatrixWorld(true)
      const pose = bones.flatMap((b) => b.matrixWorld.toArray())
      assert.ok(pose.every(Number.isFinite), file)
      return pose
    }
    const a = sample(0.07)
    assert.ok(
      [0.25, 0.5, 0.75, 0.93].some((t) => sample(t).some((x, i) => Math.abs(x - a[i]) > 1e-6)),
      file,
    )
    assert.deepEqual(sample(0.07), a)
    mixer.stopAllAction()
    mixer.uncacheRoot(model)
  }
})

test('fixed steps climb a ramp and reject a broken rig', async () => {
  const model = await mannequin()
  const ramp = new T.Mesh(new T.PlaneGeometry(10, 30))
  ramp.rotation.x = -Math.PI / 2 - 0.09
  const walker = kinematicWalker(model, [ramp], 11)
  const hip = model.getObjectByName('pelvis')
  walker.targetSpeed = 1.25
  const heights = []
  for (let i = 0; i < 240; i++) {
    walker.update(1 / 60)
    const p = hip.getWorldPosition(v())
    if (i === 59 || i === 239) heights.push(p)
  }
  walker.dispose()
  const delta = heights[1].sub(heights[0])
  console.log('ramp travel in metres', delta.toArray())
  assert.ok(delta.z > 3 && delta.y > 0.18 && Math.abs(delta.y - delta.z * Math.tan(0.09)) < 0.1)
  hip.name = 'Missing'
  assert.throws(() => kinematicWalker(model, [ramp], 11), /Missing KinemIQ/)
  assert.throws(() => kinematicWalker(model, new Array(2), 11), /walkable/)
})

test('a wrist marker cannot claim unreachable or blended contact', async () => {
  const model = await mannequin(),
    get = (name) => model.getObjectByName(name)
  model.traverse((o) => {
    if (o.isSkinnedMesh) o.pose()
  })
  const hand = get('hand_r'),
    marker = new T.Object3D()
  marker.position.set(0.03, 0, 0)
  hand.add(marker)
  const fingers = Object.fromEntries(
    Object.entries(kinemap().rightArm.fingers).map(([k, a]) => [
      k === 'pinky' ? 'little' : k,
      a.map(get),
    ]),
  )
  const config = {
    upper: get('upperarm_r'),
    lower: get('lowerarm_r'),
    hand,
    marker,
    fingers,
    side: 'right',
    pole: v(0, -1, 0),
  }
  await assert.rejects(makeGrip({ ...config, fingers: { ...fingers, index: new Array(3) } }), /finger/)
  const grip = await makeGrip(config)
  const q = hand.getWorldQuaternion(new T.Quaternion())
  const target = marker.getWorldPosition(v())
  assert.equal(grip(target, q, 0, 0, 0.01).reached, false)
  assert.throws(() => grip(target, q, NaN, 0, 0.01), /request/)
  const result = grip(v(5, 2, 1), q, 1, 0.6, 0.01)
  assert.ok(result.gap > 1 && !result.reached)
})
