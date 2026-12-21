# Calibrated two-view timing proxy

For three or more cameras use [multi-camera calibration](multicamera-calibration.md). Reserve an independent view when checking a two-view track. Check the [marker report](motion-quality.md) before contact fitting.

For a new rig or clock drift, [prepare the pair](stereo-prep.md) first. Use cam_0 and cam_1 in capture order. The Caliscope example exports metres, so use --scale 1 for that file.

For a short weight shift, step or turn where both views see the whole performer.
Use the pinned [pose models and isolated Python environment](motion-capture.md)
plus [multiview-capture.py](../scripts/multiview-capture.py). No additional
weights. Keep cleared footage local. Do not mix recordings from unrelated takes.

Use two synchronized, fixed MP4s of equal integer fps with zero-based timestamps.
Check the same clap or flash at both ends. Matching file timestamps alone cannot
establish synchronization. Supply calibrated camera entries in a TOML file.
Each table (e.g. cam_0) contains name (MP4 stem), size [width,height], matrix
(3x3 intrinsics), distortions (OpenCV coefficients), rotation (Rodrigues vector)
and translation (same world units), world to camera. Check a calibration target
at the capture resolution. No resizing, mirrors, rotated metadata or fisheye.
Set $video to the skill, $models to the verified pose files, $blender to Blender.
Choose a clean interval by frame and keep the original start for editing.
The example uses the rig and take folders from stereo preparation. Replace
the start and count with a verified interval inside the synchronized take.

~~~powershell
$tool = "$video/scripts/multiview-capture.py"
$models = "$HOME/AppData/Local/AgentHub/design-tools/director/body"
& "$models/env/Scripts/python.exe" -IB $tool rig/calibration.toml motion.json --videos take --models $models --cameras cam_0 cam_1 --start 0 --count 12
if ($LASTEXITCODE) { throw 'Inspect visibility, calibration and timing' }
& $blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P $tool -- motion.json motion.blend --scale 1
if ($LASTEXITCODE) { throw 'Inspect proxy' }
~~~

Use .001 only for millimetres. Output is an editable marker study, with
OpenCV axes (x,y,z) mapped to Blender (x,z,-y). Place a camera and review at
native fps before [retargeting](animation-retargeting.md). Check heel slip,
pelvis motion, joint lengths and side identity against **both** sources.
Stop on missing observations, mismatched timing, low parallax, limb instability
or large reprojection error. Never fill gaps silently.

Windows test with [Jonathan Matthis, Figshare, CC BY 4.0](https://doi.org/10.6084/m9.figshare.24188454.v1):
The original study used cam_0 and cam_2, start 128, count 13 and millimetre
translations with scale .001. It had 13 frames at 6 fps, 15 points per frame. Median worst-view error was 7.5 px
on 720x1280 input. A third, unused view differed by about 52 px median.
Treat this as a timing study only. No metric accuracy or reliable occluded
turns inferred. For contact-critical work correct the rig and check against
an independent view. Render approved motion via [the film route](renderer-selection.md).

After independent camera checks, use [contact refinement](contact-refinement.md) only for visible markers with reviewed world-space goals. Keep the independent view out of the fit.
