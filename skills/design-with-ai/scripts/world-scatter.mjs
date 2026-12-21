import { InstancedMesh, Object3D, Vector3, MathUtils } from 'three'
import { MeshSurfaceSampler } from 'three/addons/math/MeshSurfaceSampler.js'
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js'

const noise = new ImprovedNoise()

export function fieldHeight(x, z, seed) {
  return 9 * noise.noise(x / 40, z / 40, seed / 97) + 2 * noise.noise(x / 11, z / 11, seed / 31)
}

export function scatter(surface, geometry, material, count, seed, allowed) {
  if (!Number.isSafeInteger(seed) || !Number.isInteger(count) || count < 1 || count > 100000) {
    throw Error('Expected integer seed and 1..100000 instances')
  }
  let state = seed >>> 0
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
  const sample = new MeshSurfaceSampler(surface).setRandomGenerator(random).build()
  const trees = new InstancedMesh(geometry, material, count)
  const tmp = new Object3D(), p = new Vector3(), n = new Vector3()
  let used = 0
  for (let i = 0; i < count * 30 && used < count; i++) {
    sample.sample(p, n)
    if (!allowed(p, n)) continue
    tmp.position.copy(p)
    tmp.rotation.y = random() * Math.PI * 2
    tmp.scale.setScalar(MathUtils.lerp(0.55, 1.4, random()))
    tmp.updateMatrix()
    trees.setMatrixAt(used++, tmp.matrix)
  }
  trees.count = used
  trees.instanceMatrix.needsUpdate = true
  trees.computeBoundingSphere()
  surface.add(trees)
  return trees
}
