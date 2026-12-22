# Diagnose a frozen camera discrepancy

Use [camera-diagnosis.py](../scripts/camera-diagnosis.py) after the
[independent camera audit](multicamera-calibration.md). Reuse its isolated
Windows x64 stereo Python, trusted ffprobe, local inputs, sorted camera order
and preselected pixel limit. Keep the rig, source pair, stereo-15-v1 take,
observation grid and unused camera fixed. Check identity, world units, common
origin, video provenance and permission yourself. Keep everything private.

~~~powershell
$tool = "$video/scripts/camera-diagnosis.py"
& $py -IB $tool rig/calibration.toml motion.json observations/probe.npy take diagnosis --holdout cam_1 --p95-limit-px 25
~~~

Use a fresh destination. Exit 0 means review. Exit 3 means stop and inspect
`report.json`. Invalid inputs abort without publishing a report. The nested
`audit` is the unchanged camera-validation result, including low-confidence
points and source errors. Extra checks can only add stop reasons. No retiming,
camera solve, fitted crop, optimized track or corrected output. Never tune on
the held-out observations. After any change collect fresh validation data.

## Read the evidence

- `frames` and `markers` give prediction minus observation in pixels, positive
  right and down. Spread is p95 distance from the componentwise median vector.
  Check low IDs against the images for occlusion or identity errors. The
  `confident` subset requires visibility and presence at least 0.5.
- `lags` compares OpenCV predictions at frame t with observations at t−1, t
  and t+1. All three use identical interior points confident at all three times.
  No wrap or extrapolation. Positive lag means looking later in the probe.
  A candidate needs zero-lag median and overall spread at least the limit,
  exactly one p95 below the limit and that p95 below half the limit.
- `uniform_bias` means median error at least the limit and spread at most
  half the limit. Check crop, resize, principal point and view mapping.
  Constant-speed motion can mimic a crop. Conflicting evidence stays
  `ambiguous`. Low confidence blocks a timing candidate. Neither a residual
  pattern nor a control failure proves a cause.

## Independent controls

Append `--controls controls.json` and choose a new destination. Include
`clock`, `geometry` or both. Missing checks are `unmeasured`. Replace the
placeholders with lowercase SHA-256 values from the frozen audit. This example
illustrates a 10 fps grid with frames 2–13 under review and a separate chart
at frame 0. Use actual measurements for the same recording and locked rig.

~~~json
{
  "camera": "cam_1", "fps": 10,
  "rig_sha256": "<rig>", "probe_sha256": "<probe>",
  "clock": [[0,0],[3,3],[6,6],[9,9],[13,13]],
  "geometry": {
    "frame": 0,
    "xyz_uv": [
      [-0.6,-0.45,2,160,150], [0,-0.45,2,280,150], [0.6,-0.45,2,400,150],
      [-0.6,0.45,2,160,330], [0,0.45,2,280,330], [0.6,0.45,2,400,330]
    ]
  }
}
~~~

- Pair 5–256 ordered external sync events in fractional zero-based frames
  [reference, unused camera]. Span the take on the reference clock. Use
  independently timed flashes or pulses with subframe precision. SciPy
  Theil–Sen estimates the trend of camera minus reference on these events
  only. Maximum deviation above 0.125 frame is ambiguous. Otherwise a trend
  of at least 0.5 frame across the events flags drift. Absolute offsets below
  0.25 frame throughout are within limit. A range below 0.25 with every
  absolute offset at least 0.25 flags a steady offset. Other cases stop
  as ambiguous. These are screening thresholds. Check the original timecodes.
- Supply 6–512 distinct surveyed world XYZ points with corresponding measured
  pixel u,v on a static chart outside the evaluated interval. Cover at least
  5% of the image by convex hull. Check the same units and camera settings.
  Projection outside the frame or p95 at or above the declared limit flags
  geometry mismatch. Inspect the chart, extrinsics and lens calibration
  independently. A single chart cannot isolate the faulty parameter.

## Optical clock from a moving chart

Instead of clock, supply flow with two camera keys, one source and the
unused view. Each list gives the same 5–256 independent crossing events in
order. Use trusted CFR clips and a high-contrast corner on a separate sync
marker passing a surveyed vertical line. For each crossing enter
[frame, corner_x, corner_y, line_x] in original pixels. The next frame
must show the same corner beyond the line. Leave at least two frames
between starting frames. Span the take and retain footage on both sides.

~~~json
{
  "cam_0": [[0,160,140,164],[3,160,140,164],[6,160,140,164],[9,160,140,164],[13,160,140,164]],
  "cam_1": [[1,160,140,164],[4,160,140,164],[7,160,140,164],[10,160,140,164],[14,160,140,164]]
}
~~~

This example needs at least 16 frames. Lucas–Kanade flow checks forward
and backward tracking then interpolates the crossing under local constant
speed. Inspect the paired events manually for mismatches, rolling shutter,
blur or a repeated texture. A failed track invalidates this control.

## Reproduce

Run `& $py -IB "$video/tests/test_camera_diagnosis.py" -v`. The tests use
blank CFR clips with analytical projections, simulated 40 px crop, one-frame
delay, occlusion, ambiguous pan and separate clock and chart perturbations.

For the [archived study](multicamera-calibration.md#reproduce) use the
original TOML, confirmed.json, probe.npy and synchronized videos. With
cam_1 and 25 px, frames 128–139 gave exit 3, median 51.09 px and p95
81.00 px. Seven observations had low confidence. On 140 common points
p95 was 88.26, 81.00 and 84.00 px at lags −1, 0 and +1. The discrepancy
remains ambiguous. No independent clock or chart was supplied.
