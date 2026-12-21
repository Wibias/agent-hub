import { createTerrain } from 'procedural-terrains'
import { exportTerrain } from 'procedural-terrains/export'

export async function landscape(renderer, camera, seed) {
  if (!Number.isSafeInteger(seed)) throw Error('Expected integer seed')
  const terrain = await createTerrain({renderer, configuration: {
    layout: {chunkCount: 4, chunkSize: 64}, heightScale: 38,
    source: {kind: 'noise', seed, octaves: 6}
  }})
  try {
    await terrain.prepare(camera)
    terrain.update(0, {camera})
    const result = await exportTerrain(terrain, {
      format: 'glb', meshRes: 128, texRes: 512, heightRes: 256,
      bakeColor: true, exportHeightmap: true
    })
    if (!Object.keys(result.files).some(key => /\.glb$/i.test(key))) throw Error('Missing terrain GLB')
    return result.files
  } finally { terrain.dispose() }
}
