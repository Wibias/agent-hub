import test from 'node:test'
import assert from 'node:assert/strict'

// Run this optional integration test from a project provisioned as in UPSTREAM.md.
test('held body becomes dynamic and absolute camera seeks survive a rewind', async t => {
  for (const name of ['three', 'camera-controls', '@dimforge/rapier3d-deterministic-compat']) {
    try { void import.meta.resolve(name) } catch {
      return t.skip('Requires the optional local simulation packages')
    }
  }
  const { simulation, replay } = await import('../scripts/physics-simulation.mjs')
  const { planViews, shotCamera } = await import('../scripts/camera-planner.mjs')
  const T = await import('three')
  const sim = await simulation()
  t.after(() => sim.dispose())
  const R = sim.RAPIER
  sim.add('ball', R.RigidBodyDesc.dynamic().setTranslation(0,1,0), R.ColliderDesc.ball(.1))
  const target = new T.Vector3(0,1,0)
  assert.throws(() => sim.grip('ball', target, new T.Vector3(), .01))
  sim.grip('ball', target, target, .01)
  assert.throws(() => sim.record(10,29))
  const take = sim.record(24,24,tick => {
    if (tick === 60) sim.release('ball', {x:1,y:0,z:0})
  })
  const ball = new T.Object3D()
  replay(take,24,{ball})
  assert(Math.abs(ball.position.x-.5)<.001 && ball.position.y<0)
  replay(take,12,{ball})
  assert(ball.position.distanceTo(target)<.001)
  assert.throws(() => replay(take,25,{ball}))
  const camera = new T.PerspectiveCamera(45, .6, .1, 100)
  const controls = shotCamera(camera)
  t.after(() => controls.dispose())
  const box = new T.Box3(new T.Vector3(-1,0,-1),new T.Vector3(1,2,1))
  const [a,b] = planViews(camera, box)
  controls.seek(a,b,.25)
  const before = camera.matrixWorld.clone()
  controls.seek(a,b,1)
  controls.seek(a,b,.25)
  assert(before.equals(camera.matrixWorld))
  for (const x of [-1,1]) for (const y of [0,2]) for (const z of [-1,1]) {
    const ndc = new T.Vector3(x,y,z).project(camera)
    assert(ndc.toArray().every(n => Math.abs(n)<1))
  }
})
