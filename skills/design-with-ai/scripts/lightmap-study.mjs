import { ProgressiveLightMap } from 'three/addons/misc/ProgressiveLightMap.js'

// The add-on reparents lights and rewrites uv1. Only pass disposable scene copies.
export function accumulate(renderer, camera, meshes, lights, samples, positionLights) {
  if (!renderer.isWebGLRenderer || !meshes.length || !lights.length ||
      !Number.isInteger(samples) || samples < 2 || samples > 512 || samples % 2 !== 0) throw Error('Invalid lightmap setup')
  for (const mesh of meshes) {
    if (!mesh.isMesh || !mesh.parent || mesh.isSkinnedMesh || mesh.isInstancedMesh ||
        !mesh.geometry.attributes.uv || !mesh.geometry.attributes.normal ||
        mesh.geometry.attributes.uv1 || Array.isArray(mesh.material) || mesh.material.lightMap) {
      throw Error('Use a detached study scene with static UV meshes and unused uv1')
    }
  }
  if (!lights.every(light => light.isLight) ||
      new Set(meshes.map(m => m.geometry)).size !== meshes.length) throw Error('Check lights and clone shared geometry')
  const map = new ProgressiveLightMap(renderer, 512)
  try {
    map.addObjectsToLightMap([...meshes, ...lights])
    for (let i = 0; i < samples; i++) {
      positionLights(i, lights)
      for (const light of lights) light.updateMatrixWorld()
      map.update(camera, Math.min(i + 1, 24), true)
    }
    return map
  } catch (error) {
    map.dispose()
    throw error
  }
}
