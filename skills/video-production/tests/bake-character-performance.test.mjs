import { test } from 'node:test'
import assert from 'node:assert/strict'
let available = true
try {
  void import.meta.resolve('three')
} catch (error) {
  if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error
  available = false
}
const options = { skip: available ? false : 'Requires local Three.js' }
const { Object3D, AnimationClip, AnimationMixer, LoopOnce } = available ? await import('three') : {}
const { bakePerformance } = available ? await import('../scripts/bake-character-performance.mjs') : {}

const node = () => Object.assign(new Object3D(), { name: 'actor' })
function fixture() {
  const b = node()
  return {
    name: 'take',
    nodes: [b],
    fps: 30,
    frames: 30,
    evaluate(i, t) {
      b.position.x = t
      b.quaternion.set(0, 0, 0, i % 2 ? -1 : 1)
    },
  }
}

test('round trip at fixed times, backward seek and rotation continuity', options, () => {
  const config = fixture()
  const clip = AnimationClip.parse(AnimationClip.toJSON(bakePerformance(config)))
  assert.equal(clip.duration, 1)
  const target = node(),
    mixer = new AnimationMixer(target)
  const action = mixer.clipAction(clip).setLoop(LoopOnce, 1)
  action.clampWhenFinished = true
  action.play()
  for (const i of [0, 5, 16, 29, 25, 0]) {
    mixer.setTime(i / 30)
    assert.ok(Math.abs(target.position.x - i / 30) < 1e-6)
    assert.equal(target.quaternion.w, 1)
    assert.equal(clip.tracks[1].values[i * 4 + 3], 1)
  }
})
test('reject ambiguous bindings, asynchronous frames and invalid channels', options, () => {
  for (const nodes of [[node(), node()], new Array(2)]) {
    assert.throws(() => bakePerformance({ ...fixture(), nodes }), /binding/)
  }
  assert.throws(() => bakePerformance({ ...fixture(), fps: 0 }), /budget/)
  assert.throws(() => bakePerformance({ ...fixture(), evaluate: async () => {} }), /synchronously/)
  for (const mutate of [
    (b) => b.scale.setScalar(2),
    (b) => (b.name = 'other'),
    (b) => new Object3D().add(b),
    (b) => (b.position.x = NaN),
    (b) => (b.position.y = 1e70),
    (b) => b.quaternion.set(0, 0, 0, 0),
  ]) {
    const config = fixture()
    assert.throws(
      () =>
        bakePerformance({
          ...config,
          evaluate: (i) => {
            if (i === 2) mutate(config.nodes[0])
          },
        }),
      /actor at 2/,
    )
  }
})
