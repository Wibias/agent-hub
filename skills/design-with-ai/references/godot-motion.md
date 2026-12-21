# Godot clip transitions and physical bones

Use a trusted copy of the selected [Godot project](godot.md). Bind the actor,
skeleton, animation paths and collision layers first. Keep linear delivery in
video-production. The checks below use original synthetic geometry and clips.

## Native transition

1. Copy [godot-motion.gd](../scripts/godot-motion.gd) into the working copy.
   Give a fresh inactive AnimationTree and its sibling AnimationPlayer the
   same animation root. Call `configure(tree, player, first, second, seconds)`
   with two existing clip keys. Stop on null. Advance the tree once per
   physics tick. Call [travel](https://docs.godotengine.org/en/4.8/classes/class_animationnodestatemachineplayback.html#class-animationnodestatemachineplayback-method-travel)
   with `&"To"` on the returned playback. Check the actual pose through the
   [crossfade](https://docs.godotengine.org/en/4.8/classes/class_animationnodestatemachinetransition.html#class-animationnodestatemachinetransition-property-xfade-time).
2. Under Skeleton3D add an active [PhysicalBoneSimulator3D](https://docs.godotengine.org/en/4.8/classes/class_physicalbonesimulator3d.html).
   Bind PhysicalBone3D children by bone name with collision shapes, body
   offsets and joints. Check IDs and alignment before release. At a settled
   pose call `release(tree, simulator)`. Stop advancing the tree on success.
   Check joint separation, floor contact and the modified skeleton pose.
   `reset(tree, simulator)` snaps to the first clip. Author recovery separately.

## Optional trajectory matching

For a separate GDScript bake and Windows export study see [ItsAshn](godot-traversal.md). Never install both implementations into the same add-on directory.

Use [Godot Motion Matching](https://github.com/GuilhermeGSousa/godot-motion-matching/tree/96805e30d89df4e4556fc296508b93d486b43671)
(MIT) only with reviewed native code and trusted, compatible pose data.
The [CI run](https://github.com/GuilhermeGSousa/godot-motion-matching/actions/runs/42818873816)
produced artifact `13766843079` (`godot-cpp-template`). Obtain the original
ZIP and the [pinned descriptor](https://raw.githubusercontent.com/GuilhermeGSousa/godot-motion-matching/96805e30d89df4e4556fc296508b93d486b43671/addons/motion_matching/gdmotionmatching.gdextension).
The test verifies both and the single-precision Windows x64 debug DLL before
loading it. Missing or changed inputs block this path. Keep the native route
independent. The Asset Library source archive alone lacks the DLL.

For a fresh MMCharacter use [godot-motion-matching.gd](../scripts/godot-motion-matching.gd)
before scene entry. Pass its direct children, the ground-level root bone name,
library key and result callback as in the [fixture](../tests/godot-motion-matching-fixture.gd).
Match the library key to its external filename stem. Use root-motion clips
and rebake after feature, sampling or clip changes. Drive target_velocity
and check on_query_result, costs, selected time, pose and root travel.
The fixture reloads a hand-built two-pose database and queries at 5 Hz with
blending off. It covers runtime selection only. Editor baking, full locomotion,
skin quality and release exports require separate evidence.

## Reproduce

From the skill root use Python and a verified [Godot 4.8](https://github.com/godotengine/godot-builds/releases/tag/4.8-stable)
Windows console executable. Supply fresh absolute output directories and
local files. The runner leaves each project and trace in its output directory.

```powershell
python tests/test_godot_motion.py $engine $native
python tests/test_godot_motion.py $engine $matching --addon $zip $descriptor
```

For rendered evidence use [Movie Maker](https://docs.godotengine.org/en/4.8/tutorials/animation/creating_movies.html)
on the native output's `project` with `--fixed-fps 60 --write-movie <new.avi>`.
Inspect the saved fade, release, impact and reset. Repeat on the actual actor
in the receiving scene before accepting its motion.

On a provisioned Windows host, look for ci.zip and upstream.gdextension under
$HOME/AppData/Local/AgentHub/design-tools/performance/godot. Always verify
the hashes before loading the native extension.
