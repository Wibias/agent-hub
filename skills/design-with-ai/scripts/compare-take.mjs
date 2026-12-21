import { AnimationMixer, LoopOnce, Quaternion, Vector3 } from 'three'

// Compare two fresh GLTFLoader results before attaching either to a live mixer.
export function compareTake(source, variant, clipName, fps, limits) {
  const keys = ['position', 'angle', 'weight']
  if (!Number.isInteger(fps) || fps < 1 || fps > 240 ||
      !keys.every(k => Number.isFinite(limits[k]) && limits[k] >= 0))
    throw Error('Provide fps and finite nonnegative limits in scene units, radians and weight')
  function open(asset) {
    const clips = asset.animations.filter(c => c.name === clipName)
    if (!clipName || clips.length !== 1 || !(clips[0].duration > 0) || clips[0].duration * fps > 36000)
      throw Error('Need one matching, bounded clip')
    const joints = new Map(), shapes = new Map()
    asset.scene.traverse(o => {
      if (o.isSkinnedMesh) for (const b of o.skeleton.bones) {
        if (!b.name || (joints.has(b.name) && joints.get(b.name) !== b))
          throw Error('Ambiguous joint')
        joints.set(b.name, b)
      }
      for (const [name, i] of Object.entries(o.morphTargetDictionary ?? {})) {
        const id = JSON.stringify([o.name, name])
        if (!o.name || !name || shapes.has(id)) throw Error('Ambiguous shape')
        shapes.set(id, () => o.morphTargetInfluences[i])
      }
    })
    if (!joints.size && !shapes.size) throw Error('No rig or shapes')
    const mixer = new AnimationMixer(asset.scene)
    const action = mixer.clipAction(clips[0]).setLoop(LoopOnce, 1)
    action.clampWhenFinished = true
    action.play()
    return { joints, shapes, mixer, duration: clips[0].duration, root: asset.scene }
  }
  const a = open(source), b = open(variant)
  try {
    for (const field of ['joints', 'shapes'])
      if (a[field].size !== b[field].size || [...a[field].keys()].some(k => !b[field].has(k)))
        throw Error('Changed ' + field)
    if (Math.abs(a.duration - b.duration) > 1e-5) throw Error('Changed duration')
    const peak = { position: 0, angle: 0, weight: 0 }
    const p = new Vector3(), q = new Vector3(), r = new Quaternion(), s = new Quaternion()
    const last = Math.ceil(a.duration * fps)
    for (let i = 0; i <= last; i++) {
      for (const data of [a,b]) {
        data.mixer.setTime(Math.min(i / fps, data.duration))
        data.root.updateMatrixWorld(true)
      }
      for (const [name, bone] of a.joints) {
        const other = b.joints.get(name)
        peak.position = Math.max(peak.position, bone.getWorldPosition(p).distanceTo(other.getWorldPosition(q)))
        peak.angle = Math.max(peak.angle, bone.getWorldQuaternion(r).angleTo(other.getWorldQuaternion(s)))
      }
      for (const [id, value] of a.shapes)
        peak.weight = Math.max(peak.weight, Math.abs(value() - b.shapes.get(id)()))
    }
    for (const k of keys) if (!Number.isFinite(peak[k]) || peak[k] > limits[k])
      throw Error(k + ' exceeds tolerance: ' + peak[k])
    return { samples: last+1, joints: a.joints.size, shapes: a.shapes.size, peak }
  } finally {
    for (const data of [a,b]) {
      data.mixer.stopAllAction()
      data.mixer.uncacheRoot(data.root)
    }
  }
}
