# Collision and navigation in captured rooms

Keep the [visible capture](gaussian-splats.md) separate from collision. Prefer surveyed, simplified triangles for floors, jambs, lintels and blocking furniture. Match world units, origin and axes to the loaded view. Keep the door leaf separate. Use only authorized local assets and protect private geometry.

## Check the proxy

Run `scripts/scan-collision.mjs` with local ESM dependencies resolvable from the script. Tested on Windows x64 with Node 24.22.1, [Three.js](https://threejs.org/docs/pages/GLTFLoader.html) 0.187.0, [Navcat](https://github.com/isaac-mason/navcat) 0.4.1 and mathcat 0.0.12. Supply a trusted GLB 2.0 with one static scene, embedded triangles, outward winding and no extensions, textures, animation or deformation. Bake instances and shear first.

```sh
node scripts/scan-collision.mjs room.glb
node scripts/scan-collision.mjs room.glb trial.json
```

The first command reports geometry in GLB scene coordinates. The second runs a single-entrance test. Example trial for a flat room in metres, +Y up, with an open portal across Z=0 and a cabinet blocking the direct line.

```json
{
  "worldFromGLB": [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1],
  "start": [0,0,4.2], "end": [0,0,-4],
  "door": [[-1,0,-0.1],[1,2.4,0.1]],
  "furniture": [[-0.8,0,1.8],[0.8,1.2,3.2]]
}
```

Set the column-major affine matrix from measured registration. It applies after node transforms. Supply independent world-space foot anchors and axis-aligned [minXYZ, maxXYZ] boxes. The thinner X/Z door dimension spans wall thickness. Use a solid floor-standing obstacle with a reachable top probe. The direct foot segment must encounter it. Keep 0.5 m clear above probe surfaces.

Require exit zero and inspect signed surface errors in metres. Seven rays check both floors, threshold, lintel, jambs and furniture top within 0.075 m. The open path must reach the other side through the aperture and avoid the radius-expanded furniture box. Closing inserts a box and rebuilds. Only a partial path on the starting side with both anchors valid passes that control. Never follow partial paths. For multiple exits use the exported `readProxy`, `bake` and `route` functions with a scene-specific bypass check.

The solo bake limits each span to 64 m and XZ area to 1,600 m². It uses 0.05 × 0.025 m horizontal/vertical cells, 0.15 m climb, 38° slope and 1.70 m height. Radius 0.25 m plus two cells of bake margin can reject tight passages. Recheck actual actor size, floor contacts, closed-state physics and [camera clearance](spatial-quality.md) in the receiving scene. A nav path may sit above the floor. Verify turns and moving doors separately.

## Optional automatic candidate

In a fresh private directory use the installed [SplatTransform collision CLI](https://developer.playcanvas.com/user-manual/splat-transform/collision/) (tested with `@playcanvas/splat-transform` 3.13.1). Check adapter numbering first. Monitor total VRAM throughout and stop with headroom. Start with a bounded crop.

```sh
splat-transform --list-gpus
splat-transform -g 0 --collision-mesh faces room.ply room.voxel.json
node scripts/scan-collision.mjs room.collision.glb registered.json
```

Keep the fresh voxel JSON, binary and collision GLB together. The tested raw +Y PLY needed `[-1,0,0,0, 0,-1,0,0, 0,0,1,0, 0,0,0,1]` in the trial to undo the converter’s 180° Z rotation. Confirm the viewer’s actual transform before applying this. At default 0.05 m resolution the synthetic floor rose 0.05 m and the doorway narrowed 0.10 m. Inspect thin walls, gaps and floaters against independent measurements. Fall back to measured triangles on mismatch, missing GPU support or excessive memory use.

## Put an actor behind the measured furniture

Copy `scripts/render-scan-layer.mjs` into the authorized local project.
Use one Three.js instance and WebGL2. Tested with Spark 2.4.0, Three.js
0.187.0 and a resident PLY. Keep three distinct scenes in one frame
of reference. Add only the initialized splat and its SparkRenderer
(`autoUpdate: false`, `sortRadial: false`) to environment. Add opaque
static proxy meshes to occluders. Use ordinary overridable materials.
Keep both overlay backgrounds null and use a full canvas without XR,
scissor or postprocessing. Keep the actor, lights and shadow receiver
in foreground. For a flat floor use an upward plane a small measured
offset above it with `ShadowMaterial` and `receiveShadow = true`. Enable
the renderer shadow map and shadow casting on the actor and key light.

```js
const pass = scanPass({renderer, spark, environment, occluders, foreground})
try {
  await pass.render(camera)
  // Read the canvas here before the next browser paint.
} finally {
  pass.dispose()
}
```

Import `scanPass` from the copied module. Reuse one pass across frames,
serialize calls and stop input before disposal. The caller owns the
renderer, geometry, materials, Spark assets and workers. The helper
waits for sorting, renders the capture, clears depth, writes proxy
depth only and draws the foreground. This approximates opaque occlusion.
It cannot relight the scan or resolve glass, foliage or missing surfaces.
Check registration from both sides with depth on and off. Compare
shadow-on and shadow-off frames and repeat the same camera pose.
On timeout or context loss discard the frame. For interaction, check the
real controls, door state, swept clearance, return and reset. Hand linear
shots to video-production with units, anchors, camera and actor clock.
