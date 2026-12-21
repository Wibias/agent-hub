import { createProceduralHuman } from 'three-procedural-locomotion'

export const kinemap = () => {
  const map = { hips: 'pelvis', spine: 'spine_01', chest: 'spine_03', neck: 'neck_01', head: 'Head' }
  for (const [side, s] of [
    ['left', 'l'],
    ['right', 'r'],
  ]) {
    map[side] = { thigh: 'thigh_' + s, shin: 'calf_' + s, foot: 'foot_' + s, toe: 'ball_' + s }
    const fingers = Object.fromEntries(
      ['index', 'middle', 'ring', 'pinky', 'thumb'].map((name) => [
        name,
        [1, 2, 3].map((i) => name + '_0' + i + '_' + s),
      ]),
    )
    map[side + 'Arm'] = {
      shoulder: 'clavicle_' + s,
      upperArm: 'upperarm_' + s,
      forearm: 'lowerarm_' + s,
      hand: 'hand_' + s,
      fingers,
    }
  }
  return map
}

// Use a fresh, metre-scale GLTFLoader scene. The mannequin loads in a clip pose.
export function kinematicWalker(model, ground, seed) {
  if (
    !Number.isSafeInteger(seed) ||
    !Array.isArray(ground) ||
    !ground.length ||
    Array.from(ground).some((o) => !o?.isMesh)
  )
    throw Error('Provide a seed and walkable meshes')
  const map = kinemap(),
    byName = new Map(),
    skins = []
  model.traverse((o) => {
    if (o.isSkinnedMesh) skins.push(o)
    if (o.isBone) {
      if (!o.name || byName.has(o.name)) throw Error('Ambiguous rig')
      byName.set(o.name, o)
    }
  })
  if (!skins.length) throw Error('Expected the skinned KinemIQ mannequin')
  const check = (value) => {
    if (typeof value !== 'string') return Object.values(value).forEach(check)
    if (!byName.has(value)) throw Error('Missing KinemIQ joint: ' + value)
  }
  check(map)
  for (const skin of skins) skin.pose()
  model.updateWorldMatrix(true, true)
  for (const mesh of ground) mesh.updateWorldMatrix(true, false)
  const human = createProceduralHuman({ model, mapping: map, ground, seed })
  if (human.warnings.length) {
    human.dispose()
    throw Error('Inspect bind pose, axes and scale: ' + JSON.stringify(human.warnings))
  }
  return human
}
