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

## From a projected study to real state

Try the demo once with a live change, then switch to flat controls and check
the same selection. For a product, bind the native controls and all visible
readouts to one existing state and action path, not to values baked into the
plate. When separate physical surfaces carry the action and its consequence,
export one corner set for each usable face with the existing exporter and
apply the same projection helper independently to each. Keep non-projected
markup in task order; only the layout should change on smaller screens.

Check the first loaded working view with its real labels and a demanding
state. Use actual focused elements, keyboard or pointer input, and the changed
readout to check the binding; compare against the bare plate for occlusion
and registration. If rich content no longer fits, change the usable face,
its information density or the camera rather than gluing a new form to the
room. A flat fallback remains useful for setups where the geometry cannot
support the task.

## Rework one real working view

Use this exercise while the work arrangement is still open, or to repair a
mismatch between an authored room and a working interface. Take a real action
from the product's local fixture, in a state that could change the arrangement:
for example, correcting an entry while comparing several results that must stay
visible. Put the information needed to act and the visible consequence in the
same working view. Use the
[whole-frame study](../asset-craft/README.md#develop-the-whole-frame) to sketch
and revise the work face, viewpoint, light and surroundings together in an
editable medium. Borrow the method, not its instrument or composition. If
where the user acts or reads the result is still in doubt, vary that
relationship rather than refining a carrier. A staged state can show fit;
to judge behavior, exercise the existing product action and state owner.

At the same viewport and state, compare the authored plate in the browser's
actual crop, the working view, and the result of the action. Hold the camera
fixed to isolate a carrier repair, not to settle the work arrangement. In the Umlauf
product comparison, a wider camera revealed more of the architecture, but
the projected receipt was too shallow to read and operate comfortably. A
flat receipt control kept the action usable at that view. Enlarging and
inclining the receipt's usable face at the same camera restored the
on-object control without shrinking its content. The booking and its visible
balance change were checked against the same product state in the working
app. The dense payment matrix stayed flat.

The separate [Signal Chamber carrier study](#camera-and-control-legibility-study)
reproduces the geometric technique, not the Umlauf product test. At one
working camera, compare the original carrier and the rebuilt face with the
same three routing choices. The render and projected corners let you check
label tilt and spacing; the responsive flat controls offer the same route
selection without the projection. On your product copy, use its actual label,
action, and consequence. Export plate and corners together; a brighter
rectangle covering the authored face is not the same as readable ink on that
face.

Try a dense state and a narrow view before keeping the spatial treatment.
A short result can stay on the object while a list or matrix stays flat.
A visible receipt may be the better response when the affected row scrolls
out of sight; it does not demonstrate visible feedback on that row.
The same action and consequence can stay recognizable on mobile through
their names and order even when the carrier or framing changes. Compare a
baked plate and a live element only where motion, occlusion or lighting must
change with state; use [lighting transfer](webgl-transfer/README.md) if that
difference matters. A failure at the working view can justify reshaping the
object or changing the arrangement rather than refining the same overlay.

## Study a required setup-to-play reveal

Reuse the [working-view study](#rework-one-real-working-view) in the real
product state. Pick one work-object landmark visible from both compositions.
Capture the last visible frame of the outgoing control as the carrier leaves
the frame or passes behind real geometry, and the first usable destination
frame. Check the matched crop and operate the visible target. A control can
stop accepting input before its carrier leaves view; don't erase it early.
A direct cut can serve as the comparison baseline or when no spatial reveal
is required. For acceptance criteria, see
[compose for the actual cadence](../../../../skills/design-with-ai/references/scene-construction.md#compose-for-the-actual-cadence).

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

## Render authored cameras

Only open trusted scenes; disabling auto-execution does not make an arbitrary
Blender file safe. For a trusted existing scene, use the same camera tool with repeatable
`--camera` names. This route does not need the example objects or export
an interface plane:

```sh
blender -b --factory-startup --disable-autoexec /scratch/project.blend \
  --python-exit-code 1 --python camera-study.py -- /scratch/views \
  --camera "Room" --camera "Working view" --max-edge 960
```

Use a new output directory. It contains numbered PNGs and a camera map in
`views.json`. The current frame, authored camera optics, lights, materials
and render engine are used. The input file is not saved. Timeline camera
bindings and compositor File Output nodes are disabled in memory for these
stills. An active sequencer with strips or multiview rendering is rejected;
use a scratch copy for those configurations. Take any viewport-only visibility
differences or render borders into account when interpreting the result.
This is a way to compare existing viewpoints, not to pick a camera for you.

## Camera and control legibility study

If the problem only appears with product information and controls visible,
apply this study to [one real working view](#rework-one-real-working-view).

The same geometry, material, and lighting can make a good reveal and a poor
working view. Compare the context, near and distant working optics, and
optional lateral views from the generated Signal Chamber blend in a **new**
scratch output directory:

```sh
blender -b --disable-autoexec /tmp/chamber-output/chamber.blend --python-exit-code 1 \
  --python camera-study.py -- /tmp/chamber-optics --sides
node surface-study.mjs 1440 900 520 200 130 44 \
  /tmp/chamber-optics/context.json /tmp/chamber-optics/working-insert.json \
  /tmp/chamber-optics/working-distant.json /tmp/chamber-optics/working-left.json \
  /tmp/chamber-optics/working-right.json
```

Open the matching `.webp` files side by side. The six sample boxes are the
same 130 × 44 authored control at the top, middle and bottom on both sides
of the 520 × 200 panel, measured in the displayed frame after contain fit.
Read line tilt and perpendicular line separation, not the bounding-box
height of diagonal text. Near and distant inserts keep direction and center
magnification approximately fixed, trading distance against focal length.
`--sides` orbits the near insert around the carrier's up axis, keeping target,
lens and distance fixed so changes in shape and framing are attributable to
the viewpoint. Omit it for the original three-shot study.

Compare visible edge thickness, support and transitions into the furniture.
Use top/side Solid views and a recognizable scale reference if a render hides
contact or clearance. Use the side views as diagnostics, not required product
angles; a frontal view can still win on the actual task.

At working size, check the least readable label and farthest control. Look for
glints crossing text or focus states and for controls squeezed onto a small
part of an otherwise oversized surface. Adjust the material or light for
readable contrast, and size the carrier and content together. Change the
camera, surface or layout rather than assuming a clean projection solves
legibility, reachability or composition. Regenerate plate and anchors together
if geometry or camera changes.

Use `--carrier` to test a different construction, not just another shot.
It renders `fitted-carrier.webp` and exports the new working face as
`fitted-carrier.json`: the same-sized face turns toward the operator on a
shallower housing with floor-mounted supports. Compare it with `context`
(same camera, scene and light), then run the same controls on both: in copies
of the generated browser demo, replace `chamber.webp` and `chamber.json`
with each matching pair. Compare labels, reach, supports and the whole
scene; use the least legible real control to guide the next construction
change. The better of two trials can still be weak on either the task or the
scene. Keep what worked and change the construction before tuning the optics
again.

The renderer works with the bundled procedural steel, bronze bezel and
scene lights, without external assets. The shots are an original study
of motivated shot changes; for related editorial vocabulary see the pinned
[Shotcraft shot notes](https://github.com/Vincentwei1021/video-shotcraft/blob/c358f0c84e17d731fd4b16a96b4389675c8dc4bd/references/shots/camera/depth-layer-moves.md).
No Shotcraft source or assets are included.

## Check a mounted control against its face

For a plane intended to be part of the object, export the four vertices of its
**usable inset face**, not the corners of a box around it. Inspect the bare render
for a visible edge, a plausible support and a clear line of sight. To compare the
browser with that face, add four temporary zero-size, absolutely positioned
markers to the corners of the actual transformed plane (no padding/border on the
anchor node); read their viewport positions with `getBoundingClientRect()`, in
top-left, top-right, bottom-right, bottom-left order. Use the actual image's
displayed rect, including the contain-fit offset, not the stage bounds:

```js
import { mountRegistration } from "./projection.mjs";

const checks = mountRegistration(
  view.corners,
  image.getBoundingClientRect(),
  markers.map(node => {
    const { x, y } = node.getBoundingClientRect();
    return [x, y];
  }),
);
```

This optional diagnostic reports per-corner drift in CSS pixels. It exposes a
level inset substituted for the plane, a stale crop or a mismatched anchor.
It does not detect occlusion, bad typography or bad construction; compare the
same working frame in the previous and current designs. A deliberately separate
utility is not meant to align with these corners.

## Diagnose one rendered relationship

On a disposable copy of the generated `chamber.blend`, start from the working
camera, not from a new beauty shot. Lock exposure, crop and frame. In Blender,
render once with all lights, then isolate the suspect light or disable it and
repeat. In Cycles, [Light Groups and render passes](https://docs.blender.org/manual/en/latest/render/layers/passes.html)
can separate lights, indirect diffuse, gloss and transmission when toggling is
not enough. When isolating an emitter, also account for emissive meshes and the
World. A hidden fill may be doing legitimate work: judge the pools, shadow
direction and surface response it creates before removing it.

If the problem persists with simpler lighting, inspect the prop and its
support from the side in Solid view, then switch back to the render camera.
A gap, collision or projected hit area over a nearer object needs a geometry,
placement or compositing fix, not a darker shadow. A reflection mismatch with
sound geometry may need a roughness or material change instead. For ambiguity
about scale or readability, reuse the camera and measurement study above.
Change the specific cause and return to the same working frame with materials,
product UI and relevant motion restored. Neither a diagnostic view nor an
intentionally magical light is itself a failure.

## Water cue

Open `water-cue.html` on the same local server. Cast at the far bank and
near the reeds, then repeat with reduced motion. The world point stays put;
crest scale changes with depth. A persistent marker and text carry the
result even when the transient effect ends. Call the reusable
`waterCrests(x,y,elapsed,{reducedMotion})` from your own SVG or Canvas view,
after the application accepts an event; never use the crest as the event
source or feedback for an uncommitted action.

The geometry and SVG are original and use no dependencies. The pinned
[PixelFX ripple example](https://github.com/patch-gg/pixelfx/blob/5294518ce7c72e48b6100a744596e0acf57f2826/src/fx/water/ripples.js)
was a technique reference for layering near/far waves, not a source of
copied code, fonts, or art. Neither example requires a game engine.

```sh
node --test projection.test.mjs creative-examples.test.mjs
```

## Controls with a physical job

Open `control-study.html` on the same local server. It compares an indexed
strip to a detent slider on one lighting selector. Both reuse the same
native radio group, names and live cue; switching treatment does not reset
the room. The slider adds a **single** carriage and travel because the cue
is mutually exclusive and there is a believable fixed track. Its stopped
position persists without motion, its disabled detent cannot activate, and
its visible focus stays on the real control. The indexed treatment can
be a better fit for text-heavy or tightly spaced tasks.

Adapt only the part that belongs to the task. Reuse an existing native or
project-owned action, then check whether its shape, movement and settled
feedback communicate what it does. Verify pressed/selected, disabled and
keyboard focus under the actual framing. Keep ordinary inputs plain where
a physical affordance adds nothing. No third-party art or runtime dependency.

Optional local smoke test with Python Playwright and an existing Chromium
binary (launches a loopback server and does not install dependencies):

```sh
python3 control-study.browser.py --chrome /path/to/chromium --captures /tmp/control-study
```


## Construct a stateful optical router

Prism is an original work-object study, not a room or widget template. Its grip
travels on an authored bronze race with stops, a pin and three detents.
One rotary gesture aligns a reflector with one receiver; the browser shows the
routed path and illuminates only the active receiver. While travelling, the
outgoing path is suppressed. The route is a display convention, not a physical
light-transport simulation. The same selected receiver is available via native
radios. A projected footprint screens for tiny/clipped handles; it does not
prove hitability. Picking starts on the nearest visible mesh, so an opaque
inspection lid can deny the world-space action without denying keyboard use.

From this directory, with already available Blender, Node and local Three.js:

```sh
blender -b --factory-startup --disable-autoexec --python-exit-code 1 \
  --python prism-source.py -- /scratch/prism
blender -b --factory-startup --disable-autoexec /scratch/prism/prism.blend \
  --python-exit-code 1 --python webgl-transfer/export.py -- /scratch/prism-out \
  --camera Work --reference --width 1152 --size 128 --samples 24 --probe 256 \
  --receiver "Bench core" --receiver "Inset instrument deck" \
  --receiver "Concrete floor" --receiver "Rear wall" \
  --receiver "Retaining kick plate" --receiver "Recess limestone sill" \
  --receiver "Receiver foot*" --receiver "Receiver body*"
node prepare-prism.mjs /scratch/prism-out /scratch/prism-preview /trusted/node_modules/three
python -m http.server 43926 --bind 127.0.0.1 --directory /scratch/prism-preview
```

Open [the local study](http://127.0.0.1:43926/prism.html), drag the grip, try
the lid, then use Tab and the radio group's arrow controls. Try a narrow
window without reselecting. A checked control in the same DOM group retains
focus across the representation change. If WebGL or the model fails to load,
native selection still operates. Preview state lasts only for the open page.
Use distinct output directories and add **--compact** at the end of the source
command to exercise unequal detents with a shorter race, lever and different
receiver spacing. **?camera=side** chooses the other authored camera.
For a matched working-camera render with no UI or simulated beam, use
**?compare=1&lighting=baked** or **?compare=1&lighting=pbr** at the Blender
reference's pixel dimensions. Only compare matching camera fits.

Adapt **detented-action.mjs** to a real application action, not the optics
palette or control count. Its pointer preview is non-authoritative. Commit
once on a valid stop, resolve refusals in the same state owner, and use
the same committed result for the moving assembly and the semantic control.
A continuous adjustment calls for a different state model. Keep DOM
shortcuts or a flat state view where the scene adds no affordance.
The Blender archive's axes, handle, moving lid and target anchors can be
inspected before choosing a control geometry; its rigid parts can still be
reshaped and separately exported.

The optional local **prism.browser.mjs** probe takes a loopback URL, an
existing Playwright index.mjs, a Chromium executable and a new capture
directory. It exercises the real pointer hit and detent, the opaque lid,
keyboard use, responsive focus/state and both lighting modes. The Browser
evidence does not certify screen-reader, touch, device or application-level
integration.

See [Blender to WebGL](webgl-transfer/README.md) for UV, light and renderer
details and [Leaf Gate](../asset-craft/README.md#build-an-editable-mechanical-hero-assembly)
for a hinged apparatus in a differently composed scene.

## Fit an assembly to the room

Start in Solid view while the shapes are cheap to move. In the assembly's
local axes, use the support's top face as the seating plane, then calculate
from each item's lowest point rather than its origin. Use the inner faces of
the opening for usable width (minus the intended play), not the distance
between post centers. Place one item and check both faces before duplicating
it: a shelf can look full while its contents float above it or intersect the
uprights. For an angled support, use a section along its normal. Model the
real void and its returns. Place the pivot or track at the joint and include
attached handles and brackets in the sweep; check approach separately.
Change the surrounding geometry if it cannot support the intended fit.
Return to the working shot: neither a static section nor a clear sweep
certifies the whole assembly.

The optional Blender Python probe reads **evaluated world-space triangles**,
including modifiers and parent transforms. The hinge/slide probe moves only
an in-memory copy; evaluated animation sampling restores the starting time. Use named empties at geometric datums: the motion origin
and the start/end of one or more directed sections. A short ray through a
seam can show a missing return, a backing wall where there should be a void,
or spacing between the actual struck faces. Sample both sides of a joint if
a single ray misses a lip or bracket.

Example spec, with names from your Blender scene:

```json
{
  "motions": [
    {
      "name": "Panel travel", "kind": "hinge", "origin": "Pin",
      "axis": [0, 0, 1], "moving": ["Panel", "Pull"],
      "obstacles": ["Left jamb", "Counter"],
      "values": [0, -15, -30, -45, -60, -75, -90]
    }
  ],
  "sections": [
    {
      "name": "Window throat", "start": "Section front", "end": "Section back",
      "targets": ["Panel", "Partition", "Return"]
    }
  ]
}
```

```sh
blender -b --factory-startup --disable-autoexec /path/to/scene.blend --python-exit-code 1 --python scene-fit.py -- /path/to/fit.json
blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python scene-fit.test.py
```

### Check the authored animation

Use an evaluated frame range when the animation already exists. Unlike the
hinge/slide example, this samples the scene as evaluated at each requested
frame; it does not replace a tracked or keyframed motion with a test motion.
Use a one-frame range for a fitted assembly in its installed pose, and use
the mating-face sections below to verify support; no collision is not proof
of attachment.

Pass a JSON spec like this to the same Blender command:

```json
{
  "evaluated": {
    "members": ["Door", "Pull"],
    "first": 1,
    "last": 61,
    "substeps": 2,
    "expected": ["Housing", "Guide"],
    "allowed_contacts": [
      {"pair": ["Door", "Pull"], "reason": "The pull seats in its own fastening recess."}
    ]
  }
}
```

Name all real moving parts, including mounts that move with them. Neighbor
candidates are discovered from evaluated scene meshes; `expected` also
asserts essential counterparts are present. Check sampled member/member and
member/neighbor pairs and report both `surface_overlap` and
`containment`. A contact allowance annotates surface overlap for that named pair only when
both objects are single closed shells. It does not quantify depth or permit
containment. Verify the joint separately. Split requests above 10,000 sampled
poses into smaller frame ranges. Cover
relevant evaluated geometry; do not silently substitute a hidden part,
instance, or render-only modifier with a different viewport form.

The `evaluated` report identifies its evaluation domain and view layer.
It lists source objects, sampled poses and findings.
A build or review consuming it must inspect the status: `hit` requires
diagnosis or repair and `unverified` is not `no_hit`. A successful
command invocation alone is not a clear result. The tested frames and
subframes do not prove continuous clearance or replace a working render.

### Choose a probe that could disprove the construction

An open bore is not a usable passage if the destination is blocked. Include
the actual opening, its returns and the space beyond it in the section or
approach check. A static depiction of a working hinge still needs a plausible
axis and sweep if that is important to the scene; it does not need a product
animation. Sample the intended operating range with the entire moving assembly
and relevant neighbors. Check actual attachment separately.

For a simple seated part, two hits from the same direction only measure the
spacing between the first visible surfaces, not the gap at their mating
faces. Use a section through the intended contact patch from outside both
parts, then repeat the exact segment in reverse (swap the start/end markers).
For a simple solid part A above support B, the forward hit on B gives its
upper face and the reverse hit on A gives its lower face. In scene units:

```python
# forward: from above A to below B; reverse: the exact opposite segment
# Both targets are present in both section specs.
top_b = forward["hits"]["B"]
bottom_a = reverse["hits"]["A"]
assert top_b is not None and bottom_a is not None
length = math.dist(forward["start_world"], forward["end_world"])
gap = top_b["distance"] - (length - bottom_a["distance"])
# Positive = separated, negative = overlap along this section.
# Choose tolerances from the actual joint and scene scale, not a universal value.
assert -allowed_inset <= gap <= allowed_gap
```

This example assumes `import math`, known simple opposing faces and a ray
that crosses both solids from outside. Inspect hit positions and normals to
confirm that they are the intended faces. For a recessed or concave assembly,
a different ray, localized section or mesh intersection may be needed. One
section cannot establish whole-footprint contact or structural safety.

The existing Blender regression `test_mating_gap_needs_opposing_faces`
constructs contact, separation and local overlap at the same pair of objects:
all have two forward hits, but only the contact satisfies its chosen tolerance.
Use this sort of negative control when a claimed relationship is uncertain;
do not add a new evidence artifact or testing quota.

For hinge and slide probes, use the intended rest frame. Specify angle offsets in degrees or slide
distances in scene units. Positive rotation is right-handed around the
marker-local axis transformed into world space. A section reports the first
surface per named target along its nominated segment, not a global minimum
gap or a wall thickness. Change the section direction/site or add a closer
pose when something nearly touches. Compare actual materials, proportions
and reach separately. Prefer simple authored transforms and an orthographic
section over a rigid-body simulation unless the design needs the latter.

`surface_overlap` is a BVH surface intersection to investigate; contact can
be deliberate, coplanar detection is not reliable, and this is not a
penetration-depth measurement. `containment` is a multi-ray indication for
closed, consistently wound meshes, not a certificate for self-intersecting
or non-manifold solids. Disjoint evaluated extents can exclude collisions;
overlapping extents are not evidence of collision (e.g. a real opening). `surface_only` or `ambiguous` is inconclusive,
not clear. `no_hit` covers only the named, evaluated meshes and sampled
poses: it does not cover instanced geometry not present in the named mesh,
continuous clearance between poses, deforming constraints, ergonomics or
structural safety. Realize relevant instances first. Exclude intended
mating hardware only when testing motion interference, and examine its
actual attachment separately. No dependency beyond Blender, automatic
scene writes, acceptance artifact or required gate.
