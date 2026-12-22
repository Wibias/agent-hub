# Generate and verify a modular street

Use trusted inputs and private Windows CPython 3.11 x64. Install
`pip install manifold3d==4.0.0` ([Apache-2.0](https://github.com/elalish/manifold)).
Keep architecture, decoration, collision and delivery variants separate.

~~~powershell
python scripts/build-parametric-world.py 20 street.json
& $blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python-expr "import bpy; bpy.ops.wm.read_factory_settings(use_empty=True)" -P "$dwa/scripts/street-nodes.py" -- street.json street.blend
~~~

[Manifold shells](../scripts/build-parametric-world.py) use Z-up metres,
alternating street sides, open doorways, ground slabs and window openings.
[Street nodes](../scripts/street-nodes.py) build three facade palettes,
pitched roofs and an editable shared Geometry Nodes group for window ledges.
Use fresh outputs and stop on errors. These are empty shells. Author floors,
stairs, furniture and paths explicitly before claiming playable interiors.

Reopen the .blend, check each evaluated ledge array, export a static GLB
with modifiers applied and keep the editable source. Confirm the shader
base colors survived. In Three.js raycast each door and adjacent solid wall
at character height, then walk a capsule through the openings. Inspect the
actual WebGL views at ground level and from above. Compare [USD selections
and missing instances](asset-variants.md) before adding any replacements.

## Optional shared LOD topology

Default to [static GLB optimization](web-3d-optimization.md) for ordinary assets.
For untextured static props with identical indices and vertex correspondence,
use `pip install fast-simplification` ([MIT](https://github.com/pyvista/fast-simplification),
Windows control 0.2.0). Supply an NPZ with floating vertices [variants,V,3]
and shared integer faces [F,3]. Run [replay-lod.py](../scripts/replay-lod.py):

~~~powershell
python scripts/replay-lod.py trees.npz .5 middle.npz
python scripts/replay-lod.py trees.npz .85 far.npz
~~~

The fraction means requested removal. Check actual triangle counts, silhouette,
intersections and normal orientation per variant. Recompute normals. Never apply
to skin, morphs, UV seams or different layouts. Preserve originals. Group visible
instances by level, refresh their matrices and bounds, and inspect transitions
along the camera path. The Windows control used 512, 256 and 76 triangles for
two related prop shapes. No universal distance or triangle budget follows.
