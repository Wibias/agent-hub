import * as T from 'three'
import { kinematicWalker, kinemap } from '../../design-with-ai/scripts/character-locomotion.mjs'
import { makeGrip } from '../../design-with-ai/scripts/contact-lock.mjs'
import { bakePerformance } from '../scripts/bake-character-performance.mjs'
const v = (...a) => new T.Vector3(...a),
  q = () => new T.Quaternion(),
  WP = (b) => b.getWorldPosition(v())
const ease = (t, a, b) => T.MathUtils.smootherstep(t, a, b)
async function shoot(load) {
  const scene = new T.Scene()
  const floor = new T.Mesh(new T.PlaneGeometry(80, 80))
  floor.rotation.x = -Math.PI / 2
  scene.add(floor)
  const crate = new T.Group()
  crate.name = 'Case'
  scene.add(crate)
  async function actor(label, start, dir, scale) {
    const m = await load(),
      side = dir === 1 ? 'right' : 'left',
      s = side[0]
    m.position.x = start
    m.rotation.y = (dir * Math.PI) / 2
    m.scale.setScalar(scale)
    scene.add(m)
    const h = kinematicWalker(m, [floor], 5)
    const nodes = [m],
      get = (n) => m.getObjectByName(n)
    const upper = get('upperarm_' + s),
      lower = get('lowerarm_' + s),
      hand = get('hand_' + s)
    const fingers = Object.fromEntries(
      Object.entries(kinemap()[side + 'Arm'].fingers).map(([k, a]) => [
        k === 'pinky' ? 'little' : k,
        a.map(get),
      ]),
    )
    const marker = new T.Object3D()
    hand.add(marker)
    const ori = q()
      .setFromAxisAngle(v(0, 1, 0), (dir * Math.PI) / 2)
      .multiply(hand.getWorldQuaternion(q()))
    marker.position.copy(v(dir * 0.105, -0.042, 0).applyQuaternion(ori.clone().invert()))
    const grip = await makeGrip({
      upper,
      lower,
      hand,
      side,
      fingers,
      marker,
      pole: v(-dir * 0.15, -1, 0.46),
    })
    const mesh = get('SuperHero_Male'),
      feet = ['l', 'r'].map((x) => get('ball_' + x))
    const index = get('index_04_leaf_' + s)
    m.name = label
    m.traverse((b) => {
      if (b.isBone) {
        b.name = label + '_' + b.name
        nodes.push(b)
      }
    })
    const driven = [upper, lower, hand, ...Object.values(fingers).flat()]
    let prior
    const rest = () => {
      if (prior) driven.forEach((b, j) => b.quaternion.copy(prior[j]))
    }
    function step(weight, curl) {
      prior = driven.map((b) => b.quaternion.clone())
      const point = crate.position.clone().add(v(-dir * 0.149, 0.063, 0))
      point.y += 0.058 * Math.sin(Math.PI * weight)
      point.x += dir * 0.095 * Math.sin(Math.PI * weight)
      const before = fingers.index[1].quaternion.clone()
      const result = grip(point, ori.clone(), weight, curl, 0.01)
      return { ...result, delta: fingers.index[1].quaternion.angleTo(before) }
    }
    return { m, h, hand, upper, nodes, mesh, feet, index, marker, rest, step }
  }
  // All distances and cues below belong to this particular mannequin and case.
  const a = await actor('A', -5.988, 1, 1),
    b = await actor('B', 0.55, -1, 0.96)
  const actors = [a, b],
    nodes = [...a.nodes, ...b.nodes, crate]
  const stats = {
    run: 0,
    walk: 0,
    foot: 0,
    planted: 0,
    grip: [0, 0],
    finger: [0, 0],
    contact: [0, 0],
    farGrip: [0, 0],
    maxReachStep: 0,
    bad: [],
    skinInCase: 0,
    nearest: [1, 1],
    wristStep: 0,
  }
  const locks = [],
    prev = [],
    poses = [],
    samples = []
  // Exclude the heel roll before testing stationary contact at the toe.
  function tick(i) {
    if (i === 0) a.h.targetSpeed = 1.3
    if (i === 90) a.h.targetSpeed = 2.6
    if (i === 165) a.h.targetSpeed = 0
    if (i === 557) a.h.targetHeading = -Math.PI
    if (i === 647) a.h.targetSpeed = 1.1
    for (const [j, obj] of actors.entries()) {
      obj.h.update(1 / 60)
      if (j === 0 && obj.h.runBlend > 0.95) stats.run++
      if (j === 0 && obj.h.speed > 1 && obj.h.runBlend < 0.02) stats.walk++
      for (const [k, leg] of ['left', 'right'].entries()) {
        const foot = WP(obj.feet[k]),
          id = j * 2 + k
        if (obj.h.footPhase(leg) === 'PLANTED' && Math.abs(foot.y - 0.0152 * (j ? 0.96 : 1)) < 0.002) {
          if (locks[id]) {
            stats.planted++
            stats.foot = Math.max(stats.foot, foot.distanceTo(locks[id]))
          } else locks[id] = foot
        } else locks[id] = null
      }
    }
  }
  // Restore the pre-IK upper body before each pair of controller steps.
  function evaluate(frame, t) {
    for (const obj of actors) obj.rest()
    if (!frame) tick(0)
    else {
      tick(frame * 2 - 1)
      tick(frame * 2)
    }
    crate.position.set(
      -0.085 + 0.1 * ease(t, 6.35, 7.3) + 0.085 * ease(t, 8.85, 10),
      1.12 + 0.128 * ease(t, 6.15, 7) - 0.096 * ease(t, 8.9, 10),
      0.242,
    )
    const blend = [ease(t, 4.78, 5.86) * (1 - ease(t, 8.43, 9.16)), ease(t, 6.96, 7.91)]
    const curl = [0.68 * ease(t, 5.86, 6.1) * (1 - ease(t, 8.17, 8.43)), 0.68 * ease(t, 7.91, 8.13)]
    const held = [t >= 6.1 && t <= 8.17, t >= 8.13]
    const snap = [...crate.position]
    for (const [j, obj] of actors.entries()) {
      const r = obj.step(blend[j], curl[j])
      if (held[j]) {
        stats.contact[j]++
        stats.grip[j] = Math.max(stats.grip[j], r.gap)
        stats.finger[j] = Math.max(stats.finger[j], r.delta)
      }
      const wr = WP(obj.hand)
      if (prev[j]) {
        const d = wr.distanceTo(prev[j])
        stats.wristStep = Math.max(stats.wristStep, d)
        if (t >= 5 && t < 9.2) stats.maxReachStep = Math.max(stats.maxReachStep, d)
      }
      prev[j] = wr
      snap.push(...wr, ...WP(obj.index), ...WP(obj.feet[0]))
      {
        // Case half extents and grip cylinders match the visual fixture. Sample body vertices only.
        const skin = obj.mesh
        scene.updateMatrixWorld(true)
        let min = Infinity
        const p = v()
        for (let i = 0; i < skin.geometry.attributes.position.count; i++) {
          skin.getVertexPosition(i, p).applyMatrix4(skin.matrixWorld).sub(crate.position)
          let dist = Math.max(
            Math.abs(p.x) - 0.065,
            Math.abs(p.y + 0.092) - 0.074,
            Math.abs(p.z) - 0.098,
          )
          if (dist < 0) {
            stats.skinInCase++
            if (stats.bad.at(-1)?.[0] !== frame) stats.bad.push([frame, j])
          }
          if (held[j] && Math.abs(p.z) < 0.06)
            min = Math.min(min, Math.hypot(p.x + (j ? -1 : 1) * 0.149, p.y - 0.063))
        }
        if (held[j]) {
          stats.nearest[j] = Math.min(stats.nearest[j], min)
          stats.farGrip[j] = Math.max(stats.farGrip[j], min)
        }
      }
    }
    poses.push(snap)
    if (frame % 30 === 0)
      samples.push(
        [frame, ...a.h.position, ...b.h.position, stats.grip[0], stats.grip[1]].map(
          (x) => +x.toFixed(4),
        ),
      )
  }
  const clip = bakePerformance({ name: 'Relay', nodes, fps: 30, frames: 360, evaluate })
  actors.forEach((o) => o.h.dispose())
  const mixer = new T.AnimationMixer(scene)
  const ac = mixer.clipAction(clip).setLoop(T.LoopOnce, 1)
  ac.clampWhenFinished = true
  ac.play()
  const show = (frame) => {
    mixer.setTime(frame / 30)
    scene.updateMatrixWorld(true)
  }
  stats.replay = 0
  for (let frame = 359; frame >= 0; frame--) {
    show(frame)
    const pts = [
      ...crate.position,
      ...actors.flatMap((o) => [...WP(o.hand), ...WP(o.index), ...WP(o.feet[0])]),
    ]
    stats.replay = Math.max(stats.replay, ...pts.map((x, j) => Math.abs(x - poses[frame][j])))
  }
  return { scene, crate, actors, show, stats, samples, clip, poses, floor }
}

