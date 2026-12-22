# Check continuity on a finished local edit

For moving props and visible lip transitions see [rendered review](rendered-review.md).

Use trusted local SDR footage with constant frame rate and matching zero-based
audio and video origins. Keep FFmpeg on PATH. Use a separate Windows CPython
3.11 environment with `python -m pip install --only-binary=:all: scikit-image==0.26.0 opencv-python-headless`.
[scikit-image](https://github.com/scikit-image/scikit-image/blob/main/LICENSE.txt)
runs on CPU here. No model or upload required.

Run `python scripts/continuity-audit.py movie.mp4 plan.json` from the skill folder.
The [audit](../scripts/continuity-audit.py) needs at least one matched region.
Example with optional audio check:

~~~json
{"regions":[{"id":"coat","reference":12,"frame":144,"box":[100,100,200,300],"minSSIM":0.9,"maxDeltaE":6}],"events":[{"id":"step","start":9.6,"stop":10.4,"expected":10,"threshold":0.2,"tolerance":0.05}]}
~~~

Use zero-based frame numbers and identical registered pixel crops [left,top,right,bottom)
at least 7 pixels per side. Compare RGB SSIM and mean CIEDE2000 under identical lighting.
Calibrate these example limits on an approved take. Camera motion, changing light and
intentional grading can invalidate the comparison.

For an isolated cue use seconds and the first absolute amplitude crossing on
stream 0:a:0 downmixed to mono at 16 kHz. Keep each window within ten seconds
and start in silence. Positive offsets mean late. Music and overlapping sounds
require listening and a separate stem check.

For jaw timing add a mouth array using the same cue fields and a track object
with channels containing jawOpen, strictly increasing seconds and scores rows
in channel order from [face capture](../scripts/face-capture.py). Align to the
edit timeline first. Use a closed-mouth lead-in, an opening threshold in (0,1]
and an expected opening time adjusted for performance lead. Inspect sample gaps.
A curve crossing cannot establish phoneme accuracy or prove the rendered lips moved.

For [rendered captions](../scripts/rendered-text-qc.py), repeat a frame in the
[caption plan](captions.md) with one band and expected string per line. Supply
optional faces per sample as a list of normalized full-frame [left,top,right,bottom]
boxes. Any recognized text intersecting a supplied box flags face-overlap.
Inspect both lines and the actual face in the saved film. Boxes require independent
annotation or tracking.

Audit exit 0 means the supplied checks passed, 2 requires review. Treat other
errors as incomplete. Record the plan, source hash, offsets and decoded evidence.
The Windows control used synthetic cuts, isolated tones, supplied face boxes and
a controlled jaw curve. Always watch the final cut with sound before sign-off.
