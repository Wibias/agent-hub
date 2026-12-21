# Local facial performance

Use [face-capture.py](../scripts/face-capture.py) on one cleared face with
visible expression change. Use a short local upright WebM or MP4 with known
decoded frame count (5–3600), stable lighting, no cuts or missing frames.
Set $video to the skill root. See [upstream](../UPSTREAM.md) for the isolated
environment, model and terms. Treat tracks and video as private performance
data. MediaPipe documents usage metrics. The helper blocks Python socket
events. For zero egress also isolate the process at OS level. Never infer
native network silence from the Python guard.

~~~powershell
$face = "$HOME/AppData/Local/AgentHub/design-tools/director/face"
& "$face/env/Scripts/python.exe" -IB "$video/scripts/face-capture.py" performance.webm take.json --model "$face/face_landmarker.task" --frames 175
if ($LASTEXITCODE) { throw 'Check timing, model, input count and face visibility' }
~~~

Use the actual count. Check per-frame scores, neutral bias and eyelid peaks
against the source. Times are presentation seconds from the first decoded
frame. The 4x4 head matrices are row-major raw model outputs for review.
Calibrate rest pose, axes and scale before any head retargeting. The shape
importer deliberately leaves bones alone.

In a fresh Blender 5.3 copy with neutral, unmuted, relative keys and single-user
mesh, set script to the absolute helper path and track to the reviewed local
JSON path. Supply the actual target object and rig-specific mapping.

~~~python
import runpy
capture = runpy.run_path(str(script))["apply_capture"]
capture(obj, track, scene.render.fps / scene.render.fps_base,
        {"eyeBlinkLeft": "Lid.L", "eyeBlinkRight": "Lid.R"}, first=1)
~~~

Map distinct non-basis targets. When combining with [lip sync](facial-animation.md),
apply the mouth track first. Only append unused eye or brow targets on its
private simple action. Reject existing drivers, layered animation, duplicate
targets and overlaps. Discard the working copy after failure. Save, reopen
and compare deformed vertices and mouth curves at source timestamps including
peak blink and closures. Check the final render with its synchronized sound.
