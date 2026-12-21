import { AnimationMixer, Vector3, Matrix4, Quaternion } from 'three'

const dt = 1 / 60

function prepare(actor, clips) {
  const bones = []
  actor.traverse((n) => {
    if (n.isBone) bones.push(n)
  })
  const names = new Set(bones.map((n) => n.name))
  if (
    bones.length !== 66 ||
    names.size !== 66 ||
    !['root', 'pelvis', 'ball_l', 'ball_r'].every((n) => names.has(n))
  )
    throw Error('Expected the KinemIQ mannequin')
  if (actor.getObjectByName('pelvis').parent !== actor.getObjectByName('root'))
    throw Error('Check pelvis parent')
  const bank = clips.map((input, i) => {
    const clip = input.clone()
    const pos = clip.tracks.find((t) => t.name === 'pelvis.position')
    const keys = new Set(clip.tracks.map((t) => t.name))
    if (
      !pos ||
      pos.getValueSize() !== 3 ||
      clip.tracks.some((t) => t !== pos && t.getValueSize() !== 4) ||
      keys.size !== 67 ||
      clip.tracks.length !== 67 ||
      !bones.every((b) => keys.has(b.name + '.quaternion')) ||
      !(clip.duration >= 0.3 && clip.duration <= 10) ||
      !clip.validate() ||
      clip.tracks.some((t) => !t.values.every(Number.isFinite))
    )
      throw Error('Invalid KinemIQ clip')
    const v = pos.values
    // This rig maps local pelvis -Y to actor +Z. Extract travel before looping.
    const dx = v.at(-3) - v[0],
      dz = v[1] - v.at(-2)
    const speed = i === 0 ? 0 : dz / clip.duration
    if (Math.abs(dx) > 0.1 || (i === 0 ? Math.abs(dz) > 0.01 : !(speed > 0)))
      throw Error('Expected idle then forward travel')
    pos.times.forEach((time, k) => {
      v[3 * k] -= (dx * time) / clip.duration
      v[3 * k + 1] += (dz * time) / clip.duration
    })
    return { clip, speed }
  })
  if (bank.length !== 3 || bank[1].speed >= bank[2].speed)
    throw Error('Expected idle, walk and jog in order')
  return { bones, bank }
}

function advance(p, speed, turnRate) {
  const mid = p.yaw + (turnRate * dt) / 2
  p.x += speed * dt * Math.sin(mid)
  p.z += speed * dt * Math.cos(mid)
  p.yaw += turnRate * dt
}

async function blend(actor, bank) {
  const { AnimationMachine, LinearBlendTree } = await import('animouse')
  const mixer = new AnimationMixer(actor)
  const tree = new LinearBlendTree(
    bank.map(({ clip, speed }) => ({
      action: mixer.clipAction(clip),
      value: speed,
      isSynchronized: speed > 0,
    })),
  )
  const machine = new AnimationMachine(tree, mixer)
  const p = { x: 0, z: 0, yaw: 0 }
  return {
    step(speed, turnRate) {
      tree.setBlend(speed)
      machine.update(dt)
      advance(p, speed, turnRate)
      return { ...p }
    },
    dispose() {
      mixer.stopAllAction()
      mixer.uncacheRoot(actor)
    },
  }
}

