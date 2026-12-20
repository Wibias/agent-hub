# Code-driven 3D shots

Use this route for editable voxel worlds, rigged actors and camera studies
inside an authored film, or an explicitly selected cinematic-3d-video render.
Apply [renderer selection](renderer-selection.md) to the final timeline.
An interactive product camera stays with `design-with-ai`.

## Keep the shot local

Work in an authorized shot directory. In these PowerShell examples `$skill`
is the resolved video-production directory. Use fresh output names.
[Tool locations and versions](../UPSTREAM.md#local-voxel-shot-toolchain)
describe optional provisioning. These commands do not install packages.

```powershell
$shot = Join-Path $skill 'scripts/voxel-shot.mjs'
node $shot status
if ($LASTEXITCODE) { throw "Shot tool status exited $LASTEXITCODE. Inspect stderr." }
node $shot render --doctor
if ($LASTEXITCODE) { throw "Renderer check exited $LASTEXITCODE. Inspect stderr." }
node $shot render --init sequence
if ($LASTEXITCODE) { throw "Shot initialization exited $LASTEXITCODE. Inspect stderr." }
```

Status checks paths. The local Three.js route needs a working browser and
FFmpeg. Blender is optional here. Reuse an existing shot folder instead of
initializing over it. Keep the starter's Three.js and addons together. Review
the HTML and JavaScript before execution. Use trusted code, local imports,
licensed assets and original designs. A loopback server and a fresh browser
profile do not stop page scripts from contacting remote services. Keep secrets
outside the served directory. No model, account or credit service is required.

## Make reusable actors and sets

Keep each actor's editable .vox, exported .glb and named clips separate from
the set and camera code. Reuse existing geometry when it meets the brief.
For a new Froxel asset, choose one of the following.

- `node $shot run <tool> --help` describes a stateless operation. Load
  `--input` for each step, save changes with `--out` and use `--path` for
  exports. Use `run batch --args operations.json --out actor.vox` for reviewed
  grouped operations. Check replies and reopen the saved file.
- `node $shot mcp` opens an isolated stdio process. Use a client that keeps it
  alive through initialization, tool calls and saving. Query the actual schema.
  Do not attach to an editor, open a bridge or register a persistent server.

For a walking figure, use `new_document`, set a palette and build separate
objects with `fill_box` and `add_object`. Put pivots at the hips and shoulders.
Use `add_bone` and `bind_object` per moving piece, then `add_clip` and
`set_clip_keys` for the named stride. Match the rest pose and parent-relative
translations. Check quaternion order, foot contact and loop continuity.
Save with `save_file`, reopen with `open_file`, then confirm the rig and export.

```powershell
node $shot run list_bones --input actor.vox
if ($LASTEXITCODE) { throw "Bone query exited $LASTEXITCODE. Inspect stderr." }
node $shot run list_clips --input actor.vox
if ($LASTEXITCODE) { throw "Clip query exited $LASTEXITCODE. Inspect stderr." }
node $shot run export_mesh --input actor.vox --path sequence/actor.glb --vertex-colors true
if ($LASTEXITCODE) { throw "Mesh export exited $LASTEXITCODE. Inspect stderr." }
node $shot character sequence/actor.glb Stride
if ($LASTEXITCODE) { throw "Clip check exited $LASTEXITCODE. Inspect stderr." }
```

`character` checks GLB structure for a skinned mesh and joint channels in
the requested clip. It cannot certify playback, weight quality or foot contact.
A static arch belongs in a separate scenery export and needs no rig.
Keep the export arguments for each asset, including vertex colors and any
ambient occlusion settings. Reopen both editable sources and export to fresh
paths with those settings. Compare them with the assets used in the render.
Investigate differences before attributing a visual change to the camera.

## Animate by absolute time

Load the GLBs with GLTFLoader. Start the intended clip on an AnimationMixer.
For the local starter expose a duration in seconds, a seek function and the
ready flag only after assets, fonts, camera and the first frame are ready.
Use a shared clock, stable seeds and an explicit cut frame. For example, with
a one-second stride, two takes can differ only in the camera function.

```js
window.__duration = 6
window.seek = t => {
  mixer.setTime(t % 1)
  actor.position.z = startZ + speed * t
  setCamera(t < 78 / 24 ? wide : close, t, take)
  camera.updateProjectionMatrix()
  renderer.render(scene, camera)
}
window.seek(0)
window.__ready = true
```

Reset every animated transform from time on each seek. Avoid incremental
rotation, wall clocks and new random values. Sample out of order, including
frames 77 and 78 for this example. Compare actor and camera transforms. Check
silhouettes, contact, occlusion and light at the cut, during motion and at rest.
For a camera study, save the sampled poses and views. Repeat the same times
in a different order. Check that the joints and world transforms match across
takes and that the sampled images in each decoded film match its own view.

## Preview, render and inspect

```powershell
node $shot render sequence/index.html --stills 0,1.5,3.208333,3.25,5.95 --sheet --out review
if ($LASTEXITCODE) { throw "Preview exited $LASTEXITCODE. Inspect stderr." }
node $shot render sequence/index.html --width 1280 --height 720 --fps 24 --workers 1 --gl gpu --qa --qa-strict --out take-a.mp4
if ($LASTEXITCODE) { throw "Shot render exited $LASTEXITCODE. Inspect stderr." }
ffprobe -v error -count_frames -select_streams v:0 -show_entries stream=codec_name,width,height,pix_fmt,avg_frame_rate,duration,nb_read_frames -of json take-a.mp4
if ($LASTEXITCODE) { throw "FFprobe exited $LASTEXITCODE. Inspect stderr." }
```

For a scene reading `second` from the URL, add `--query second=1` and give the
next take a new path. Start with one worker. If VRAM or browser availability
limits the shot, reduce preview size or use an explicit software preview and
record that choice. Verify the actual GPU and encoder from the render log.
A six-second 24 fps file should decode to 144 frames. Review the decoded
result, intended audio or silence and any QA warnings using
[video verification](verification.md).

## Verify the receiving edit

Keep the existing composition and soundtrack. Record the source trim,
timeline in and out frames and frame rates. Four seconds at 24 fps spans
96 frames. Compare the decoded full film with the original edit outside
the insert and the intended source inside it. Inspect the frames on both
sides of each cut for timing and color. Listen across both cuts and compare
the decoded audio with the original for silence, a doubled track or drift.
Keep the comparison with the full export.
