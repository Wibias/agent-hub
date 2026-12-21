# Retarget short, visible finger movements

Use for a single cleared performer with both hands, chest and arms visible
in upright footage. For a hand alone use [screen landmarks](hand-capture.md).
Use [the external, pinned Windows tools](../UPSTREAM.md#short-finger-studies)
on private media. No webcam, UDP stream or Blender add-on installation is
required. Do not run upstream setup. The helper executes pinned Python and
native code with caller privileges. The task API can send usage metrics.
For zero egress isolate the processes at OS level. Keep tracks private.

## Capture and bake

Use one zero-based, integer CFR MP4 (1–120 fps, 2–1800 frames). Set $video to
this skill, $rtm to the private tool directory, $blender to Blender 5.3 and
$source and $pair to the local video and a disposable rigged Blender file.
Use FFprobe on PATH. Work in a fresh directory. Example for the tested excerpt:

```powershell
& "$rtm/env/Scripts/python.exe" -IB "$video/scripts/rtm_video.py" "$rtm/source" "$rtm/holistic.task" $source take.json
if ($LASTEXITCODE) { throw 'Check timing, model and detection coverage' }
& $blender -b --factory-startup --disable-autoexec --offline-mode --python-exit-code 1 $pair -P "$video/scripts/rtm_bake.py" -- "$rtm/source" take.json study.blend --mesh Human --start 128 --count 7 --correct-skin
if ($LASTEXITCODE) { throw 'Reject this interval and inspect the failing sample' }
```

Inspect coverage per frame before selecting your own zero-based interval.
A detection count is insufficient. Keep the original in-point when
[aligning other sources](performance-capture.md). Never stitch identities
or fill missing hands. Keep the tracker timestamps tied to decoded PTS.

Use the [MPFB Mixamo rig](../../design-with-ai/references/character-creation.md)
in rest pose with weighted fingers and no animation or driven chains.
The optional --correct-skin freezes the current shape mix on the study copy,
then inserts Corrective Smooth after Armature and before the helper mask.
Do not use it to deliver a face rig. Transfer reviewed rotations to a separate
production copy and recheck that skin. Reject mismatched axes or bone names.
The conservative 45 degree per-sample stop catches abrupt turns, but does
not prove acceptable motion.

## Inspect the saved study

Reopen in a clean process. Compare evaluated finger rotations, skin and
fingertip positions against both source and rest. Check edge lengths on both
hands, palm twisting, intersections and the release in the actual camera.
For this metre-scale test, compare edges longer than 3 mm to their rest
lengths. Include edges only if both endpoints have a hand-group weight
above 0.25. Require bone direction error below 0.2 degrees against the
solved targets and reject ratios outside 0.6–1.5. Recheck subframes at delivery fps.
Use [local rendering](blender-character-motion.md#deliver-frames) only after
review. Reject a broken interval even when the solve produced a file.

The Windows study qualified seven frames of real open-hand motion at 6 fps
after correction. A longer raw take failed. A separate synthetic 48-frame
pinch lifted and released a fitted sphere. Neither proves real object contact,
occlusion recovery, locomotion or automatic full-body performance.
