import { load } from '@hackbuild/ik'
import { solveTwoBone, curlFingers } from '@hackbuild/ik/three'
import { Vector3, Quaternion } from 'three'

const vector = (v) => v?.isVector3 && v.toArray().every(Number.isFinite)
const unit = (q) => q?.isQuaternion && Math.abs(q.lengthSq() - 1) < 1e-5

// The marker belongs to the wrist. Its offset is calibrated against the closed, skinned hand.
export async function makeGrip({ upper, lower, hand, fingers, side, marker, pole }) {
  if (
    !['left', 'right'].includes(side) ||
    !vector(pole) ||
    pole.lengthSq() < 1e-8 ||
    lower?.parent !== upper ||
    hand?.parent !== lower ||
    marker?.parent !== hand ||
    ![upper, lower, hand].every((b) => b?.isBone) ||
    !vector(marker?.position)
  )
    throw Error('Check arm, marker and world pole')
  const seen = new Set()
  for (const key of ['thumb', 'index', 'middle', 'ring', 'little']) {
    const chain = fingers?.[key]
    if (
      !Array.isArray(chain) ||
      chain.length !== 3 ||
      !Array.from(chain).every((b, i) => {
        if (!b?.isBone || b.parent !== (i ? chain[i - 1] : hand) || seen.has(b)) return false
        seen.add(b)
        return true
      })
    )
      throw Error('Check finger chain: ' + key)
  }
  await load()
  const direction = pole.clone().normalize()
  return function grip(target, orientation, weight, curl, tolerance) {
    if (
      !vector(target) ||
      !unit(orientation) ||
      ![weight, curl].every((w) => Number.isFinite(w) && w >= 0 && w <= 1) ||
      !Number.isFinite(tolerance) ||
      tolerance <= 0
    )
      throw Error('Invalid grip request')
    const scale = hand.getWorldScale(new Vector3())
    if (
      scale.x <= 0 ||
      !vector(scale) ||
      Math.max(...scale.toArray()) - Math.min(...scale.toArray()) > 1e-4
    )
      throw Error('Use a positive uniform rig scale')
    const wrist = target
      .clone()
      .sub(marker.position.clone().multiply(scale).applyQuaternion(orientation))
    const start = hand.getWorldQuaternion(new Quaternion())
    if (weight > 0) {
      solveTwoBone(upper, lower, hand, wrist, direction, { weight })
      hand.quaternion.copy(
        lower.getWorldQuaternion(new Quaternion()).invert().multiply(start.slerp(orientation, weight)),
      )
      hand.updateWorldMatrix(true, true)
    }
    if (curl > 0) curlFingers(hand, lower, fingers, side, curl)
    upper.updateWorldMatrix(true, true)
    const gap = marker.getWorldPosition(new Vector3()).distanceTo(target)
    if (!Number.isFinite(gap)) throw Error('Non-finite grip result')
    return { gap, reached: weight === 1 && gap <= tolerance }
  }
}
