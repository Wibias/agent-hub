import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const files = {
  KinemIQ_Mannequin: '3d1306e089f6374dc48fa6eb1354e94bd2ef4a8b1a90886ae23821cbfda93d3d',
  Jump_take_off: 'a210e6bff6e9de6571d08b96c4c6797992a5d3cb7f77fb9191a0a6775452e642',
  Jump_in_the_air: '9d06a413a8f196a51b96bde20d41344f8a51c03b6a014582aab862f266e91de2',
  Jump_landing: '17bc8dc499983f1de5bd4117bcab42810e63a51dd27ac526911a73d54dfa1621',
  Move_climb_up_1_m: '80ac0c8d4f513e4ba2ec0b3713232f2357bdd5bb23b92c69a82bdb961b404d9c',
}

export async function fixture(root = 'kin') {
  const clips = {}
  let actor
  for (const [name, hash] of Object.entries(files)) {
    const data = await readFile(resolve(root, name === 'KinemIQ_Mannequin' ? '.' : 'GLB', name + '.glb'))
    if (createHash('sha256').update(data).digest('hex') !== hash) throw Error('Unexpected GLB ' + name)
    const loader = new GLTFLoader().register(parser => ({
      name: 'neutral',
      beforeRoot() {
        const json = parser.json
        if ([...json.buffers, ...json.images ?? []].some(item => item.uri)) throw Error('External data')
        json.materials = json.materials?.map(() => ({}))
      },
    }))
    const gltf = await loader.parseAsync(Uint8Array.from(data).buffer, '')
    if (!actor) actor = gltf.scene
    else clips[name] = gltf.animations[0]
  }
  return { actor, clips }
}

export function course(height, face = 0.6) {
  return [[-3, 3, -3, 3, -0.2, 0], [-1, 1, face, 2.4, 0, height]]
}
