# Repeatable terrain and placement

Use this route for an editable landscape, a playable outdoor area or a reusable
environment. Keep terrain authoring separate from production scene ownership.
A camera sequence for a film returns to video-production.

## Select the source

For an existing Three.js project, use fieldHeight(x, z, seed) from
scripts/world-scatter.mjs for a small ImprovedNoise field. Build a regular grid
in X/Z with Y up, update normals and bounds, then measure the actual surface.
Keep terrain resolution, units, origin and seed with the source.

For the optional [Procedural Terrains runtime](https://github.com/ZyFou/ProceduralTerrains/tree/main/packages/procedural-terrains),
use a separate WebGL2 generation project. On this Windows host the reviewed
package lives under `$HOME/AppData/Local/AgentHub/design-tools/world-3d/terrain`.
The tested pairing is procedural-terrains 2.1.0 and three 0.185.1.
Do not force its peer dependency into a newer application. Provision only on
request. The runtime package and Three.js are MIT. Check any imported imagery,
plugins and material rights separately. Use the local noise source when offline.
Treat JS, workers and shaders as active code. Keep the studio backend and
external imagery providers disabled unless required and authorized.

In a local module with the isolated packages resolved by Vite or an import map,
stage the skill's scripts/terrain-generator.mjs and supply a WebGLRenderer and
an initialized camera. Use a fresh destination for each job.

~~~js
import { landscape } from './terrain-generator.mjs'
const files = await landscape(renderer, camera, 1337)
const glb = files['terrain.glb']
~~~

The helper returns named byte arrays. Save the GLB and the matching height,
color and metadata files inside the job, retaining only approved relative
paths. Compare hashes for two runs with identical settings. Inspect compiler
warnings, output geometry and non-flat height data. In particular, check for
driver differences if the climate shader warns about an uninitialized value.
Load the GLB with the receiving project's loader. Check bounds and orientation.
Use actual triangle intersections for collisions and grounding because CPU
height estimates can differ from GPU elevations.

## Place and inspect

In the receiving app stage scripts/world-scatter.mjs with the project's
Three.js. Pass a static mesh with normals. Positions, density masks and normals
are mesh-local. Use a base-pivot prototype with Y up and independent seeds for
each layer. Example in local units with a straight road along Z:

~~~js
import { scatter } from './world-scatter.mjs'
const trees = scatter(surface, treeGeometry, bark, 3500, 344,
  (p, n) => p.y > lake + 0.35 && n.y > 0.78 && Math.abs(p.x) > 3)
~~~

The helper adds one InstancedMesh under the surface. It bounds placement attempts.
Check trees.count, bounds, trunk bases, path and building clearance including
canopy radius. Point masks alone do not guarantee separation. Use the same
seed and mesh order for repeat tests. Budget the actual draw calls and test
near, far and grazing views. For a camera crossing, follow
[spatial checks](spatial-quality.md). Release owned buffers on unload.

## Optional progressive lighting

For a semi-static lighting study stage scripts/lightmap-study.mjs. Use a
separate scene with cloned geometry, materials and lights. The Three.js
ProgressiveLightMap add-on moves lights and writes uv1 and lightMap.
It needs WebGL, non-overlapping UVs per receiver and shadow maps enabled.
Use even sample counts so the final pass reaches the displayed texture.

~~~js
import { accumulate } from './lightmap-study.mjs'
renderer.shadowMap.enabled = true
sun.castShadow = true
const study = accumulate(renderer, camera, [ground, prop], [sun], 48, i => {
  sun.position.set(3 + 0.75 * Math.sin(i * 13), 5, 1 + 0.9 * Math.cos(i * 7))
})
renderer.render(scene, camera)
~~~

Compare against a lightmap-disabled control under the same camera. Check
contact shadows, UV seams, clipping and bleeding. Discard the study and call
study.dispose() after capture. This is a runtime preview. Use a separate
Blender bake and verify the resulting shader for a persistent lightmap.
