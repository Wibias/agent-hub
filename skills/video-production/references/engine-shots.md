# Local engine and scan shots

Keep the receiving edit and its renderer. Choose only the applicable source.
Bind the trusted project, camera, fixed timing, dimensions and fresh output
before execution. Plugins, editor scripts and imports can execute code. Use
local services only. Never accept terms, configure a global client or install
a package just to inspect a project.

## Godot Movie Maker

Use the project-matched executable, saved main scene and an active Camera3D
(or intended 2D view). For a [Movie Maker](https://docs.godotengine.org/en/stable/tutorials/animation/creating_movies.html)
take use the actual display renderer. A headless import only checks loading.
Seed simulation and drive movement by physics ticks. For a three-second example
use an existing empty directory and an absolute output path:

```powershell
& $godot --path $project --write-movie $absolutePng --fixed-fps 60 --quit-after 180
```

Check exit, engine diagnostics, adapter, first visible tick, final pose,
contact and frame count. A crash or partial file invalidates the take.
For diagnostics isolate a short PNG sequence before changing backend.
Compatibility rendering needs separate visual acceptance. Preserve the WAV
and original frames for the mix.

## Optional Unity Recorder

Require a licensed, activated, matching Editor, a trusted project and rights
for the intended use. Follow the [official CLI](https://docs.unity.com/en-us/unity-cli/replace-mcp-server-unity-cli)
for project-local Pipeline access. Require a live editor response for the
correct project. CLI discovery or a status-only MCP tool cannot verify a take.
With [Recorder](https://docs.unity3d.com/Packages/com.unity.recorder@5.1/manual/index.html)
already available or explicitly authorized, use a saved scene, bind the game
camera or Timeline shot, choose constant playback rate and an explicit frame
interval. Capture in Play mode via the installed Recorder API to a fresh PNG
sequence. Check compilation, actual camera cuts, start offset, final frame,
audio source and Console before using the take. Stop on missing eligibility,
package, Editor or connection. Keep Unity optional.

## Spark in a Three.js shot

Start from an approved PLY and a checked SOG variant when available. Preload
local assets and await mesh initialization. Set camera and scene matrices for
each frame at time i / fps. With manual SparkRenderer updates, await update,
then wait for sort and LOD work to settle with a timeout before rendering and
reading pixels. Lock detail or use a resident asset for a repeatable study.
Compare repeated seeks, the source view and the compressed view at a turn.
A blank, stale or degraded frame blocks that variant. Capture via the
existing seekable shot route or an authorized local frame export. Check the
actual WebGL adapter and decode the assembled file.

## Silent review from numbered PNGs

For one fixed-width sequence with a simple prefix and integer fps:

```shell
python scripts/engine-frames.py TAKE review.mp4 --fps 60 --frames 180 --start 0
```

Requires local FFmpeg with libx264 and ffprobe. Use a new destination.
A failed encoder may leave a partial file. This checks numbering and decoded
timing only. Review framing, motion and cuts, preserve any separate audio,
and follow [verification](verification.md) on the final edit.

## Reconstructed camera pass

For unposed stills, first use design-with-ai's reality-capture procedure.
Receive rectified images, matched intrinsics, world alignment and collision
proxies. Use its spatial-quality check on each continuous camera move before
rendering. Re-evaluate the edited move after reframing, retiming or cuts.
Reject incorrect parallax or texture loss against held-out views even if the
path clears. Keep source imagery and pose data private.

## Moving actors inside a scan

For a resident PLY and an opaque actor use the registered mesh and
`scripts/render-scan-layer.mjs` described in the companion design-with-ai
reference `references/interactive-scan-worlds.md`. Bring the helper into
the approved shot project with its own Three.js dependency. Keep the
visible scan fixed. Calibrate a separate depth proxy and shadow receiver.
Use the measured floor even when a voxel proxy passes navigation.

Animate the camera and actor from the same frame index. Test the deformed
bounds, foot or wheel contact and clearance against the measured room at
every sample. Inspect between samples at fast crossings. Await one render
before reading the canvas or advancing time. At entry, occlusion, exit
and hold, repeat the same seek and compare to actor-off, depth-off and
shadow-off controls. Check the outline, shadow direction and contact
in the decoded review. A hidden shadow may legitimately give no difference.
Reject flicker, sliding, punch-through, stale frames or changing repeat seeks.
For 96 frames at 24 fps the local silent review command is
`python scripts/engine-frames.py TAKE review.mp4 --fps 24 --frames 96 --start 0`.
Use the receiving edit for final timing, cuts, sound and delivery.
