# Recover camera poses for a static scene

Use only with permission to process and retain the images and resulting geometry.
Keep captures, EXIF, feature databases and derived views local. For already posed
datasets go directly to [Gaussian splats](gaussian-splats.md).

Use a single unchanged lens, focus, resolution, crop and orientation. Walk a
short arc with parallax and textured overlap. Avoid moving subjects, pure
rotation, reflections and repeated patterns. Stage 6–100 JPG or PNG files in
one directory for this exhaustive matcher. Do not mix capture sessions.

Use an isolated environment with the Windows x64 CPU wheel of
[PyCOLMAP](https://github.com/colmap/colmap/tree/4.2.1/python), tested on
Python 3.13. Check the [distribution and third-party licenses](https://github.com/colmap/colmap/blob/4.2.1/doc/license.rst)
for the selected build. Keep the BSD core and CPU SIFT route. Exclude builds
bundling noncommercial SiftGPU. No learned weights are needed.

```powershell
uv pip install --python $python pycolmap==4.2.1
& $python "$skill/scripts/camera-reconstruction.py" $images $freshOutput
```

For calibrated, already rectified images add `--pinhole FX FY CX CY` with
actual intrinsics in pixels at the input resolution. Otherwise start with
the single radial model. Never reuse the output directory after a failure.
Read poses.json and inspect missing frames, camera ordering, reprojection
error and sparse geometry against the images. Reject folded paths, invalid
calibration, disjoint components or weak depth even if registration is complete.
Coordinates are known only up to a similarity. For a synthetic check keep
truth out of estimation and align recovered camera centers by rotation,
translation and uniform scale before reporting residuals.

Use the resulting brush directory with paired undistorted images and sparse
PINHOLE model. Confirm that Brush reads the image names and intrinsics.
Hold out views from training and inspect them in the consuming viewer.
Use [spatial checks](spatial-quality.md) for a measured path.
