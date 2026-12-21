# Character motion cleanup

Use a trusted local, metre-scale, Y-up UAL humanoid GLB with one baked animation.
Run from the folder containing `scripts` and `tests` with the isolated interpreter.
Keep sources immutable during processing. No service, model, weights or Blender required.

```text
python -I -B scripts/character-motion-audit.py Idle_relaxed.glb
python -I -B scripts/character-motion-audit.py Idle_relaxed.glb --loop
python -I -B scripts/character-motion-audit.py noisy-mannequin.glb --polish-to review.glb
python -I -B tests/test_character_motion_audit.py -v
```

Set `KINEMIQ_DIR` to the unpacked KinemIQ CC0 pack root containing
`KinemIQ_Mannequin.glb` and `GLB/` for the real tests. Without it only the
external-buffer test runs. With Audit alone select test classes `Invalid Audit`.

## Read the result

- JSON on stdout. Exit 0 means no measured gate failed or a review copy was written.
  Exit 1 means audit findings. Exit 2 means invalid, incomplete or rejected.
  Check missing evidence, skipped checks and both reports. Treat an export error as a stop.
- Embedded GLB only, up to 64 MiB and 128 nodes, shared skin joints or animated
  skeleton, dense LINEAR translation/rotation float tracks at 30 Hz from zero,
  3–1800 samples. Use closed-loop checking only for an intended repeated endpoint.
- Planted toes use the upstream 12 mm band above estimated rest. Standing drift
  limit 0.03 m/s, twist 90° per step, floor 5 mm, seam 2 mm. No added game
  velocity. Supply world travel in the clip. Review contacts, floor, grip and
  intentional fast turns in the receiving shot. Joint height misses mesh penetration.
  RMS position second difference includes intended acceleration.

## Optional planted idle repair

Only for a confirmed unwanted slip on the original three-skin mannequin binding.
Use a noisy skinned GLB with that static layout, never a skeleton-only animation.
The profile requires 15–150 samples, both contacts for ≥90% of the take,
≤100 mm pelvis travel and failed standing drift. Only twist may also fail.
It runs twist repair, smoothing and foot locking with height pinning off and
pole bias zero. Avoid intentional snaps, moving feet, loops and locked props.

The script reopens a temporary export before writing a fresh destination.
It requires unchanged binding and sample count, no remaining failures, no
lost planted time, >50% slide reduction, lower second differences, root and
pelvis shift <1 mm, body endpoints ≤2 mm, sole height change ≤1 mm and
mean horizontal path increase ≤0.1 mm per side. Sole samples are first-frame
body vertices below Y=0 split by X sign. Skinning approximates near-unit scales.
Inspect the copy before use. This does not restore floor height or prove visual quality.

## Windows 11 x64 trial

KinemIQ Free Animation Pack (Quaternius / KinemIQ, CC0 per included README).
35 clips yielded 13 without failed gates, 20 with findings and two missing
contacts (knockback and climb). Audit read 40 walk samples, Polish read 39.
The 76-frame mannequin idle matched Idle_relaxed across all 66 joints.
A loop check found a 3.91 mm seam.

Controlled errors on this real idle were a 1.2° left thigh sine, alternating
±4° left hand jitter and a one-frame 135° right hand error. After GLB reimport,
summed planted slide fell from 151.625 to 0.006 mm. Mean left sole travel
fell from 158.03 to 3.81 mm over 66 vertices. Against the clean take, left
hand angular RMS fell from 3.403° to 0.201°, right hand peak from 135° to
0.013°, and joint RMS distance from 12.52 to 1.07 mm. The affected sole
remained about 15.45 mm below zero (clean minimum 9.55 mm below zero).
On a separate 24 mm pelvis drift trial, default Polish increased joint RMS
from 18.89 to 20.78 mm. The restricted profile rejected 12.33 mm endpoint movement.

## Reproduce the environment

Use a fresh CPython 3.12 venv (tested 3.12.14). Both MIT packages are
0.1.0 by khrtz. Obtain the exact source ZIPs and verify SHA-256 before building.

- [Motion Audit f1195d0331b688c4a1519b1ef75ceefeba319ea6](https://codeload.github.com/khrtz/motion-audit/zip/f1195d0331b688c4a1519b1ef75ceefeba319ea6) as `audit.zip`
  `b95a4dd870c922a41874249f9ef159360837e1275028155ddd413b224289c776`
- [Motion Polish a9ba81e67a3605d97b706856b19dcf1e79bb72c8](https://codeload.github.com/khrtz/motion-polish/zip/a9ba81e67a3605d97b706856b19dcf1e79bb72c8) as `polish.zip`
  `5d9a028a7ff3c63c6603c33b519f94a5c001fb00771c8f706eeecb9dcf2ac126`

With uv targeting the isolated venv, install PyPI wheels then the local ZIPs.
Omit SciPy and polish.zip for audit alone. Keep `--no-deps` on the ZIP
step because Polish declares an unpinned Git dependency. The adapter checks
installed Python source digests as a version guard.

```text
uv pip install --only-binary=:all: numpy==2.2.6 scipy==1.15.3 hatchling==1.27.0 packaging==26.4 pathspec==1.1.1 pluggy==1.7.0 trove-classifiers==2026.9.21.13
uv pip install --no-build-isolation --no-deps ./audit.zip ./polish.zip
uv pip check
```

NumPy and SciPy use BSD-3-Clause with bundled third-party notices. Build tools
include Hatchling and pluggy (MIT), packaging (Apache-2.0 or BSD-2-Clause),
pathspec (MPL-2.0) and trove-classifiers (Apache-2.0). Retain package notices
if redistributing. No upstream code or pack assets are bundled with the adapter.


For the corrected study, Three.js r187 also loaded both skinned GLBs in Chrome.
All 76 frames evaluated, with peak pelvis displacement below 0.031 mm between
the input and candidate. The original ground contact still needs visual review.
