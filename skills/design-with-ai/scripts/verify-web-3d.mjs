import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { LOD, LinearSRGBColorSpace, SRGBColorSpace, NoColorSpace } from 'three'

export async function loadLevels(renderer, folder, basisPath, distances, subject) {
  if (distances.length !== 3 || distances[0] !== 0 ||
      !distances.every((d,i) => Number.isFinite(d) && (!i || d > distances[i-1]))) {
    throw Error('Expected [0, midDistance, farDistance]')
  }
  const ktx = new KTX2Loader().setTranscoderPath(basisPath).detectSupport(renderer)
  const loader = new GLTFLoader().setKTX2Loader(ktx).setMeshoptDecoder(MeshoptDecoder)
  const lod = new LOD()
  try {
    for (const [i, name] of ['near','mid','far'].entries()) {
      const { scene } = await loader.loadAsync(folder + '/' + name + '.glb')
      if (subject && !scene.getObjectByName(subject)) throw Error('Lost interactive node ' + subject)
      scene.traverse(o => {
        if (!o.isMesh) return
        for (const m of [o.material].flat()) {
          if (m.map && m.map.colorSpace !== SRGBColorSpace) throw Error('Expected sRGB base color')
          for (const t of [m.normalMap, m.roughnessMap, m.metalnessMap, m.aoMap]) {
            if (t && ![NoColorSpace, LinearSRGBColorSpace].includes(t.colorSpace)) throw Error('Expected linear data map')
          }
        }
      })
      lod.addLevel(scene, distances[i], 0.05)
    }
    return lod
  } finally { ktx.dispose() }
}
