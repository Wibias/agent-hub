# Signal chamber: projected native controls

An original, dependency-free technique study. One composition establishes foreground
railing, the midground instrument and a distant optical bench. The cyan instrument is the only
interactive surface; the amber lamp behind it is scenery. Its three native radio inputs
control the live test swatch on the glass. This is not a product template.

## Try it

Run from this directory for the original, no-build SVG preview:

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Open [the local demo](http://127.0.0.1:8000/) at a wide desktop size. Select **Ice**,
then toggle **Flat controls** or narrow the window. Your selection stays in the same
native control group; there is no separate model or mirrored set of controls.
Try Tab and arrow keys. Projection requires no WebGL, additional runtime packages
or animation. Without the projection, the same controls render in normal reading order.

## Reuse the technique, not the room

1. Compose the camera and interface-bearing object together. Treat its size, tilt and
   depth as design choices. Keep enough projected space for text and hit targets at the
   actual viewing size; place key information on a visible surface in the wide shot
   if people need it there. Use an optional close-up when the task benefits from it.
2. Model an **unoccluded planar** marker in the render. Export its four mesh vertices
   in top-left, top-right, bottom-right, bottom-left order from the active camera.
   The renderer and overlay must share the same exact view, render size and crop.
3. Use `projectPlane` for the one projected native surface. Keep semantic controls
   and product state authoritative outside the rendering technique. Render them flat
   when a projected view is too small, fails to load or is unhelpful.

A CSS homography cannot detect occlusion or wrap around book folds. It will paint
over foreground geometry unless the design/source supplies matching occlusion.
For that case, change the view, mask noninteractive visual layers, or use a renderer
with real depth. Don't let invisible controls remain under a mask. A physically
plausible shot is not automatically a usable interface. Compare an actual frame
and interactions at realistic size, not only the isolated overlay.

## Blender sources and tests

Regenerate the chamber with Blender 4.3 or later (CPU Cycles works; no extensions):

```sh
blender -b --factory-startup --disable-autoexec --python-exit-code 1 \
  --python make_chamber.py -- /tmp/chamber-output
node --test projection.test.mjs
```

Pass a scratch output path outside the library (on Windows, use an absolute temporary
folder). The generated folder contains a self-contained demo; serve it with the same
loopback command to see the actual Cycles render instead of the vector preview.
Open the editable `chamber.blend` to change camera, lights, material or geometry;
regenerate the JSON alongside the new WebP plate. With your own trusted blend, replace the example's names and indices:

```sh
blender -b --disable-autoexec /tmp/chamber-output/chamber.blend --python-exit-code 1 \
  --python export_plane.py -- --camera Workbench --mesh "Signal glass" \
  --vertices 0 1 2 3 --out /tmp/chamber-output/recheck.json
```

Pass a base mesh with no geometry-changing modifiers or shape keys; the exporter
rejects invalid corners and supports uncropped, square-pixel perspective and orthographic
renders. The demo binds the coordinates to an uncropped responsive image at its native
aspect. If you have different camera views, export a plate/anchor pair per view
and preserve the same product state across changes. The example uses no upstream art.
