# Finish a straight cut in Blender

For timed text, prepare [reviewed captions](captions.md) against the locked soundtrack. Recheck the rendered film after any edit.

Use the successful [shot builder](shot-management.md) cache and reviewed local WAV stems.
Keep the original cache, digest files and media together. Only use trusted local
inputs and tools. Use a new output directory each time.

Windows x64 gate used Blender 5.3.1, FFmpeg and ffprobe build gbfce5ca571
with libx264 and AAC, and isolated CPython 3.13 with opentimelineio==0.18.1,
scenedetect==0.6.7.1, opencv-python-headless==5.1.0.95 and numpy==2.5.5.
From the skill root in PowerShell, with the environment active and tools on PATH, run

~~~powershell
python scripts/finish-cut.py cache/cut.otio post music.wav fx.wav
if ($LASTEXITCODE) { throw "Finish failed" }
python scripts/check-cuts.py cache/cut.otio post/final.mp4
if ($LASTEXITCODE) { throw "Inspect cut report" }
~~~

Use `--blender PATH` for an explicit executable. If staging outside the skill,
pass `--builder PATH` to finish-cut.py pointing at the trusted shot-timeline.py.
The helper runs as Python code. Keep vse-render.py next to finish-cut.py.

- Supply complete silent MP4 shots on one video track with matching even dimensions,
  zero-based integer CFR timing and hard cuts. Source start was baked into each take.
  No handles, dissolves, effects or retiming.
- Start every stem at time zero. Bake in cue delays and relative levels.
  FFmpeg sums, pads or trims to picture and applies two-pass loudnorm targeting
  −16 LUFS and −2 dBTP. Blender links one 48 kHz mix.wav and individual movie
  strips in edit.blend. Keep post and cache together on the same drive.
- Blender reopens the saved project, checks strip boundaries and renders PNGs.
  FFmpeg encodes H.264/AAC and measures the decoded audio. This preview gate requires
  −16 ±1 LUFS and peak ≤ −1 dBTP. Silence and very short edits can fail.
  Inspect candidate.json on loudness failure. Use final.mp4 after the applicable checks pass.
- PySceneDetect compares decoded frame count and exact zero-based cut positions.
  Exit 1 flags mismatch. Inspect stderr for execution errors. Fast movement may add
  detections and similar shots may hide cuts. Review both neighbours, cue timing
  and tail per [verification](verification.md) before adjusting `--threshold` (default 15).

Run `python tests/test-post.py fresh-folder` for the synthetic Windows gate.
Set BLENDER to the executable if needed. An optional second positional argument
selects the trusted shot-timeline.py. The test checks all 72 frames, two tones,
a delayed cue, a one-frame cut error and a rejected silent mix.

## Beat suggestions and mix options

For contiguous camera ranges, first verify all angles and the audio against one synchronized take. Check a common slate or timecode, the offset and a late sync point. Stop if provenance is missing. Run [local audio analysis](audio-analysis.md) on that approved audio and freeze the exact UTF-8 report. In a separate proposal plan, set a nonempty `take_id` at the top level and on every shot from the capture records. Set top-level `analysis_sha256` to the lowercase SHA-256 of that take's approved report bytes. On Windows use `(Get-FileHash audio.json -Algorithm SHA256).Hash.ToLowerInvariant()` at approval time. Do not refresh the pin to make a mismatch pass. The helper verifies identity against these trusted records. It cannot infer physical sync from filenames or beats.

Run `python scripts/suggest-cuts.py plan.json audio.json --window 3 --offset 0`. The window is in frames. Offset in seconds equals timeline placement minus source trim. Check the nearest proposed beats against action, speech and screen direction. Apply approved shot changes to a new plan beside the original inputs. Total span stays fixed. Reject unrelated shots or missing source coverage.

For ducking use `--duck` with exactly two stems, bed then voice. Pre-align both and balance their levels. The editable project links the rendered mix. Retain the source stems. For a dip to black on every shot edge add `--dip 6` for six frames per side. This changes opacity in Blender without shortening the takes. Verify the straight cut first. On the separate fade render, inspect decoded brightness through each transition and the tail instead of expecting hard-cut detections. Check the saved project again after any manual change.

Use trusted executables and private media. No model or account is required. Blender and Python hooks execute local code. The Windows FFmpeg build used GPL components. [PySceneDetect](https://github.com/Breakthrough/PySceneDetect) is BSD-3-Clause. Optional Kdenlive handoff uses the original OTIO. Verify media paths, track boundaries and sound in the receiving editor. Blender fades and the new mix are separate from that file.
