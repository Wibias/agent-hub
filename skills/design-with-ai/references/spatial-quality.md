# Clearances in a measured scene

A Gaussian cloud has no collision surface. Use explicit triangle proxies
aligned to measured features. Confirm units, origin and axes against the
loaded action. Export world coordinates after transforms. For skin or morph
deformation, evaluate the pose first and bake the current surface (e.g.
StaticGeometryGenerator from [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh),
MIT). Refresh bounds on each new pose, rebuild if topology changes.

Run from the consuming project with local three and three-mesh-bvh
(tested with 0.187.0 and 0.10.1). Supply a JSON file like this crossing:

```json
{"triangles":[[[-5,-5,0],[5,-5,0],[0,5,0]]],"path":[[0,0,1],[0,0,-1]],"radius":0.1}
```

`node "$skill/scripts/geometry-validation.mjs" path.json` reports zero-based
blocked segment indices and fails on touch, crossing or invalid input.
For a clear control keep both positions at least one unit above the plane.
Use a positive radius covering the camera near plane and safety margin.
Sample the actual eased path densely including intermediate turns and
split at cuts. Validate each starting position is in free space separately.
The check sweeps a sphere across straight segments against static surfaces.
It cannot detect containment without surface contact, estimate missing
geometry, or prove clearance against moving objects between poses.

For contacts, compare world foot markers to the floor and measure horizontal
drift across planted frames. Exclude intended touches only for the named
contact interval. Review the rendered camera for occlusion, framing, clipping
and holes, including the first playable frame and return path.
