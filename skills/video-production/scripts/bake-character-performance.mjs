import { AnimationClip, VectorKeyframeTrack, QuaternionKeyframeTrack } from 'three'

// Record parent-local transforms for named nodes under fixed parents. Sample 0 is the first displayed pose.
export function bakePerformance({ name, nodes, fps, frames, evaluate }) {
  if (
    typeof name !== 'string' ||
    !name.trim() ||
    typeof evaluate !== 'function' ||
    !Number.isInteger(fps) ||
    fps < 1 ||
    fps > 120 ||
    !Number.isInteger(frames) ||
    frames < 2 ||
    frames > 36000 ||
    !Array.isArray(nodes) ||
    !nodes.length ||
    nodes.length * frames > 1000000
  )
    throw Error('Invalid clip, rate or sample budget')
  const names = new Set(),
    times = new Float32Array(frames)
  const channels = Array.from(nodes).map((node) => {
    if (
      !node?.isObject3D ||
      !node.scale.toArray().every(Number.isFinite) ||
      !/^[a-zA-Z_][a-zA-Z_0-9-]*$/.test(node.name) ||
      names.has(node.name)
    )
      throw Error('Need unique binding names')
    names.add(node.name)
    return {
      node,
      parent: node.parent,
      label: node.name,
      scale: node.scale.clone(),
      p: new Float32Array(frames * 3),
      q: new Float32Array(frames * 4),
    }
  })
  for (let frame = 0; frame < frames; ++frame) {
    times[frame] = frame / fps
    if (evaluate(frame, frame / fps)?.then) throw Error('Evaluate synchronously after assets load')
    for (const { node, parent, label, scale, p, q } of channels) {
      if (
        node.parent !== parent ||
        node.name !== label ||
        !node.scale.equals(scale) ||
        !node.position.toArray().every((x) => Number.isFinite(Math.fround(x))) ||
        !(Math.abs(node.quaternion.lengthSq() - 1) < 1e-5)
      )
        throw Error('Check hierarchy, scale and transform on ' + label + ' at ' + frame)
      node.position.toArray(p, frame * 3)
      const rot = node.quaternion.clone().normalize()
      if (frame && rot.dot(rot.clone().fromArray(q, frame * 4 - 4)) < 0)
        rot.set(-rot.x, -rot.y, -rot.z, -rot.w)
      rot.toArray(q, frame * 4)
    }
  }
  return new AnimationClip(
    name,
    frames / fps,
    channels.flatMap(({ label, p, q }) => [
      new VectorKeyframeTrack(label + '.position', times, p),
      new QuaternionKeyframeTrack(label + '.quaternion', times, q),
    ]),
  )
}
