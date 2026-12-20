import { CCDIKSolver } from 'three/addons/animation/CCDIKSolver.js'
import { Vector3 } from 'three'

// List links from the effector's parent towards the root.
export function contactChain(mesh, target, effector, links) {
  const bones = mesh.skeleton.bones
  const indices = [target, effector, ...links.map(l => l.index)]
  if (!links.length || new Set(indices).size !== indices.length ||
      indices.some(i => !Number.isInteger(i) || !bones[i])) throw Error('Invalid bone indices')
  let child = bones[effector]
  for (const link of links) {
    if (child.parent !== bones[link.index]) throw Error('Broken IK hierarchy')
    child = child.parent
  }
  for (let bone = bones[target]; bone; bone = bone.parent) {
    if (indices.slice(1).some(i => bone === bones[i])) throw Error('Target moves with chain')
  }
  if (!bones[target].parent) throw Error('Target requires a parent transform')
  const solver = new CCDIKSolver(mesh, [{ target, effector, links, iteration: 32 }])
  const a = new Vector3(), b = new Vector3()
  return function solve(worldPoint, tolerance) {
    if (!worldPoint.toArray().every(Number.isFinite) || !(tolerance > 0 && Number.isFinite(tolerance))) {
      throw Error('Invalid contact point or tolerance')
    }
    const goal = bones[target]
    goal.position.copy(goal.parent.worldToLocal(a.copy(worldPoint)))
    mesh.updateWorldMatrix(true, true)
    solver.update()
    mesh.updateMatrixWorld(true)
    const gap = bones[effector].getWorldPosition(b).distanceTo(worldPoint)
    return { gap, reached: gap <= tolerance }
  }
}
