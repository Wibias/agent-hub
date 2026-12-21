import RAPIER from '@dimforge/rapier3d-deterministic-compat'

const finite3 = v => v && [v.x, v.y, v.z].every(Number.isFinite)

// One scene owns the WASM world. Body origins are grip points or proxy centres.
export async function simulation(hz = 120, gravity = { x: 0, y: -9.81, z: 0 }) {
  if (!Number.isSafeInteger(hz) || hz < 1 || !finite3(gravity)) throw Error('Invalid simulation clock or gravity')
  await RAPIER.init()
  const world = new RAPIER.World(gravity)
  world.timestep = 1 / hz
  const bodies = new Map(), grips = new Map()
  let tick = 0
  function add(id, description, collider) {
    if (typeof id !== 'string' || !/^[\w-]+$/.test(id) || bodies.has(id) || !collider) throw Error('Invalid body')
    const body = world.createRigidBody(description)
    world.createCollider(collider, body)
    bodies.set(id, body)
    return body
  }
  function grip(id, target, contact, tolerance) {
    const body = bodies.get(id)
    if (!body?.isDynamic() || !finite3(target) || !finite3(contact) || !(Number.isFinite(tolerance) && tolerance >= 0))
      throw Error('Invalid grip')
    const p = body.translation()
    const gap = v => Math.hypot(v.x-target.x, v.y-target.y, v.z-target.z)
    if (gap(contact) > tolerance || gap(p) > tolerance) throw Error('Grip out of reach')
    body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true)
    grips.set(id, body)
  }
  function move(id, target) {
    if (!grips.has(id) || !finite3(target)) throw Error('Invalid held target')
    grips.get(id).setNextKinematicTranslation(target)
  }
  function release(id, velocity) {
    const body = grips.get(id)
    if (!body || (velocity !== undefined && !finite3(velocity))) throw Error('Invalid release')
    const launch = velocity ?? body.linvel()
    body.setBodyType(RAPIER.RigidBodyType.Dynamic, true)
    body.setLinvel(launch, true)
    grips.delete(id)
  }
  function step() {
    world.step()
    tick++
  }
  function snapshot() {
    const poses = Object.fromEntries([...bodies].map(([id, body]) => {
      const p = body.translation(), q = body.rotation()
      const pose = [p.x, p.y, p.z, q.x, q.y, q.z, q.w]
      if (!pose.every(Number.isFinite)) throw Error('Invalid pose ' + id)
      return [id, pose]
    }))
    return { tick, poses }
  }
  // Start at the current tick. The last sample is an exclusive cut boundary.
  function record(frames, fps, beforeStep = () => {}) {
    if (![frames, fps].every(n => Number.isSafeInteger(n) && n > 0) || hz % fps)
      throw Error('Use an integer number of steps per frame')
    const samples = [snapshot()]
    for (let frame = 0; frame < frames; frame++) {
      for (let i = 0; i < hz / fps; i++) {
        beforeStep(tick)
        step()
      }
      samples.push(snapshot())
    }
    return { hz, fps, samples }
  }
  return { RAPIER, world, add, grip, move, release, step, snapshot, record, dispose: () => world.free() }
}

// Apply absolute world poses to direct children of an identity scene.
export function replay(take, frame, objects) {
  if (!Number.isInteger(frame) || frame < 0 || frame >= take.samples.length) throw Error('Frame outside take')
  const poses = take.samples[frame].poses
  for (const [id, object] of Object.entries(objects)) {
    const pose = Object.hasOwn(poses, id) && poses[id]
    if (!Array.isArray(pose) || pose.length !== 7 || !pose.every(Number.isFinite) ||
        Math.abs(Math.hypot(...pose.slice(3)) - 1) > 1e-4) throw Error('Bad pose for ' + id)
    object.position.fromArray(pose)
    object.quaternion.fromArray(pose, 3)
    object.updateMatrixWorld(true)
  }
}
