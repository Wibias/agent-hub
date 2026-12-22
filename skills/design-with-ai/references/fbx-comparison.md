# Compare one baked FBX across editors

Check [joint directions and swept contact](character-deformation.md) separately.

Use for a selected Unity or Unreal project with permission to execute trusted native
and editor code. Work only in disposable projects, never in the user's working scene.
Check the [Unity](unity.md) and [Unreal](unreal-gameplay.md) setup and eligibility.
Keep credentials, generated projects, model files and third-party sources outside the skill.

## Reference

Keep Blender and the full source motion as independent truth. Bake a single clip without
extra leaf bones to Actor.fbx. Hash the identical input in each workspace. Require simple
ASCII joint names unique ignoring case, metre-based local translations with unit parent
scales and no animated scale. Reject complex inheritance and multi-skin rigs for this probe.
Download ufbx.c, ufbx.h and [MIT notice](https://github.com/ufbx/ufbx/blob/29903ab594e6c569e41ec1bf683aff23a5356116/LICENSE)
from [the tested revision](https://github.com/ufbx/ufbx/tree/29903ab594e6c569e41ec1bf683aff23a5356116).
Compile [fbx-reference.cpp](../scripts/fbx-reference.cpp) next to those sources in a private folder.
Windows LLVM-MinGW, PowerShell 7, stop on any unexpected nonzero exit and discard partial output:

~~~powershell
gcc -O1 -c ufbx.c -o ufbx.o
g++ -std=c++17 fbx-reference.cpp ufbx.o -o sample.exe
./sample.exe Actor.fbx | Set-Content -Encoding ascii original.csv
~~~

## Player samples

Use separate new parent folders. In a Unity 6000.7.1f1 copy place Actor.fbx under
Assets and [FbxSamples.cs](../scripts/FbxSamples.cs) under Assets/Editor.
This probe reimports with animation compression off and writes unity.csv above
the project. Set $editor and $project to absolute paths. Close the copy first.

~~~powershell
& $editor -batchmode -nographics -quit -projectPath $project -executeMethod FbxSamples.Run -logFile "$project/check.log" | Out-Null
~~~

For Unreal 5.9 use a fresh Python-enabled project in ue/ with the identical
unity/Assets/Actor.fbx next to ue/ under the same test root. Set $cmd to UnrealEditor-Cmd.exe,
$uproject to the absolute project and $probe to [unreal-fbx.py](../scripts/unreal-fbx.py).
Use a new empty /Game/Probe destination. The importer is the legacy FBX path.

~~~powershell
& $cmd $uproject -run=pythonscript "-script=$probe" '-ini:Engine:[ConsoleVariables]:Interchange.FeatureFlags.Import.FBX=False' -nullrhi -NoSplash -NoSound -NoP4 -NoLiveCoding -unattended -NoAnalytics
~~~

Read both logs and check fresh outputs, clip names, expected bones and duration.
From the test root compare with [compare-fbx.py](../scripts/compare-fbx.py) using
project limits in radians, metres, and optionally normalized Unity morph weight:

~~~powershell
python $skill/scripts/compare-fbx.py original.csv unity.csv .005 .001 .02
python $skill/scripts/compare-fbx.py original.csv unreal.json .005 .001
~~~

Exit 2 means tolerance exceeded. Other errors block comparison. Reports measure
peak error of unsigned local changes from the first pose over 25 samples. Opposite
rotations, constant offsets and different axes can agree. Check actual signed world
poses, [contacts](textured-actor.md), materials, mesh deformation, saved reload
and final output separately. Unreal JSON excludes morph playback.

Windows control: Base and Crown, Perk, one second. Unity default compression exceeded
.005 radians, disabling compression reduced peak angular deviation below .000008.
Unreal stayed below .000001 but warned about bind pose and smoothing groups.
Treat those as unresolved asset risks before delivery. No proof for Interchange,
nonzero translation scale, retargeting or rendering from this import alone.
