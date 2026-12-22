# Compare visible props, shadows and mouth timing

Use this after [editing](shot-management.md) on two authorized local SDR
movies. Compare an approved master to a candidate at the same aligned
presentation times. Verify both with ffprobe, including monotone constant
frame intervals, identical dimensions, color conversion, audio start, frame
count and no rotation. Keep ffprobe on PATH. The checker requires a single
video stream, timestamps within 1 ms of the zero-based frame grid and a
probe run under 180 seconds per file. Use short takes. Reject VFR, changed
framing and retimed shots. Check
the actual candidate audio against the alignment source. Re-align if changed.

Use an isolated Windows CPython 3.11 x64 environment. Install
`pip install flip-evaluator` ([BSD-3-Clause](https://github.com/NVlabs/flip),
tested 1.7), NumPy and `pip install opencv-python-headless`. Native decoders
run with caller permissions. No model or upload required. For speech retain
the [German alignment](forced-alignment.md) model and recording credits.

Run `python scripts/rendered-review.py master.mp4 candidate.mp4 review.json`
from the skill folder. Capture stdout separately. Example for a short clip:

~~~json
{"fps":25,"frames":50,"checks":[
  {"id":"cup-A","start":0,"stop":25,"box":[287,158,60,54],"follow":true,"maxMean":0.1},
  {"id":"lips","start":0,"stop":25,"box":[119,125,52,36],"maxMean":0.12,
   "mouth":{"dark":80,"fraction":0.15,"tolerance":0.05,
            "cues":[{"time":0.41,"open":true},{"time":0.55,"open":false}]}}
]}
~~~

Use unique IDs, zero-based half-open frame ranges and pixel x,y,width,height
at least 16 per side. Define a new box after every cut, occlusion or change
in scale. Annotate excluded ranges and check them visually. For a prop use
[object masks](composite-passes.md) to establish visibility where available.
The [checker](../scripts/rendered-review.py) follows textured corners in
the reference only, forward and back, under approximate translation.
It compares the same location in the candidate even when the object disappears.
Check tracked boxes for background drift. A lost track invalidates that run.

Calibrate mean LDR FLIP on an independently re-encoded approved take and
intentional defects. Inspect peakXY and adjacent frames for every flagged
interval. A difference does not identify a cause. For flicker compare a
stable shadow crop across frames against its approved sequence. Inspect
uncovered areas and moving light separately. Never silently replace frames.

For a stylized mouth with a dark opening, calibrate dark on 8-bit grayscale
and fraction on the open area. Enter expected visible transitions in absolute
film seconds using the actual aligned phone intervals plus edit offset and
approved articulation lead. Check closures around M, B and P, with lead-in and
tail. The first state precedes the first cue. Extra or missing transitions
require review. Positive offsets mean late. Allow frame quantization.
Teeth, facial hair, lighting and occlusion can invalidate segmentation.
Use [face capture](face-capture.md) on suitable human shots and verify
landmarks before judging. This is not general speech recognition.

Exit 0 covers supplied checks only, 2 requests review, other failures leave
evidence incomplete. Save the two hashes, plan, stable shot IDs and findings.
Check actual sound and cuts in the final player after any local rerender.
