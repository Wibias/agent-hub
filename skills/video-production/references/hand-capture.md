# Finger motion from one camera

Use [hand-capture.py](../scripts/hand-capture.py) to time a visible single
hand. Keep footage local and cleared. Use the same isolated OpenCV 4.13
Python as [pose capture](motion-capture.md) and the separate pinned hand files
in [upstream](../UPSTREAM.md). Input is a short upright MP4 with constant
integer rate (1–120 fps, 2–1800 frames). Keep wrist and fingertips inside
the picture. Set $video to the skill and $blender to Blender 5.3.

~~~powershell
$tool = "$video/scripts/hand-capture.py"
$models = "$HOME/AppData/Local/AgentHub/design-tools/director/hands"
& "$HOME/AppData/Local/AgentHub/design-tools/director/body/env/Scripts/python.exe" -IB $tool hand.mp4 hand.json --models $models
if ($LASTEXITCODE) { throw 'Inspect hand count, framing, confidence and timing' }
& $blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P $tool -- hand.json hand-study
if ($LASTEXITCODE) { throw 'Inspect hand track' }
~~~

Open hand-study/hand.blend and check wrist, fingertip trajectories and joint
order at native speed. The 21 screen landmarks include wrist-relative depth.
This is a timing proxy. Check handedness and rest axes before transferring
finger curl to a skinned hand. A successful track does not establish a grip.
For object contact review both hand and prop in the receiving camera, including
the release. Resolve occlusion by selecting a clear view or authoring missing
movement. Do not silently join different hands.
