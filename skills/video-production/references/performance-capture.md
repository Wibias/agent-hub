# Put expression, dialogue and movement on one clock

For two independent clocks, [synchronize and calibrate](stereo-prep.md) first. Preserve both source starts and the drift map when placing later performance cues.

For a combined local performance, keep the scene fps, take ID, original
presentation timestamps, edit in-point, source offsets and audio sample rate.
Check rights, synchronization and drift with common events at both ends.
A file's creation time or a tracker's processing time cannot align a take.
Identify separately authored motion and replacement dialogue explicitly.
Use private scratch and retain the original tracks.

## Map time before keying

Use the matching source checks for [eyes and brows](face-capture.md),
[mouth](facial-animation.md), [hands](hand-capture.md) or
[body timing](motion-capture.md). Supply seconds from the first decoded
frame of each source, an offset to its first selected instant and the largest
allowed gap in seconds. Use one entry per distinct time grid, including
individual mouth channels if their key times differ. For sparse *authored*
curves choose the gap from the authored holds. Never enlarge it to conceal
a missing observation. The helper requires complete coverage of every sampled
frame, increasing timestamps and unique source IDs.

```python
import runpy
tools = runpy.run_path(str(scripts / "performance-clock.py"))
frames = tools["performance"](fps, count, [
    ("face", face["seconds"], face_in, face_gap),
    ("hand", hand_times, hand_in, hand_gap),
    ("mouth", [k[0] for k in keys], voice_in, voice_gap),
])
for frame, spans in enumerate(frames, first):
    left, right, mix = spans["hand"]
    rotation = rotations[left].slerp(rotations[right], mix)
    blink = tools["sample"](blink_scores, spans["face"])
    viseme = tools["sample"]([k[1] for k in keys], spans["mouth"])
    # Apply once to separate reviewed rig targets at this Blender frame.
```

Use normalized, consistently oriented quaternions on the rig's local axes.
Never blend across a cut, missing hand or identity change. Bind each target
to one writer. Preserve the existing mouth-first, unused-eye-only rule
when using the Blender importers. Keep the same in-point on the audio and
clip. This helper samples timing, it cannot establish synchronization or
infer finger rotations from a screen-space proxy.

## Verify the receiving shot

Keep feet fixed through stance. During a grip, compare evaluated fingertips
and prop surface before, during and after contact. Transfer the object only
after contact, preserving world pose. Reopen the saved take, compare numeric
samples and deformed geometry at extremes, render the actual camera, then
[encode locally](blender-character-motion.md#deliver-frames) with the
continuous approved audio and review decoded frames, pauses and both ends.
A synthetic grip verifies only that authored rig and motion.

For reviewed marker intervals on the shared shot clock see [contact refinement](contact-refinement.md). Split at cuts and preserve missing samples.
