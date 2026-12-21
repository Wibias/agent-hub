# Weather and simulation shots

For a fixed Blender take with depth, object masks or light groups use [composite passes](composite-passes.md).

For a fixed shot through a live set use [particle timing](../../design-with-ai/references/particle-effects.md)
and [WebGL finishing](../../design-with-ai/references/scene-postprocessing.md).
Record seed, asset versions, fixed tick, pre-roll and shot start. Sample every
camera from the same world time. For a retake restore the simulation or replay
from the origin. Compare particle counts and world positions at selected ticks
before comparing pixels. Keep timeline, sound and cuts in [shot management](shot-management.md).

## Native simulation

For fabric use [cloth-study.py](../scripts/cloth-study.py) with a fresh background
Blender. With the reviewed Blender executable on PATH the numerical study is:

~~~sh
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python scripts/cloth-study.py
~~~

Blender 5.3.1 (GPL) on Windows evaluated 36 consecutive frames with zero
measured pin drift and 2.50 m peak corner displacement under gravity.
Use `flag(scene)` in a private shot to create the pinned sheet. Add air and
collision geometry for the actual set. Explicit Python scripts execute code
even with auto-execution disabled. Use reviewed scripts and inputs only.

For smoke, fire or liquid bound the domain closely, separate flow and collision
objects, and preview at low resolution. For hair test attachment, collision and
rapid turns. Use a fresh cache per shot/version. Bake from pre-roll, reload
the saved project and compare both sides of cuts before a full render.
Changes to scale, time, topology or colliders invalidate prior simulations.
The cloth test covers only an uncollided sheet. See Blender's
[fluid](https://docs.blender.org/manual/en/latest/physics/fluid/introduction.html)
and [hair](https://docs.blender.org/manual/en/latest/physics/particles/hair/dynamics.html)
procedures. Use [local frame delivery](blender-character-motion.md#deliver-frames).

## Check the encoded take

Run the [temporal screen](../scripts/temporal-quality.py) on a trusted local
SDR movie. Supply each known cut as the zero-based index of the incoming frame.

~~~sh
python -IB scripts/temporal-quality.py cut.mp4 --cut 150
python -IB tests/test_temporal_quality.py
~~~

This reads decoded FFmpeg signalstats on limited-range 8-bit luma. Defaults flag
YAVG ≤18, adjacent YDIF ≥28 and YDIF ≤0.15 held for at least 0.5 s. Set
`--dark`, `--jump`, `--still` and `--hold` for the material. The cut resets
adjacent comparisons. Exit 0 means no flags, 1 means inspect the listed spans
and 2 means invalid input or failed decoding. Check duration, frame count and
sound separately. Review flags against intended holds, lightning and edits.
Inspect ghost trails and local flicker visually even with no flags. Avoid
blanket deflickering. Review the [encoded result](verification.md).

The Windows study used a KinemIQ CC0 walk, procedural street, lamps, sparks
and rain. Four ten-second H.264/AAC studies decoded at 1080p30 (two angles),
1080p60 and 2160p30. Particle counts and the first eight streaks matched at
half-second samples. Audio was synthetic test noise. Treat this as a timing
and transport test. Measure the receiving project's memory use separately.

Holds include the final displayed interval. At end of file the previous frame
spacing estimates that interval. Check variable-rate endings against the edit.