async function match(actor, bones, bank) {
  const { load, ClipSet, MotionMatcher } = await import('@hackbuild/motion-match')
  await load()
  const pelvis = actor.getObjectByName('pelvis')
  const feet = ['ball_l', 'ball_r'].map((n) => actor.getObjectByName(n))
  const hips = new Vector3()
  const set = new ClipSet(60)
  try {
    for (const { clip, speed } of bank) {
      const mixer = new AnimationMixer(actor)
      mixer.clipAction(clip).play()
      const data = { rotations: [], hips: [], feet: [], contacts: [], looped: true }
      const count = Math.round(clip.duration / dt)
      try {
        for (let i = 0; i < count; i++) {
          mixer.setTime((i * clip.duration) / count)
          actor.updateMatrixWorld(true)
          for (const b of bones) data.rotations.push(...b.quaternion.toArray())
          data.hips.push(...pelvis.getWorldPosition(hips).toArray())
          for (const foot of feet) {
            const v = foot.getWorldPosition(new Vector3())
            data.feet.push(v.x, v.y, v.z)
            data.contacts.push(v.y < 0.045)
          }
        }
      } finally {
        mixer.stopAllAction()
        mixer.uncacheRoot(actor)
      }
      for (const rate of speed ? [0, Math.PI / 4, -Math.PI / 4] : [0]) {
        const root = [],
          p = { x: 0, z: 0, yaw: 0 }
        for (let i = 0; i < count; i++) {
          root.push(p.x, p.z, p.yaw)
          advance(p, speed, rate)
        }
        set.add({ ...data, root })
      }
    }
    pelvis.updateWorldMatrix(true, false)
    // Convert from actor space before any wrapper motion can enter the inverse.
    const toParent = pelvis.parent.matrixWorld.clone().invert()
    const matcher = new MotionMatcher(set, {
      config: { weights: { trajectoryPosition: 5, trajectoryDirection: 4 } },
      params: { trajectoryHalflife: 0.08, halflife: 0.06 },
    })
    return {
      step(speed, turnRate) {
        const p = matcher.update(dt, { speed, turnRate })
        const pose = matcher.pose()
        bones.forEach((b, i) => b.quaternion.fromArray(pose.rotations, 4 * i).normalize())
        pelvis.position.copy(hips.fromArray(pose.hips).applyMatrix4(toParent))
        return { ...p, clip: matcher.last.clip, transitions: matcher.last.transitions }
      },
      dispose() {
        matcher.dispose()
        set.dispose()
      },
    }
  } catch (error) {
    set.dispose()
    throw error
  }
}

export async function animationController(actor, clips, mode = 'blend') {
  if (!['match', 'blend'].includes(mode)) throw Error('Choose one base writer')
  actor.updateWorldMatrix(true, false)
  if (!actor.matrixWorld.equals(new Matrix4())) throw Error('Build under an identity wrapper')
  const { bones, bank } = prepare(actor, clips)
  const driver = mode === 'blend' ? await blend(actor, bank) : await match(actor, bones, bank)
  let live = true
  return {
    speeds: bank.map((b) => b.speed),
    tick(speed, turnRate = 0) {
      if (
        !live ||
        !Number.isFinite(speed) ||
        speed < 0 ||
        speed > bank[2].speed ||
        !(Number.isFinite(turnRate) && Math.abs(turnRate) <= Math.PI / 4)
      )
        throw Error('Invalid tick')
      return driver.step(speed, turnRate)
    },
    dispose() {
      if (live) driver.dispose()
      live = false
    },
  }
}

export function waveLayer(actor) {
  const upper = actor.getObjectByName('upperarm_l'),
    lower = actor.getObjectByName('lowerarm_l'),
    hand = actor.getObjectByName('hand_l')
  if (
    !upper?.isBone ||
    !lower?.isBone ||
    !hand?.isBone ||
    lower.parent !== upper ||
    hand.parent !== lower
  )
    throw Error('Missing left arm')
  let saved
  function aim(bone, child, dir, weight) {
    const target = dir
      .applyQuaternion(actor.getWorldQuaternion(new Quaternion()))
      .applyQuaternion(bone.parent.getWorldQuaternion(new Quaternion()).invert())
      .normalize()
    const delta = new Quaternion().setFromUnitVectors(
      child.position.clone().applyQuaternion(bone.quaternion).normalize(),
      target,
    )
    bone.quaternion.premultiply(new Quaternion().slerp(delta, weight))
  }
  return {
    restore() {
      if (saved) {
        upper.quaternion.copy(saved[0])
        lower.quaternion.copy(saved[1])
        saved = null
      }
    },
    apply(time, weight) {
      if (saved || !Number.isFinite(time) || !Number.isFinite(weight) || weight < 0 || weight > 1)
        throw Error('Restore before a new arm layer')
      saved = [upper.quaternion.clone(), lower.quaternion.clone()]
      aim(upper, lower, new Vector3(1, 0.24, 0.34), weight)
      aim(lower, hand, new Vector3(Math.sin(time * 10) * 0.65, 1, 0.28), weight)
    },
  }
}
