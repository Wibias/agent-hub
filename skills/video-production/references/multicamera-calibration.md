# Calibrate fixed cameras and check an unused view

Use [camera-validation.py](../scripts/camera-validation.py) with 3–8 pinhole
views. Keep cleared footage and derived landmarks private and local. Use
trusted MP4s, TOML, JSON and numeric NPY only, on a local disk without
mapped drives or links. Verify provenance and permission for pose analysis.
Only the optional `observe` step runs local person and pose inference.
`calibrate` uses board corners and `audit` reads existing observations.
No uploads, downloads, clock correction or automatic repair.

## Windows x64 setup

Reuse the isolated [stereo environment](stereo-prep.md) without Align.
Set $video to the skill root. The trial used CPython 3.12.14, base
[Caliscope 0.13.0](https://pypi.org/project/caliscope/0.13.0/) (BSD-2-Clause),
NumPy 2.5.5 and SciPy 1.18.1 (BSD-3-Clause core), opencv-python 5.1.0.95
(MIT wrapper, Apache-2.0 OpenCV), pandas 3.1.2 and av 19.1.0
(BSD-3-Clause, bundled libavcodec LGPL-3.0-or-later). Use verified local
wheels and their reviewed dependencies in a dedicated venv if missing.
Keep notices and review bundled codecs separately before redistribution.
Use a trusted working directory with verified ffprobe on PATH. Trial build
N-129398-gbfce5ca571-20261129 (GPL-3.0-or-later), SHA-256
`f646e957338a8e6c32199160ed7f478a747b72d6269f974c11cbadfb93ee8cf8`.

## Board pass

Use the [stereo board](stereo-prep.md) and measured square edge. Lock lenses
and capture geometry through the performance. Put only cam_0.mp4, cam_1.mp4,
cam_2.mp4 and any further consecutive cameras in board. Match integer frame
rate, count and zero-based CFR timestamps. Check common flashes at both ends
and fast movement. Stop on uncertain sync, edits, stabilization or rotation.

Preselect the first reserved **raw** frame (zero based). Sample 20–150
frames total. Cover the image with varied depths and tilts, then record at
least three new, distinct steady poses in the reserved tail. Never split one
pose across the boundary. Example for 102 frames at stride two with 5 cm squares
and six reserved poses. Use fresh output folders.

~~~powershell
$py = "$HOME/AppData/Local/AgentHub/design-tools/performance/stereo/Scripts/python.exe"
$tool = "$video/scripts/camera-validation.py"
& $py -IB $tool calibrate board rig --square-cm 5 --step 2 --holdout-start 90
if ($LASTEXITCODE) { throw 'Check board, lenses and sync' }
~~~

Only shared corners before the split enter intrinsics and joint optimization.
Each camera needs 12 usable training frames, sufficient orientation, at least
50% coverage and RMSE below 1 px. Each reserved sample needs ten shared
corners. Only cam_0 estimates the reserved board pose. Every other camera
must predict it with pooled p95 below 3 px. Check report.json for the split,
per-view errors and all baselines against physical measurements. Stop on
mismatch. Use calibration.toml in metres with [two-view capture](multiview-capture.md).
The validation anchor need not be the world origin. Pixel errors cannot prove
scale or shutter sync. Refit only on training data and collect fresh holdouts
after tuning.

## Independent track check

Freeze the stereo-15-v1 JSON and rig. Reserve an unused camera before tracking.
Supply a float NPY grid [camera, frame, 33, 5] in sorted MP4 stem order matching
the TOML tables cam_0 onward. Columns are pixel x, pixel y, detector z, visibility
and presence. Keep every frame from zero. Confirm the array order, provenance,
common time origin and world units yourself. An unlabeled grid cannot prove them.
Choose a p95 limit before looking at errors. The example uses 25 px for screening.

To generate this grid use the existing [pose environment](motion-capture.md)
with OpenCV 4.x and the pinned Zoo files. Set $models to the verified model
directory and $posePython to its isolated Python executable. On the provisioned
Windows host use the paths in [two-view capture](multiview-capture.md).
Keep this separate from the calibration environment. Match --start and
--count to the frozen interval. Other rows remain NaN. Compare the order in
observations/report.json with the rig. The cameras must record one person.

~~~powershell
& $posePython -IB $tool observe take $models observations --start 128 --count 12
if ($LASTEXITCODE) { throw 'Check the observations' }
& $py -IB $tool audit rig/calibration.toml motion.json observations/probe.npy take audit --holdout cam_1 --p95-limit-px 25
if ($LASTEXITCODE) { throw 'Stop and inspect the audit or input error' }
~~~

Use cam_0 and cam_2 as sources in this example. The audit projects saved
coordinates unchanged. Residuals are prediction minus observation, right and
down positive. Missing or invalid input aborts. Any confidence below 0.5,
projection outside the image or p95 at or above the limit in any checked view
writes report.json and exits 3. Low-confidence observations stay in the totals.
Exit 0 still requires manual review for systematic drift and identity errors.
Never use the independent view to optimize the evaluated track.

## Reproduce

Run `& $py -IB "$video/tests/test_camera_validation.py" -v` for three synthetic
videos, 80 independent 3D controls, a 25 px reserved-view shift and a frozen
track audit. For the archived [Jonathan Matthis study](https://doi.org/10.6084/m9.figshare.24188454.v1)
([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), substitute the
study TOML, confirmed.json, the probe.npy generated by `observe` on the
three original synchronized videos, and that same video directory in
the audit command. The source pair was retimed and re-encoded with synthetic
audio. The original study rig uses millimetres. Frames 128–139 at 6 fps
gave 51.09 px median, 81.00 px p95 and 176 of 180 predictions rightward on
cam_1, seven low-confidence points. Expected exit 3. Keep this as timing
evidence only. The discrepancy alone cannot identify a faulty lens.

For a stopped audit, [separate timing, projection bias and low confidence](camera-diagnosis.md) before considering a new capture.
