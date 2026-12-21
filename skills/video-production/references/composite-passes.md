# Regrade a cached Blender shot

Use this for a local costume change or light balance study on a fixed camera
take. Keep the receiving edit and its clock. A new camera move, pose, shadow
direction or occlusion needs a new 3D take.

## Prepare one trusted scene

For device selection or a paused sequence use the [verified pass cache](gpu-rendering.md). For an isolated Windows CPU queue rehearsal use [BlendQueue](blendqueue.md).

Use a reviewed local Cycles file with a camera, one enabled view layer, an
opaque background, scene-linear Rec.709 and two assigned, contributing
[light groups](https://docs.blender.org/manual/en/latest/render/layers/passes.html).
Pick one visible named object with a red region and no comma in its name.
Keep it and some background visible on every frame. Use full frames, square
pixels, stable names and a fixed resolution. Check linked files and disk
space first. Offline mode and disabled auto-execution are not a sandbox.

The render helper selects CPU Cycles. This is the default when no device is specified. The Windows x64 check used signed Blender 5.3.1, CPython 3.13 with
[OpenEXR](https://pypi.org/project/OpenEXR/3.5.5/) 3.5.5,
[OpenImageIO](https://pypi.org/project/OpenImageIO/3.2.3.0/) 3.2.3.0 and
NumPy 2.5.5 in an isolated environment, plus local FFmpeg with libx264.
Blender is GPL, OpenEXR is BSD-3-Clause and OpenImageIO is Apache-2.0.
Check bundled notices and scene asset rights separately. Use the reviewed executable paths in `$blender` and `$python`, and the resolved
video-production directory in `$skill`. Replace the study names, frame range,
sample count, dimensions and depth interval with the shot values.

~~~powershell
$bg = '-b','-t','10','--factory-startup','--disable-autoexec','--offline-mode','--python-exit-code','1'
& $blender @bg street.blend -P "$skill/scripts/render-passes.py" -- take 1 120 --samples 3
if ($LASTEXITCODE) { throw "Pass render exited $LASTEXITCODE" }
& $blender @bg -P "$skill/scripts/compose-matte.py" -- take masks Courier 1 120 --size 1920 1080
if ($LASTEXITCODE) { throw "Matte exited $LASTEXITCODE" }
& $python -IB "$skill/scripts/recompose-passes.py" take masks frames 1 120 --layer Street --object Courier --groups Sun Neon --depth 8 13
if ($LASTEXITCODE) { throw "Recomposition exited $LASTEXITCODE" }
~~~

Use fresh output directories. The Python step publishes the folder after
every frame and audit row succeeds. On failure correct the input and rerun
that step with the same unused destination. Keep the cached EXRs and masks.
Only the first command renders geometry. It
bypasses the sequencer and scene compositor in memory and writes float32
multilayer EXRs. The second runs a Cryptomatte node with an image input in an
empty scene. Match its canvas to the EXRs. Blender 5.3.1 warns that the
compositor node group API is deprecated. Recheck before upgrading.

## Check the variants

The Python step reads the embedded manifest, compares all six object ranks
against the 16-bit matte and rejects missing channels or a selective change
outside coverage. Inspect `frames/audit.jsonl` for one row per expected frame.
The base is Combined. The actor study swaps red and blue through a soft red
key inside the matte. Dusk adjusts the first group as key and the second as
practicals, preserves the ungrouped residual and adds haze across the supplied
Z interval in scene units. Background sentinel depths saturate at the far end.
Check fractional edges, shadows and temporal noise. Low samples suit a test.

These RGB PNGs contain a clipped SDR BT.709 preview transfer. Keep the EXRs
for grading. For a silent 24 fps study encode each sequence into a fresh file.

~~~powershell
foreach ($label in 'base','actor','dusk') {
    ffmpeg -nostdin -loglevel error -n -framerate 24 -start_number 1 -i "frames/$label-%06d.png" -frames:v 120 -an -vf 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p' -c:v libx264 -threads 6 -preset veryfast -crf 16 -colorspace bt709 -color_trc bt709 -color_primaries bt709 -color_range tv -movflags +faststart "$label.mp4"
    if ($LASTEXITCODE) { throw "Encode exited $LASTEXITCODE" }
    ffprobe -v error -count_frames -show_streams -of json "$label.mp4"
    if ($LASTEXITCODE) { throw "Probe exited $LASTEXITCODE" }
}
~~~

Confirm decoded count, duration, dimensions and color tags. Review the
opening, midpoint, closing and risky overlaps in each encoded take. Exact
pixel isolation applies before lossy encoding. Check cuts and sound again
in the receiving edit. Run the independent fixtures with
`& $python -IB "$skill/tests/test_recompose_passes.py"`.

On a provisioned Windows host the isolated interpreter is under
$HOME/AppData/Local/AgentHub/design-tools/performance/composite/Scripts/python.exe.
