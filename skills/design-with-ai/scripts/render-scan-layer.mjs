import { DoubleSide, MeshBasicMaterial } from 'three'

export function scanPass({ renderer, spark, environment, occluders, foreground }) {
  if (!renderer.isWebGLRenderer || spark.autoUpdate !== false || !spark.isObject3D ||
      !environment.getObjectById(spark.id) || new Set([environment, occluders, foreground]).size !== 3 ||
      ![environment, occluders, foreground].every(s => s.isScene) ||
      occluders.background || foreground.background) {
    throw Error('Use separate scenes with manual Spark updates and transparent overlays')
  }
  const depth = new MeshBasicMaterial({ colorWrite: false, depthWrite: true, side: DoubleSide })
  let busy = false
  let disposed = false
  return {
    async render(camera) {
      if (busy || disposed || renderer.getRenderTarget() || !camera.isCamera) {
        throw Error('Expected one live canvas render at a time')
      }
      busy = true
      const clear = renderer.autoClear
      const override = occluders.overrideMaterial
      try {
        camera.updateWorldMatrix(true, false)
        for (const scene of [environment, occluders, foreground]) scene.updateMatrixWorld(true)
        await spark.update({ scene: environment, camera })
        const start = performance.now()
        while (spark.sorting || spark.sortDirty) {
          if (performance.now() - start > 4000) throw Error('Spark sort timeout')
          await new Promise(resolve => setTimeout(resolve, 1))
        }
        if (renderer.getContext().isContextLost()) throw Error('Lost WebGL context')
        renderer.autoClear = true
        renderer.render(environment, camera)
        renderer.autoClear = false
        renderer.clearDepth()
        occluders.overrideMaterial = depth
        renderer.render(occluders, camera)
        renderer.render(foreground, camera)
      } finally {
        renderer.autoClear = clear
        occluders.overrideMaterial = override
        busy = false
      }
    },
    dispose() {
      if (busy) throw Error('Render still active')
      depth.dispose()
      disposed = true
    },
  }
}
