# Captured spaces in Three.js

Use a scan for a viewpoint-dependent surface. Keep editable meshes for moving
parts, relighting, hit tests and collision. Confirm commercial rights to the
capture, people, location and redistributable output. Tool licenses do not
license datasets, third-party weights or example assets. Prefer local assets.
Keep sensitive scans, poses and evaluation images out of public build folders.

## Choose the input

- Already have a splat? Skip training. Preserve the source and an approved
  reference view. Ordinary XYZ point clouds lack Gaussian scale, orientation
  and opacity. Check the actual attributes before selecting the loader.
- For local reconstruction, [Brush](https://github.com/ArthurBrussee/brush)
  (Apache-2.0) needs posed images. Verify COLMAP or Nerfstudio intrinsics,
  camera-to-world conventions, file paths and overlapping coverage. Raw photos
  alone still need [pose estimation](reality-capture.md). Use a reviewed native release in a fresh
  working directory with local paths. Never download weights or send photos
  to a service as a fallback.

For a small Windows pilot, use the staged executable in a fresh output folder.
Check its help first. Example for a 32-view dataset with known poses:

```powershell
& $brush --total-steps 6000 --max-splats 120000 --max-resolution 256 --eval-split-every 8 --eval-every 3000 --eval-save-to-disk --export-every 6000 $dataset
```

Record the active adapter, baseline and sampled total dedicated usage during
training (e.g. NVIDIA's nvidia-smi). Stop before the available budget is
exhausted. A splat cap does not bound image or optimizer memory. Report
sampling interval and gaps. On early EOF with tiny PNGs, check completeness
and try losslessly re-encoding copies without compression. Require exit zero,
a fresh, nonempty final Gaussian PLY, and evaluation views matching held-out
poses. Compare against source images and inspect holes and edge bleed. A
small successful run cannot certify a room-scale job.

## Convert and place

Check the consuming project's Node and Three.js versions against package
requirements. With install authority, add `@playcanvas/splat-transform` as a
local development dependency and `@sparkjsdev/spark` to the consuming app.
Both are MIT. Use the installed [CLI](https://developer.playcanvas.com/user-manual/splat-transform/cli-reference/)
on copies, e.g. `splat-transform -g cpu input.ply output.sog` for CPU compression.
If SOG v3 shows frayed edges in Spark, test a separate output with
`--sog-version 2` when supported. Compare opacity and detail before using it.
Record count, bounds, bytes and timings. Keep the PLY until the result passes.

Use [Spark](https://sparkjs.dev/docs/) with the existing WebGL2 renderer.
Create one SparkRenderer for the scene, add a SplatMesh with a local URL,
await its initialized promise and render from a known camera. In React, own
creation and cleanup in the scene lifecycle. Cancel stale loads, detach and
dispose owned meshes, workers and renderer resources on unmount. Avoid a
second copy of Three.js. Provide a usable still or mesh fallback if unavailable.

Compare source PLY, converted SOG and held-out views at matched intrinsics,
exposure and axes. Check up, handedness, scale, parallax, near occlusion,
a turn, the first interaction and a return visit. Reject lost detail or
stale sorting even when counts agree. Measure peak usage and work-view frame
time before increasing resolution or LOD. Respect reduced motion. For a
linear shot hand the asset and camera contract to video-production.

For fine detail lost in both PLY and SOG, compare the same poses in Spark 2.4 with `sortRadial: false`, `preBlurAmount: 0.3`, `blurAmount: 0`, `accumExtSplats: true` on SparkRenderer and `extSplats: true` on SplatMesh. Check held-out images, edge shimmer, memory and timing before keeping these scene-specific settings. For a moving camera check [proxy clearance](spatial-quality.md).
