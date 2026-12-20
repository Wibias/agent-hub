# Unreal Sequencer and Movie Render Queue

Use this route for an Unreal cinematic, an existing Level Sequence or an
explicit request to use Unreal. Keep the final edit in its selected renderer.
Check the [Epic license](https://www.unrealengine.com/license) and content
rights for the intended use. The EngineWire MIT license covers the bridge.
It does not settle engine, seat, marketplace content or project rights.
Leave personal sign-in and license acceptance to the user.

## Bind the local project

Use a trusted Windows C++ project or an approved disposable copy. Obtain
the engine directory matching that project, the supported build toolchain
and [the pinned EngineWire build](../UPSTREAM.md#enginewire-for-local-shots).
Native plugins, targets, editor scripts and MCP actions can execute code,
read local data and write assets. Keep the project, binaries and inputs
under the operator's control. Do not copy tokens to messages, logs or Git.

For the optional adapter the reviewed `.uproject` must reference just one
EngineWire installation via `AdditionalPluginDirectories` pointing to the
provisioned `enginewire/Plugins` folder. Explicitly enable `EngineWire` and
`MovieRenderPipeline`. Preserve other entries. Never patch an existing
project just to run discovery. Use the same engine minor to compile the
editor target. The following PowerShell assumes `$skill`, `$project`
(absolute `.uproject` path), `$engine` and `$editorTarget` are already bound.

For UE 5.9.0 with MSVC 14.44 only, first run the read-only compatibility
check against the private copy. Review the [pinned edits](../UPSTREAM.md#enginewire-for-local-shots).
Stop the editor and builds and keep the copy idle. Both modes check the
complete pinned plugin tree before any edit. On a mismatch, preserve the
local copy and compare it with the pinned revision. Never force the patch.
If the check succeeds and lists files, repeat the command with `apply` in
place of `check` only when changing that private copy is authorized.
A successful check with an empty file list means all eight edits are present.

```powershell
$tools = if ($env:AGENTHUB_DESIGN_TOOLS) { $env:AGENTHUB_DESIGN_TOOLS } else { Join-Path $env:LOCALAPPDATA 'AgentHub\design-tools' }
$plugin = Join-Path $tools 'enginewire\Plugins\EngineWire'
node (Join-Path $skill 'scripts/enginewire-msvc.mjs') check $plugin
if ($LASTEXITCODE) { throw "EngineWire check exited $LASTEXITCODE. Inspect stderr before applying changes." }
```

In the same dedicated shell, verify the project and build. A single
compiler worker limits memory pressure during the first build.

```powershell
$ue = Join-Path $skill 'scripts/unreal-shot.mjs'
node $ue status $project
if ($LASTEXITCODE) { throw "Project check exited $LASTEXITCODE. Inspect stderr and tool layout." }
$sdk = Join-Path $tools 'enginewire\AutoSDK'
if (!$env:UE_SDKS_ROOT -and (Test-Path "$sdk\HostWin64\Win64\Windows Kits\NETFXSDK\4.6.2\Include\um\mscoree.h")) {
    $env:UE_SDKS_ROOT = $sdk
}
& "$engine\Engine\Build\BatchFiles\Build.bat" $editorTarget Win64 Development "-Project=$project" -WaitMutex -NoHotReloadFromIDE -MaxParallelActions=1
if ($LASTEXITCODE) { throw "Unreal build exited $LASTEXITCODE. Inspect stderr and the build log." }
```

Status checks files offline. It cannot verify compatibility or an editor.
Use a project-specific loopback listener with a required capability token.
For a dedicated session set `MCP_NATIVE_PORT=0` in the editor process to
let the plugin choose a port. Leave remote access and consent windows off.
Keep generated `Saved/MCP` files private.

On UE 5.9 the [built-in Unreal MCP server](https://dev.epicgames.com/documentation/unreal-engine/unreal-mcp-in-unreal-editor)
can start separately on port 8000, even with Epic MCP integration off in
EngineWire. For a dedicated test use the process argument
`-ini:EditorPerProjectUserSettings:[/Script/ModelContextProtocol.ModelContextProtocolSettings]:bAutoStartServer=False`.
Keep the map immediately after the project, before any switches.

The editor and launcher may contact online services. On the local test
`-NoAnalytics` alone still allowed an Epic Online Services configuration
request. Use `-NoEOS` for a test without those services. This can affect
Fab and other plugins. Check listeners against the editor PID. On Windows,
`-NoTraceServer -TraceAutoStart=0` still left the editor's trace control
listener on `0.0.0.0:1985`. A loopback MCP endpoint does not isolate
the editor. Use an appropriately isolated host when required, close the
test editor afterwards and verify the listeners are gone.

## Connect only to that editor

Start the approved local Editor with the quoted absolute project path as
the first argument after the executable. Wait for
the compiled plugin to write its endpoint. Use a short-lived stdio client.

```powershell
node $ue doctor $project $engine
if ($LASTEXITCODE) { throw "Editor check exited $LASTEXITCODE. See stderr. No verified live editor." }
```

Launch `node $ue mcp $project $engine` as the MCP subprocess. No global
registration is needed. The launcher checks the endpoint state, version,
Windows listener, editor process and project before starting the proxy.
Its child gets a project-specific cache and an explicit loopback URL.
This is a startup check. Close the client when the editor closes, restarts
or switches projects. Do not reuse a session or fall back to port 3000.
A cached tool list, a proxy response or a passing doctor alone cannot
verify any scene change or render.

## Render and verify

When authoring the scene with editor Python, save the map under its final
asset path **before** binding live actors to the sequence. Verify that each
actor belongs to the saved level, bind the camera cut, save the sequence,
then reopen the map and check the bindings. A possessable recorded against
`/Temp/Untitled` can leave a named camera cut pointing at a missing actor.
Material compilation in a Python commandlet needs
`-AllowCommandletRendering` and an active renderer. Reserve `-nullrhi` for
checks that need no rendering.

1. Use `tools/list` and the live `unreal` tool. Search for Movie Render
   Queue and describe the relevant actions before executing. For example
   `{"operation":"describe","capability":"sequence.mrq.create_render_job"}`.
   Use actual map, Level Sequence and job identifiers. Check the camera
   cut track, playback range, frame rate, loaded map and camera bindings.
2. Start with a clean isolated queue and a small frame range. Do not
   modify other jobs. On the pinned version use `sequence.mrq.create_render_job`
   with `control=create`, a map and sequence, a fresh local output directory
   and PNG format. Keep the returned `jobId`. For changes use
   `sequence.mrq.configure_render_job` with that ID and `setting=output`
   or `setting=anti_aliasing`. Check resolution, output path, warm-up,
   temporal samples and VRAM on a representative frame. Respect the live
   schema and consent boundaries. Never repeat an uncertain write blindly.
3. Use `sequence.mrq.create_render_job` with the same `jobId` for both
   operations. `control=queue` enables the job. `control=start` with
   `onlyJob=true` runs it. Wait for completion and inspect the resulting files.
   Check `renderCompleted`, `renderSucceeded`, `timedOut` and
   `outputFileCount` in the returned details. The output list can be
   truncated. Count and decode the actual files in the job directory.
   An advisory cancellation or timeout needs an actual state check.
   If a command-line render is authorized instead, use the project's
   [documented preset](https://dev.epicgames.com/documentation/unreal-engine/using-command-line-rendering-with-move-render-queue-in-unreal-engine).
   Report the route used. A direct engine render cannot qualify MCP.
4. Inspect the render log for camera evaluation failures, including
   `No camera actor found`. Verify the expected view and travel on the
   first, intermediate and last frames. A fallback view can give a complete
   sequence with different hashes due to temporal noise.
5. Check the exact first frame and count. Follow the [local sequence and
   FFmpeg procedure](blender-character-motion.md#deliver-frames) with the
   actual numbering, color management, fps and sound. Verify camera travel,
   cuts, lighting and final playback using [verification](verification.md).

If the editor is absent or the required capabilities are unavailable,
identify the exact boundary. Keep an implementation plan, offline
diagnostic or existing sequence separate from a finished MP4.

For two `Condition failed` messages during editor startup, inspect the
test names using `-LogCmds="LogAutomationTest Verbose"`. In the Windows
5.9.0 comparison, `FStructuredLogFormatTest` failed with `de-DE` even
without EngineWire and passed with `-Locale=en-US` on that process.
Keep the user's locale for localized content. Check unrelated errors
individually.
