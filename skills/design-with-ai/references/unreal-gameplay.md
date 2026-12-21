# Optional Unreal gameplay

Use this route for an authorized Unreal project when player actions, collision,
or reset behavior determine acceptance. Run the project's native functional or
automation test in its actual game world. For a cinematic, use the [Unreal
Sequencer and Movie Render Queue guide](../../video-production/references/unreal-shot.md).

## Bind the target

Identify the trusted project, game map, matching engine and toolchain, and the
action that should change game state. Capture the starting state, drive the
action through the relevant gameplay entry point, then assert the resulting
state and the first action after reset. Check both an expected success and a
controlled failure of the same assertion. Keep all generated work in an
authorized disposable project or copy. Review project descriptors, target rules,
and test source before launching Unreal.

## Run the Windows fixture

The fixture uses the installed Unreal Engine 5.9.0, PowerShell 7, and a working
Win64 C++ toolchain for that engine. It requires the bundled .NET host and
locally available MSVC, Windows SDK and .NET Framework SDK. Use an existing
approved AutoSDK root with `-AutoSdkRoot` if the build needs it. Keep the
`scripts` and `tests` directories together.

```powershell
# Bind these to the installed engine root, skill directory, and an existing
# disposable output directory outside the engine and fixture.
$runner = Join-Path $skill 'scripts/unreal-gameplay.ps1'
& $runner -EngineRoot $engineRoot -OutputRoot $scratch
```

The runner builds a fresh copy of the C++ fixture and runs
`AgentHub.FieldGameplay.MoveBlockReset` twice on `/Engine/Maps/Entry` in
standalone `-game -nullrhi` processes. It drives a pawn's swept movement through
free space and into a blocking box, restores the spawn position, and replays
movement. The negative control switches off that box's collision, causing the
same wall assertion to fail when the pawn crosses the expected contact point.

Retain the run's `result.json`, `build.log`, case logs and each native
`report/index.json`. A process exit code alone cannot establish the result.
The runner requires the exact test to succeed with blocking and fail with the
specific wall assertion when blocking is disabled. A build failure, missing
report, wrong test, timeout, or unexpected assertion leaves the run unverified.

## Scope of the evidence

This headless fixture exercises native collision queries and explicit positional
reset on a synthetic pawn. It has no controller or input bindings, custom map
assets, stepped physics simulation, rendered viewport, audio, multiplayer, or
packaged client. For a product claim, exercise the actual controls and map in
the receiving build, then inspect the state and, where relevant, the visible
result. Treat Unreal's tracing and build helpers as capable of opening sockets
or using shared caches. Use an appropriately isolated host when those effects
matter and verify the dedicated processes exit.

Epic documents the [automation command line and report export](https://dev.epicgames.com/documentation/en-us/unreal-engine/run-automation-tests-in-unreal-engine).
