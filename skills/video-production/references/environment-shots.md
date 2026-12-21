# Environment shots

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
