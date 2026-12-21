# Static GLB delivery and level of detail

Use for interactive static assets when texture residency, transfer size or
triangle throughput matters. Keep the source. Compare against the project's
existing delivery and the WebP copy in [Blender to Three.js](blender-gltf.md).
Keep a skinned character, morphs, animation, custom extensions or external
references on the original pipeline. The convenience script handles embedded
triangle meshes only.

## Produce copies

Use a reviewed native [gltfpack Windows release](https://github.com/zeux/meshoptimizer/releases/tag/v1.3)
with Basis Universal support. The tested private installation is under
`$HOME/AppData/Local/AgentHub/design-tools/world-3d` on Windows. Set $dwa to
the resolved skill path. Use a reviewed local GLB and a new destination.
A native parser has caller privileges. The EXE and local decoder files must
come from trusted sources. Keep MIT and Apache-2.0 notices for redistribution.
No account, online assets or remote decoder is required.

~~~powershell
$tools = "$HOME/AppData/Local/AgentHub/design-tools/world-3d"
node "$dwa/scripts/optimize-web-3d.mjs" "$tools/pack/gltfpack.exe" scene.glb levels
if ($LASTEXITCODE) { throw 'Inspect the partial conversion and start in a new folder' }
~~~

The helper uses meshopt, UASTC KTX2, named nodes, materials and extras.
It requests 100/50/20 percent triangles with maximum texture dimensions of
4096/2048/1024. Read levels.json for actual results. A simplifier may stop
early. Check protected metadata, picking, pivots, UV seams and object counts.
Reject lost interactive behavior even if all names survive.

## Verify the browser

Stage scripts/verify-web-3d.mjs in an authorized test module alongside the
project's Three.js. Serve the matching three/examples/jsm/libs/basis files
locally under /basis/ and approved output under /levels/. Use the actual WebGL
renderer and a known node name. Distances below are illustrative scene units.

~~~js
import { loadLevels } from './verify-web-3d.mjs'
const lod = await loadLevels(renderer, '/levels', '/basis/', [0, 6, 11], 'Subject')
scene.add(lod)
~~~

This comparison loads all three levels. Dispose test meshes, materials and
textures when finished. For production, decide whether to stream levels
instead of retaining all three. Check the compressed GPU format, mip byte
lengths, actual level changes in both directions, interaction and first frame.
Verify base color in sRGB and normal/ORM in linear data space. Test at the
actual device pixel ratio. Compare identical camera and lighting, including a
grazing highlight and thin silhouettes. Keep WebP when transfer or startup is
more important and it wins the comparison. Report file bytes, estimated texture
residency and measured frame times separately.
