# Keep a cut editable across cameras

Check [film continuity](film-continuity.md) on the decoded final edit.

Keep the selected renderer. Use [OpenTimelineIO](https://github.com/AcademySoftwareFoundation/OpenTimelineIO)
for a local cut list with linked media. It does not store meshes or render pixels.
The [adapter](../scripts/shot-timeline.py) uses the bundled OTIO JSON writer.
Use a private empty cache, trusted local Python environment without external
plugin hooks, and reviewed assets. Windows validation used CPython 3.13 x64 and
`python -m pip install opentimelineio==0.18.1` (Apache-2.0), FFmpeg and ffprobe on PATH.

## Define the shots

Make a contact sheet of the first frame, key pose and last frame of each shot.
Establish screen direction, gaze and hand continuity. Keep one actor rig, world,
lighting setup and action clock across views. With Three.js, reuse the
[framing helper](../../design-with-ai/references/camera-composition.md) for
camera candidates. Check transitions and avoid a jump cut between similar views.
For [recorded physics](physics-shots.md), use one take for every angle.

Save a plan beside the project inputs. Times are integer source frames, end
exclusive. The edit follows list order, so a reorder alone can reuse its takes.

~~~json
{"fps":24,"shared":["take.json","render.mjs","package-lock.json"],
 "shots":[{"id":"wide","start":0,"frames":48,"camera":[0,0.2],"inputs":[]},
          {"id":"detail","start":48,"frames":24,"camera":[0.6,0.5],"inputs":[]}]}
~~~

Here camera holds start/end azimuth in radians. Define the camera contract in
the project renderer. Include every dependency explicitly, including the actual
render bundle, rig, textures, fonts, renderer versions, output settings and seeds.
Use shot inputs for local variations. Omitting an input can leave stale pixels.
Keep source files stable across the run. Use a fresh cache after a toolchain
change. Do not feed untrusted plans, media, caches or external URLs to this route.

## Plan, render and inspect

Run `python shot-timeline.py film.json cache` to see reuse/render decisions only.
For execution, load the helper from a trusted path in your own Python driver.

~~~python
from pathlib import Path
import runpy
build = runpy.run_path("shot-timeline.py")["build"]
status, media = build(Path("film.json"), Path("cache"), render)
~~~

Supply a local function render(shot, fps, dest) that seeks the source scene
by absolute frame, writes exactly shot["frames"] silent, zero-based CFR video frames at
the agreed dimensions into the fresh MP4 path, and raises on failure. Use a
fixed executable and argument array. Never interpret a plan field as code.
The cache key binds named files, shot data and fps. Each rendered MP4 is hashed
and decoded by ffprobe. Use a single writer. Only a successful build authorizes
using its cut.otio. A prior cut can remain after a failed attempt.

Import the returned ordered clips into the receiving edit. Mix the approved
soundtrack once on its continuous clock. Check shot durations, frame neighbours
on both sides of each cut, lip sync, tail and final decoded sound and picture
as in [verification](verification.md). For a camera-only revision, check the
changed shot's image and compare hashes and timestamps on every unchanged take.
Recheck the transitions. This helper covers straight cuts. Keep time remapping,
handles, dissolves and fractional rates in the project's full editor.

To plan cuts against audio or finish the verified cache in an editable Blender project, see [local postproduction](postproduction.md). Include the approved character manifest, mesh and animation inputs in affected shot hashes.