import { readFile } from 'node:fs/promises'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import assert from 'node:assert/strict'

const bytes = await readFile(process.argv[2])
const loader = new GLTFLoader().register((parser) => ({
  name: 'neutral',
  beforeRoot() {
    if ([...parser.json.buffers, ...(parser.json.images ?? [])].some((item) => item.uri))
      throw Error('Expected embedded GLB data')
    parser.json.materials = parser.json.materials?.map((m) => ({ name: m.name }))
  },
}))
const { stats, clip } = await shoot(
  async () => (await loader.parseAsync(Uint8Array.from(bytes).buffer, '')).scene,
)
assert.equal(clip.tracks.length, 270)
assert.equal(clip.duration, 12)
assert.ok(stats.walk > 30 && stats.run > 30 && stats.planted > 1000 && stats.foot < 0.002)
assert.deepEqual(stats.contact, [63, 116])
assert.ok(stats.grip.every((n) => n < 0.001) && stats.finger.every((n) => n > 0.3))
assert.ok(stats.farGrip.every((n) => n < 0.0055) && stats.nearest.every((n) => n > 0.003))
assert.equal(stats.skinInCase, 0)
assert.ok(stats.maxReachStep < 0.06 && stats.replay < 1e-5)
console.log(JSON.stringify(stats))
