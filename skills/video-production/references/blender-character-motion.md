# Blender character motion

Choose this for an authored performance involving a gait, a stop or a prop.
Keep the source, action and final shot editable. Use the existing rig when
it already has controls. A rigid robot can use just the gait planner and
an independent contact audit. Do not rebuild its skeleton for the checklist.

For a simplified proxy and an original textured actor, complete the bind
first. Use the companion design-with-ai procedure in
`references/original-mesh-rigging.md` when available. Start with the bound
copy, isolate it from the donor and unbound original, and check UVs,
materials, morphs and two opposing poses in the actual shot renderer.
Inspect the deformed silhouette, garment clearance and contacts across
the final motion. A static GLB bind still needs an authored performance.

## Qualify one skinned humanoid

Use a reviewed, locally owned scene with one skinned character. Work in a
fresh directory. Identify units, scale, facing axis, rest pose, sole, heel
and ball pivots. Check that the foot geometry actually follows the expected
bones. Use [the pinned tools](../UPSTREAM.md#procedural-blender-motion).
`$skill` is the local video-production folder and `$blender` the selected
Blender executable. Example for a UE-named rig on the test fixture only.

```powershell
$motion = Join-Path $skill 'scripts/character-motion.py'
python -I -B $motion .\base.blend --blender $blender --out .\take01 --map ue --kind walk --frames 96 --fps 24 --set '{"step":0.63,"step_frames":10,"lift":0.16}'
if ($LASTEXITCODE) { throw "Character motion exited $LASTEXITCODE. Inspect stderr and the take logs." }
```

The adapter builds fresh controls, qualifies them and applies the gait
in separate background Blender runs. The pinned control and mesh reports
must pass all 34 and 10 checks respectively. Inspect both JSONs even if
the application exited cleanly. The motion probe reads evaluated weighted
vertices. Diagnose sole height, sliding, scraping, hyperextension and knee
direction before retuning the gait for the actual proportions. If knees
turn sideways, check bone roll and the hinge axes against the character's
forward direction. Never hide a failed test by increasing its tolerance.

The qualifier runs a Blender text block explicitly. The launcher checks
that block against the pinned source before qualification. Factory startup,
disabled auto-execution and those hashes do not make a foreign scene safe.
Do not run the qualifier directly on supplied files. Use trusted Python,
Blender and assets. Review script changes before updating the pin.

## Stop, grip, lift and release

Mark approach, last planted step, reach, contact, load transfer and settle.
Preserve the prop's world transform when switching its parent or constraint.
Inspect contact and release with their neighboring frames. If the character
ends holding the prop, check the last frame and report the hold.

For each evaluated contact track export a UTF-8 JSON object with
`schema_version` 1, `units` `m`, `fps`, `position_tolerance`,
`angle_tolerance_degrees`, `penetration_tolerance`,
`require_clearance` and increasing `samples`. Record the measurement method.

Each sample needs `frame` and `active`. For active frames supply `contact_id`,
`point` and `normal` from the hand, plus an independent `anchor` and
`expected_normal` from the object, all in the same world coordinates.
Use `min_clearance` when measured. Without it, use `require_clearance=false`
and leave penetration unverified. Run one file per tracked point.

```powershell
$tools = Join-Path $env:LOCALAPPDATA 'AgentHub\design-tools\blender-motion'
python -I -B "$tools\audit_contacts.py" .\grasp.json --report .\grip-review.json
if ($LASTEXITCODE) { throw "Contact audit exited $LASTEXITCODE. Inspect stderr and grip-review.json." }
```

A pass covers the supplied active samples. Check their count and interval.
`NOT_OBSERVED`, invalid input and `REVISE` block acceptance. A correct anchor
distance cannot rule out fingers intersecting a rim or a missing contact
between samples. Check close-ups and evaluated meshes if needed.

## Recheck the edited take

A clean walk cycle does not qualify a retargeted stop. Confirm the saved
scene range and fps cover the intended shot. For the same qualified
humanoid rig, recheck the complete saved take in a fresh output directory.

```powershell
python -I -B $motion .\Acorn.blend --blender $blender --out .\shot-check --check-take
if ($LASTEXITCODE) { throw "Shot probe exited $LASTEXITCODE. Inspect stderr and the shot-check logs." }
```

This reopens the scene with automatic scripts disabled and runs only
the pinned `locomotion_probes.py`. Check all ten results in `motion.json`.
Blender can exit successfully with `REVISE`. Inspect the weighted sole
vertices through heel strikes and after the stop. Adjust the
approach to a sliding plant before testing again. Re-export the contact
track from this take. Keep the rig and gait reports, shot identity, camera,
frame range and rate together so each measurement traces to the render.

## Deliver frames

Use the approved camera, take and frame rate. Test the heaviest frame on
the target GPU before rendering the complete sequence. Example for an
already rendered six-second silent shot at 24 fps with 144 PNGs numbered
from 1. Adapt the range, audio and color handling to the brief.

```powershell
python -I -B "$tools\approval_manifest.py" sequence --dir .\frames --pattern 'acorn_####.png' --first 1 --count 144 --fps 24 --duration 6
if ($LASTEXITCODE) { throw "Frame check exited $LASTEXITCODE. Inspect stderr for numbering, duplicates and gaps." }
ffmpeg -v error -xerror -n -framerate 24 -start_number 1 -i frames/acorn_%04d.png -frames:v 144 -c:v libx264 -pix_fmt yuv420p -movflags +faststart take.mp4
if ($LASTEXITCODE) { throw "FFmpeg encode exited $LASTEXITCODE. See stderr." }
ffmpeg -v error -xerror -i take.mp4 -f null -
if ($LASTEXITCODE) { throw "FFmpeg decode exited $LASTEXITCODE. See stderr." }
ffprobe -v error -show_entries stream=codec_name,width,height,nb_frames,duration -of compact take.mp4
if ($LASTEXITCODE) { throw "FFprobe exited $LASTEXITCODE. See stderr." }
```

Check the sequence against the reopened shot. Compare decoded images with
their numbered sources at each contact change and at the final pose.
Review intentional holds before adjusting the duplicate-frame policy.
Follow [video verification](verification.md) on the decoded file. Keep
contact and gait measurements separate from final image and sound review.

## Transfer to a second character

For a shared gait across two GLBs use [animation retargeting](animation-retargeting.md).
Check the reloaded target skin after contact correction. Keep the original
Blender qualification report separate from the target measurement series.
The script's --audit-retarget mode reads that series without launching Blender.

For a shared actor, ask design-with-ai for its actor-comparison report and approved SHA-256. Match it to the exact GLB and license record. Inspect the shot on the production rig after retargeting. The film and its final checks remain here.
