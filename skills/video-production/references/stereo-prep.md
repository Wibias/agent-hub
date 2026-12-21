# Prepare a fixed camera pair

For a synchronized board session with three or more cameras, use [multi-camera calibration](multicamera-calibration.md).

Before [two-view capture](multiview-capture.md), keep cleared recordings local.
Lock focus, zoom, resolution and camera order for the board and performance.
Use two unrotated pinhole views with equal integer fps, zero-based continuous
audio and CFR video, at most five minutes each. Record distinctive common
sound throughout, with a visible clap near each end. Allow at least 11 seconds
of overlap. Avoid repeated loops, edits, mirrors and stabilization.

Use an isolated Windows x64 CPython 3.12 with base
[Caliscope 0.13.0](https://pypi.org/project/caliscope/0.13.0/) (BSD-2-Clause),
SciPy 1.18.1 (BSD-3-Clause) and opencv-python 5.1.0.95. Keep these out of
the pose environment. Use FFmpeg with libx264 and ffprobe on PATH.
Extract the complete [Align 0.4.1 release](https://github.com/FedyaLight/align/releases/tag/v0.4.1)
com.align.app-0.4.1-full.nupkg as ZIP after verifying SHA-256
`d79e110d8e4c570d4d1c8fe760f4782c3e6b9593b753edd38344eeedd98d321f`.
The GPL-3.0-only CLI is unsigned. Keep the verified package together, skip Setup and point
$align at lib/app/align-cli.exe. Align may cache fingerprints locally.
Skip the launcher and updater. Network isolation was not audited.
Set $py to the isolated Python and $video to the skill.

~~~powershell
$tool = "$video/scripts/stereo-prep.py"
& $py -IB $tool sync board-left.mp4 board-right.mp4 board --align $align
if ($LASTEXITCODE) { throw 'Check board sync' }
& $py -IB $tool calibrate board rig --square-cm 5 --step 10
if ($LASTEXITCODE) { throw 'Check target and calibration' }
& $py -IB $tool sync left.mp4 right.mp4 take --align $align
if ($LASTEXITCODE) { throw 'Check performance sync' }
~~~

Use fresh folders. For calibration use an 8 × 6 square ChArUco board,
DICT_4X4_50, marker side 75% of square, standard modern pattern. Replace 5
with the measured square edge in centimetres. Tilt across the image at
different depths. Hold each pose steady. Choose the frame stride to sample
20–150 views. Already synchronized board clips can enter calibration directly
as cam_0.mp4 and cam_1.mp4. Check rig/report.json for baseline in metres
and held-out second-view error (95th percentile below 3 px). Verify the
baseline physically. The exporter's metadata.error placeholder is unused.

Sync fits camera 1 seconds = offset + camera 0 seconds × (1 + ppm / 1e6).
SciPy checks unique waveform matches across the take and agrees with Align
at both ends before FFmpeg trims and retimes. Inspect report.json for source
starts and decoded residuals. Review both claps and fast motion in the output.
Frame selection may repeat or skip frames. Audio agreement cannot prove
shutter sync. Stop on disagreement, missing observations or unstable geometry.

Use rig/calibration.toml, --videos take and --cameras cam_0 cam_1 with
[multiview-capture.py](../scripts/multiview-capture.py) in its pose environment.
Use --scale 1 in Blender. Check real lenses and microphone delays separately.
Run tests/test_stereo_calibration.py and tests/test_stereo_sync.py with $py -IB.

The [Matthis study](https://doi.org/10.6084/m9.figshare.24188454.v1) (CC BY 4.0)
has silent synchronized views. A Windows test added a one-second offset
to the third view and synthetic common audio. After correction the first
and third views yielded 12 consecutive frames starting at 128. The unused
second view differed by 51 px median across 180 predicted points, seven
below 0.5 confidence. Frame 140 failed the capture gate. Use this take for
timing only. The study used its own millimetre calibration. It cannot
validate live microphone sync or the synthetic board fit.

For a local end-to-end clock test, run
`& $py -IB "$video/tests/verify-stereo-timing.py" $align $newFolder`.
This generates synthetic audio and visible binary clocks. It checks every
decoded pair in both directions against a half-frame limit and also tests
a fixed delay. Preserve the reports and check the first and last cues on
real footage separately.

On a provisioned Windows host look under
$HOME/AppData/Local/AgentHub/design-tools/performance for stereo/Scripts/python.exe
and align/align-cli.exe. Check the CLI digest before use.
