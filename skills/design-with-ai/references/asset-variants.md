# Local world and outfit variants

For generated shells and shared LODs see [parametric worlds](parametric-worlds.md).

Keep the editable Blender rig, materials and Geometry Nodes. Work in a trusted
asset directory with explicitly cleared layers, nested references and plugins.
USD and native extensions can read files or execute plugins. Do not fetch
unreviewed paths. Use isolated Windows CPython 3.11 with
`python -m pip install --only-binary=:all: usd-core==26.11 libigl==2.6.3`.
[OpenUSD](https://github.com/PixarAnimationStudios/OpenUSD/blob/dev/LICENSE.txt)
uses TOST 1.0. [libigl](https://github.com/libigl/libigl-python-bindings) ships
MPL 2.0 and GPL components. Do not redistribute the wheels with the skill.

## Compose and reload

[scene-variants.py](../scripts/scene-variants.py) composes adjacent Y-up metre USD layers
with a default prim. Give every slot a unique identifier and a named selection.
Use a fresh output beside the source layers. Example plan:

~~~json
{"slots":{"Actor":{"choices":{"coat":"Coat.usda","shirt":"Shirt.usda"},"select":"coat"},"Plant":{"choices":{"pine":"Pine.usda"},"select":"pine"}},"scatter":{"prototype":"Plant","positions":[[2,0,1],[4,0,1]]}}
~~~

Run `python scripts/scene-variants.py plan.json shot.usda` from the skill folder.
Keep source hashes, selections and the exact positions plan beside each take.
Inspect composed descendants after reopening, then import into Blender and
check variants again. Preserve layer-relative paths. Never publish partial output.
The core wheel composes scenes without a renderer.

In the Windows control Blender 5.3.1 imported the USD scatter but the exported GLB
only exposed its prototype. When the runtime inspection confirms this specific loss,
use [restore-scatter.mjs](../scripts/restore-scatter.mjs) in the project adapter:
`restoreScatter(THREE, gltf.scene, prototypeMesh, plan.scatter.positions)`.
Only use a single rigid leaf prototype at origin, translation-only Y-up instances,
and no existing copies. This replaces the leaf. Do not duplicate preserved instancing.
Check instance count, matrices and actual camera rendering. Three.js 0.188 matched
all 1,000 positions on each of three simple variant controls.

## Garment clearance

After [fitting](character-creation.md), export evaluated world vertices in metres
at identical timestamps from Blender. Store a numeric NPZ with body [T,V,3],
cloth [T,P,3] and body faces [F,3] as zero-based integer triangles. Keep topology
stable, use one outward-oriented closed non-self-intersecting body and sample
cloth seams and contact areas densely. No helper faces or open shells.
Run `python scripts/garment-clearance.py sampled.npz .005` for a 5 mm example limit.
Negative means inside. Exit 2 flags below-limit samples. Other errors block evidence.
Inspect the reported frame and vertex before adjusting weights or fit. Vertex
samples cannot rule out triangle crossings or contact between frames. The Windows
control used a tetrahedron at +10 and -20 mm, not a production garment simulation.
