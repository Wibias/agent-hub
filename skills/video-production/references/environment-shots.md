# Environment shots

## Parallax from a still

Own the timed shot even when the requested output is a Blender take.
Reuse the [projected stage](../../design-with-ai/references/depth-mapped-layers.md)
if available. Register colour, depth, normals and masks to the same crop
and reference camera. Separate the moving silhouette from the background.
Inpaint the area revealed at both ends of the move. Sweep the light across
the subject to check the normal direction and matte edges.

Set duration and frame rate before keying the camera. Measure the screen
drift of a chosen anchor against the agreed pixel limit at the start,
middle and end. Inspect newly visible edges throughout the rendered take.
Reduce the move or extend the clean plate if gaps appear.

## Procedural landscape

Use this source when a linear camera move needs an editable landscape. Reuse an
existing environment first. For a new procedural set use design-with-ai's
references/procedural-worlds.md and its isolated terrain generator. Preserve
seed, height scale, placements, lighting and source assets. Export a bounded
GLB and maps and reload them in the chosen shot renderer. Runtime instancing,
clouds and lightmaps require separate transfer or an authored Three.js shot.

Lock projection, aspect, fps and duration. Render from frame time rather than
wall clock. Sample the whole path against evaluated terrain and obstacles
including tree crowns. Check the nearest camera clearance, road continuity,
ground contact, LOD transitions and foliage shimmer. Freeze or precompute
progressive lighting before frame one. Review opening, closest pass and ending.
Use [code-driven shots](voxel-shots.md) for the local rendering and MP4 checks.
Keep the selected film renderer for the receiving edit.

## Through a generated or streamed set

For a prepared [house and matching layout](../../design-with-ai/references/procedural-architecture.md), lock seed, units, origin and lighting. Check lens and camera clearance through the actual doorway and around furniture. For a [tiled static environment](../../design-with-ai/references/static-tiles.md), preflight the complete camera path in both directions. Wait for requested detail and texture uploads at each output time, fail on holes or load errors and budget the cache. Keep [actors and contact cues](character-performance.md) outside disposable tile nodes. Inspect both sides of detail changes and cuts in the final edit.
