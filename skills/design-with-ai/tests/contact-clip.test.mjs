import test from 'node:test'
import assert from 'node:assert/strict'

test('plays world anchors under a rotated parent and rejects stale targets', async t => {
  try { void import.meta.resolve('three') } catch {
    return t.skip('Requires the optional Three.js project')
  }
  const { AnimationMixer, Bone, Group, LoopOnce, Vector3 } = await import('three')
  const { contactClip } = await import('../scripts/contact-clip.mjs')
  const actor = new Group()
  actor.rotation.x = Math.PI / 2
  actor.position.y = 2
  const hips = new Bone(), foot = new Bone()
  hips.name = 'hips'
  foot.name = 'foot'
  foot.position.y = -1
  hips.add(foot)
  actor.add(hips)
  const bones = { hips: { parent: null }, foot: { parent: 'hips', offset: [0, -1, 0] } }
  const rotation = [0, 0, 0, 1]
  const frames = [0, 1].map(x => ({
    root: [x, 1, 0], targets: { foot: { position: [x, 0, 0], rotation } },
  }))
  const source = { fps: 30, bones, frames, thresholds: [.002, .01, 2.5] }
  const fit = { fps: 30, peak: [0, 0, 0], frames: frames.map(({ root }) => ({
    root, local: { hips: rotation, foot: rotation },
  })) }
  const mixer = new AnimationMixer(actor)
  const action = mixer.clipAction(contactClip(actor, source, fit)).setLoop(LoopOnce, 1)
  action.clampWhenFinished = true
  action.play()
  for (const x of [0, .5, 1]) {
    mixer.setTime(x / 30)
    assert.ok(foot.getWorldPosition(new Vector3()).distanceTo(new Vector3(x, 0, 0)) < 1e-6)
  }
  frames[0].targets.foot.position[1] += .02
  assert.throws(() => contactClip(actor, source, fit), /Contact mismatch/)
})
