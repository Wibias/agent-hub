import { AnimationClip, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack } from 'three'

function checked(values, size) {
  if (!Array.isArray(values) || values.length !== size || !values.every(Number.isFinite)) {
    throw Error('Invalid contact sample')
  }
  return values
}

export function contactClip(actor, source, fit) {
  const { bones, frames, fps } = source
  const names = Object.keys(bones)
  const root = names.find(name => bones[name].parent === null)
  if (!root || fit.fps !== fps || !Number.isInteger(fps) || fps < 1 || fps > 120 ||
      frames.length < 2 || frames.length !== fit.frames.length ||
      checked(fit.peak, 3).some((value, i) => value < 0 || value > checked(source.thresholds, 3)[i])) {
    throw Error('Mismatched or rejected take')
  }
  actor.updateWorldMatrix(true, true)
  for (const [i, frame] of fit.frames.entries()) {
    const poses = new Map()
    for (const name of names) {
      const { parent, offset } = bones[name]
      const parentPose = poses.get(parent)
      const position = name === root ? new Vector3(...checked(frame.root, 3)) :
        new Vector3(...checked(offset, 3)).applyQuaternion(parentPose.rotation).add(parentPose.position)
      const rotation = new Quaternion(...checked(frame.local[name], 4))
      if (Math.abs(rotation.length() - 1) > 1e-5) throw Error('Invalid bone rotation')
      rotation.normalize()
      if (parentPose) rotation.premultiply(parentPose.rotation)
      poses.set(name, { position, rotation })
    }
    const targets = Object.entries(frames[i].targets)
    if (!targets.length) throw Error('Missing targets')
    for (const [name, goal] of targets) {
      const pose = poses.get(name)
      const q = new Quaternion(...checked(goal.rotation, 4))
      if (!pose || Math.abs(q.length() - 1) > 1e-5 ||
          pose.position.distanceTo(new Vector3(...checked(goal.position, 3))) > source.thresholds[0] ||
          pose.rotation.angleTo(q.normalize()) > source.thresholds[1]) {
        throw Error('Contact mismatch at frame ' + i)
      }
    }
  }
  const times = frames.map((_, i) => i / fps)
  const tracks = []
  for (const name of names) {
    const matches = actor.getObjectsByProperty('name', name)
    const bone = matches[0]
    const spec = bones[name]
    if (matches.length !== 1 || !bone.isBone || !bone.parent ||
        (name === root ? spec.parent !== null : bone.parent.name !== spec.parent ||
          bone.position.distanceTo(new Vector3(...checked(spec.offset, 3))) > 1e-5) ||
        bone.scale.distanceTo(new Vector3(1, 1, 1)) > 1e-5) {
      throw Error('Mismatched contact rig at ' + name)
    }
    const inverse = new Quaternion()
    if (name === root) {
      const parent = bone.parent
      if (parent.getWorldScale(new Vector3()).distanceTo(new Vector3(1, 1, 1)) > 1e-5) {
        throw Error('Expected a rigid parent')
      }
      inverse.copy(parent.getWorldQuaternion(new Quaternion())).normalize().invert()
      const positions = fit.frames.flatMap((f, i) => {
        if (checked(f.root, 3).some((v, j) => v !== frames[i].root[j])) throw Error('Changed root')
        return parent.worldToLocal(new Vector3(...f.root)).toArray()
      })
      tracks.push(new VectorKeyframeTrack(bone.uuid + '.position', times, positions))
    }
    let previous
    const values = fit.frames.flatMap(f => {
      const q = new Quaternion(...f.local[name])
      q.normalize().premultiply(inverse)
      if (previous && previous.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w)
      previous = q
      return q.toArray()
    })
    tracks.push(new QuaternionKeyframeTrack(bone.uuid + '.quaternion', times, values))
  }
  return new AnimationClip('Contact', times.at(-1), tracks)
}
