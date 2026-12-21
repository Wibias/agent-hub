# Local single-camera pose capture

For two fixed views start with [stereo preparation](stereo-prep.md) in a separate environment. Return to this pose environment for inference.

Use this for a short frontal performance with both feet planted, such as a
presenter shifting weight and raising an arm. The output is an editable
Blender proxy for reviewing timing. A walking take, turns, depth, camera
motion, occlusions, finger acting and transfer to an existing skinned rig
need separate work. See [Blender movement and contact](blender-character-motion.md)
for character qualification and contact checks.

For a synchronized camera pair use [stereo timing](multiview-capture.md).
For visible fingers use [one-hand capture](hand-capture.md). Neither relaxes
the single-view restrictions below.

## Prepare a local take

Use original clothed synthetic motion or cleared footage with permission
for commercial use and performance capture. Keep video, tracks and renders
local. Choose one upright performer facing the locked camera, with hands
and shoes visible throughout. Prepare a constant-rate MP4 at integer fps,
at least five frames, even square dimensions, with the body filling most
of the height and margin for the gesture. Check orientation and framing
on decoded frames. Never stretch a rectangular image into a square.

Use a trusted isolated Python environment. Tested on Windows x64 with
Python 3.14, NumPy 2.5.3, opencv-python-headless 4.13.0.92, Blender 5.3.1
and FFmpeg with libx264. OpenCV 5 returned incompatible detector output
ordering in this test. No MediaPipe package or hosted inference is needed.

Provision these unmodified files in one local model directory, retaining
each upstream LICENSE and notices. Both OpenCV Zoo directories declare
Apache-2.0. Check the applicable terms for the selected versions and
any redistribution, including separate encoder and footage rights.

- [Person detection](https://github.com/opencv/opencv_zoo/tree/main/models/person_detection_mediapipe)
  supplies `mp_persondet.py` and `person_detection_mediapipe_2023mar.onnx`.
- [Pose estimation](https://github.com/opencv/opencv_zoo/tree/main/models/pose_estimation_mediapipe)
  supplies `mp_pose.py` and `pose_estimation_mediapipe_2023mar.onnx`.

Download the actual binary weights via Git LFS or Download raw file.
Keep Python source bytes unchanged, including line endings. The
[adapter](../scripts/pose-capture.py) checks all four SHA-256 pins before
executing either wrapper. Stop on mismatch and review upstream changes.

## Capture and render

Set `$skill`, `$models` and `$blender` to trusted absolute paths. Work in a
fresh directory containing input.mp4. Only load a track generated locally.
Each Blender command starts a separate background process.

```powershell
$adapter = Join-Path $skill 'scripts/pose-capture.py'
python -B $adapter input.mp4 final.json --models $models
if ($LASTEXITCODE) { throw "Capture failed $LASTEXITCODE" }
& $blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P $adapter -- final.json final
if ($LASTEXITCODE) { throw "Proxy failed $LASTEXITCODE" }
& $blender -b --factory-startup --disable-autoexec final/proxy.blend -a
if ($LASTEXITCODE) { throw "Render failed $LASTEXITCODE" }
$track = Get-Content final.json -Raw | ConvertFrom-Json
ffmpeg -v error -xerror -n -framerate $track.fps -start_number 1 -i final/frame-%04d.png -c:v libx264 -pix_fmt yuv420p final.mp4
if ($LASTEXITCODE) { throw "Encode failed $LASTEXITCODE" }
ffmpeg -v error -xerror -i final.mp4 -f null -
if ($LASTEXITCODE) { throw "Decode failed $LASTEXITCODE" }
ffprobe -v error -show_entries stream=codec_name,width,height,r_frame_rate,nb_frames,duration final.mp4
if ($LASTEXITCODE) { throw "Probe failed $LASTEXITCODE" }
```

The CPU detector gates each frame. A fixed full-frame pose crop avoids
unstable ankle crops. The JSON stores raw and filtered 33-point image
coordinates in pixels, plus detector, pose and minimum used-joint scores
per frame. Inspect weak frames. A missed detection, low confidence,
flipped hips or excessive ankle travel blocks the take. Reframe or
recapture before retrying. The checks cannot establish performer identity.

The centered five-frame filter smooths image motion. Hip midpoint drives
the armature in X and Z using an assumed 0.87 m vertical hip-to-ankle
distance. Shoulder-to-elbow and elbow-to-wrist vectors set planar arm
angles. Two-link leg IK targets the median ankle X on a common level
floor. Knees follow the solver. Shoes follow the targets directly.

Check two evaluated ankle errors in metres per frame (L then R) in
`final/ankle-errors.json`. Errors above 3 mm block saving. This measures
solver reach only. Compare the decoded silent MP4 with source frames at
onset, extremes, transitions and return. Check side, timing, crop, root
drift, knee bends and both soles. Verify the count matches the input and
track. Follow [video verification](verification.md) before delivery.
