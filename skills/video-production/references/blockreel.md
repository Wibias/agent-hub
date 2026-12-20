# Local BlockReel shots

Use this for an existing BlockReel story or a construction timelapse with
ordered placements, generated Foley and camera coverage. For an editable
voxel cast or a custom Three.js shot see [code-driven shots](voxel-shots.md).
Keep the selected film renderer and use a separate shot directory.

## Author and preview

Review [the provisioned files](../UPSTREAM.md#blockreel-on-windows) and
the local `docs/STORYBOARD.md` or `docs/BUILD-TIMELAPSE.md`. Use an original
world and local assets. A blueprint has a duration, size, fps and phases
with unique lowercase identifiers. Group inclusive fills and single block
placements in construction order. Preserve the site and sight lines. Use
only the built-in block list and supported shapes. For a supplied story
skip compilation and point `$story` to its local JSON file.

PowerShell with `$skill` set to the video-production folder. Use a new
directory for each build and fresh output names. Set `CHROME_PATH` for
a nonstandard local Chrome installation.

```powershell
$br = Join-Path $env:LOCALAPPDATA 'AgentHub\design-tools\blockreel'
$py = Join-Path $br 'venv\Scripts\python.exe'
$render = Join-Path $skill 'scripts\blockreel.py'
& $py -I -B "$br\tools\build_timelapse.py" .\beacon.json --out .\build
if ($LASTEXITCODE) { throw "BlockReel build exited $LASTEXITCODE. Review stderr and placement order." }
$story = '.\build\story.json'
& $py -I -B $render $story --preset preview --out .\software.mp4
if ($LASTEXITCODE) { throw "Software render exited $LASTEXITCODE. See stderr." }
& $py -I -B $render $story --preset preview --gpu --out .\hardware.mp4
if ($LASTEXITCODE) { throw "GPU render exited $LASTEXITCODE. See stderr." }
```

Keep both checks when qualifying a Windows setup or changing Chrome, the
driver, the renderer or adapter. The reference input is the installed
`examples/hello-world/story.json`. Its preview yields 144 H.264 frames at
640 × 360, 12 fps, 12 seconds. Inspect the active WebGL renderer printed by
each run. Require SwiftShader on software and a hardware identifier on GPU.
The adapter checks the decoded frame count, dimensions, fps, H.264 track
and presence of AAC when audio was supplied. Missing evidence, a software
fallback, missing textures or a decode error blocks that qualification.
Preserve browser sandboxing.

## Final shot

Compare the start, every phase boundary, the busiest frame, camera changes
and the final hold. Preview scales resolution and changes fps. For the
approved take use the storyboard's own settings. Measure the output again.

```powershell
& $py -I -B $render $story --gpu --out .\take.mp4
if ($LASTEXITCODE) { throw "BlockReel render or decode exited $LASTEXITCODE. See stderr." }
ffprobe -v error -show_entries stream=codec_name,width,height,nb_frames,duration,r_frame_rate -of compact .\take.mp4
if ($LASTEXITCODE) { throw "FFprobe exited $LASTEXITCODE. See stderr." }
```

Compare the encoded audio with `mix.wav` and the phase times in
`build-report.json` for a generated build. Apply [verification](verification.md).
A silent example cannot qualify audio. Keep the blueprint, JSON and local
media with the shot. Decide explicitly whether to include its mix in the edit.

The adapter serves approved file types from the shot and renderer through
Playwright request interception, with no listening HTTP server. It checks
the renderer entry points and local audio paths. Use reviewed inputs in a
dedicated directory. Python, bundled JavaScript, the browser and FFmpeg
execute locally. Request filtering is not an OS firewall. Do not fetch
vanilla game assets, remote voices, models, fonts or texture packs.
