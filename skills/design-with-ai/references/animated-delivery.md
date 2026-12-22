# Deliver an animated character in Three.js

Use this route only for owned, embedded GLB 2.0 copies with animation, uniquely
named targets and no custom extensions. Keep the rigged source editable.
For a VRM avatar keep its [humanoid metadata](vrm-bridge.md). For static meshes
keep [the static pipeline](web-3d-optimization.md) and its input guard.

## Make separate candidates

Use a private project with the reviewed [dependencies](../UPSTREAM.md#animated-delivery).
Stage both scripts beside the project's packages. Only parse trusted local
models. Native tools have caller privileges. Run from a fresh output directory.

```powershell
node optimize-animated-glb.mjs actor.glb packed.glb
if ($LASTEXITCODE) { throw 'Check animation bindings, morph names and input format' }
& $gltfpack -i actor.glb -o half.glb -si 0.5 -kn -km -ke -cc -vpf
if ($LASTEXITCODE) { throw 'Discard the incomplete LOD' }
```

Set $gltfpack to the reviewed local executable. The first command resamples
channels, encodes using Meshopt and reopens the result to compare channel,
clip, joint and shape identities and timing. It refuses to overwrite a file.
The second is optional. Give it a new output path and the original source.
The target ratio is a request. Count actual triangles. Keep float positions
here because the default quantized transform changed the morph binding on
the Windows fixture. Multiple skin weight sets can be reduced to the strongest
four influences. Reject unacceptable deformation even when the file is smaller.

## Compare the loaded clips

Use the project's GLTFLoader with setMeshoptDecoder and the matching local
Three decoder. Check the expected names of *all* clips, including extras.
Run each comparison with fresh, independent loads before starting other mixers.

```js
import { compareTake } from './compare-take.mjs'
const source = await loader.loadAsync('/actor.glb')
const variant = await loader.loadAsync('/packed.glb')
const report = compareTake(source, variant, 'Stride', 30,
  { position: .005, angle: .01, weight: .005 })
```

Choose limits from the actual shot and units before comparing. The example uses
metres, radians and normalized weight. Sample at delivery fps including the
endpoint. Repeat at a finer rate for rapid movement. Compare world joints
and named morph values, then check rendered deformation separately. Inspect
eyelid closure, seams, silhouette, root motion, planted feet and hand contacts
at matching poses and lighting. Cross the detail boundary both ways during
motion. Share an absolute clip time between levels. Check the real shader,
picking, frame time, texture residency and transfer bytes separately. Release
the comparison copies when done. A curve comparison cannot approve pixels.

## Optional large, partitioned world

Only use 3d-tiles-renderer for an existing reviewed tileset with bounds,
geometric errors and refinement hierarchy. It does not partition an ordinary
GLB. Keep moving actors outside tile disposal. Inspect all nested URIs, serve
authorized tiles and decoders on the same origin, block other requests and
avoid hosted plugins or credentials. Start with a small two-level set.

```js
import { TilesRenderer } from '3d-tiles-renderer/three'
const tiles = new TilesRenderer('/tileset.json')
tiles.setCamera(camera)
scene.add(tiles.group)
function beforeRender() {
  tiles.setResolutionFromRenderer(camera, renderer)
  camera.updateMatrixWorld()
  tiles.update()
}
function teardown() {
  scene.remove(tiles.group)
  tiles.dispose()
}
```

Run beforeRender after camera changes each frame. Observe requested files,
visible triangles, holes, errors, cache eviction and GPU use on a far, near,
far pass and after resize. Budget the LRU cache for the actual host. The
small Windows study verified two locally served GLBs and reverse refinement.
It does not establish a safe world size or full GPU memory bound.

For static source OBJ geometry that still needs a tileset, use [optional spatial tiling](static-tiles.md).

For an approved character shared with Godot, [check the export and sampled poses](actor-comparison.md) before optimization and repeat on each supported variant.
