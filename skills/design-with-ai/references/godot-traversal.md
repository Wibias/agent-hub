# Optional Godot traversal trial

Use this for a local Windows x64 check of gait search, a standing jump and
foot contacts on the KinemIQ mannequin. Keep the existing [native motion
route](godot-motion.md) separate. Both addons occupy `addons/motion_matching`.
Never merge them or enable either in a consumer project for this test.

## Provision locally

Use Python 3.11+ and a fresh, short local output path. Supply these reviewed
inputs offline. The [runner](../tests/test_godot_traversal.py) pins hashes,
creates a portable editor and private cache, and runs hidden subprocesses.
No global install, plugin activation, demo assets or network access required.

- From [Godot 4.8 stable](https://github.com/godotengine/godot-builds/releases/tag/4.8-stable)
  use `Godot_v4.8-stable_win64.exe.zip` and optionally
  `Godot_v4.8-stable_export_templates.tpz`. Check the published SHA512-SUMS.
  Only the x86-64 release executable is extracted from the templates.
- Use the exact [ItsAshn source ZIP](https://codeload.github.com/ItsAshn/godot-motion-matching/zip/4caa8cd5a7d3ebedc2605b92b284a16c519a4c7a)
  at `4caa8cd5a7d3ebedc2605b92b284a16c519a4c7a`. Review the addon including
  tool scripts before import. Keep its [MIT notice](https://github.com/ItsAshn/godot-motion-matching/blob/4caa8cd5a7d3ebedc2605b92b284a16c519a4c7a/addons/motion_matching/LICENSE)
  and [Godot notices](https://godotengine.org/license/) with distributed copies.
- Point `$kin` at the extracted [KinemIQ v1.0 pack](https://github.com/Kinemiq/free-game-animations/releases/tag/v1.0)
  with `KinemIQ_Mannequin.glb` and `GLB/` together. The included README
  identifies this mesh and motion as CC0 1.0 (Quaternius and KinemIQ).
  Check other assets separately.

From the skill root in PowerShell, pass local paths and a nonexistent output
directory whose parent exists. Omit the last two arguments to skip release.

```powershell
python -B tests/test_godot_traversal.py $engineZip $sourceZip $kin $out --templates $tpz
```

Stop on changed hashes, uncertain provenance or rights, mismatched rig,
import diagnostics, failed checks or missing output. Inspect the logs under
`$out`. Rebuild in a new directory after any input or schema change.
The exported EXE and PCK are a local test fixture only.

## Apply and interpret

Follow the [fixture](../tests/godot-traversal-fixture.gd) in a trusted
disposable project. The [adapter](../scripts/godot-traversal.gd) expects
the specified 66-bone rig, unit scale and +Z forward. Convert the six node
animations into a fresh library. Preserve static transforms and transfer
linear forward displacement from local pelvis −Y to root +Z before baking.
Save the library and database together. Reload both before scene entry,
bind a fresh CharacterBody3D with a collision shape, then drive
`set_desired_velocity` and `jump` on physics ticks. The controller owns body
travel. Jump clips are explicit actions outside the three searchable loops.

Check the 30 Hz source comparison, 142 × 31 bake, one-second trajectories,
actual matches, floor state, jump phases, landing and return to idle.
The release check compares 640 post-IK samples at 60 Hz with the editor
binary. Inspect median **and peak** horizontal foot-bone speed for adjacent
flagged pairs. The walk median gate is 0.01 m/s per side on ticks 150–239.
The default lock disengages above 3 m/s. Jog and transitions can slide even
when contacts are flagged. Reject visible slips for production. This flat
headless test leaves sole placement, skin, slopes, obstacles, live input and
visual acceptance in the receiving scene unverified.
