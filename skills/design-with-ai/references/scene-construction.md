# Building and reviewing a spatial direction

Use the sections that apply to the chosen medium or the observed defect. A rough fit or camera trial can also settle a question during exploration.

## Develop the room as a place

Use this during open spatial exploration when the setting contributes to the
experience, not for every screen or repair. A room has a job beyond carrying
the interface. From the activity and intended experience, decide where someone
arrives or works, what needs light or shelter there, and what would accumulate
within reach. Block the enclosure, openings, floor/ceiling heights and key
volumes around those relationships. Use familiar dimensions to set scale; move
an opening, work surface or camera to shape foreground, working depth and the
view beyond. Leave quiet space where reading or attention needs it, not a series
of bays sized to a UI already decided.

Design light with the architecture. Try changing where light enters, where it
lands and what the surroundings return to the subject. Judge the shadow direction,
reflected light and separation of the main object from the room in the actual work
view. For a visible fixture that is meant to illuminate the room, use the
[fixture and light checks](#check-the-fixture-and-its-light) before polishing.
Move the source or change the surfaces it lights before using overall exposure
to solve a local hierarchy problem.

#### Check the fixture and its light

Judge the fixture and its lighting contribution separately. Check the latter
through both its throw and its shadow:

1. **Fixture craft.** In the working view, inspect the fixture itself, not just
   the area it illuminates. Zoom a crop or use a detail view if needed. Trace
   the mount, housing, rim or diffuser and apparent emitter: where does light
   actually get out? Temporarily mute the emitting material or lower the
   exposure in a diagnostic copy if clipping hides the form. Look for an
   opaque shade that reads as one luminous blob, a flat disk pasted onto the
   housing, an unexplained gap, or light appearing to exit through solid
   material. A designed luminous diffuser can be valid if its thickness,
   seating and role read. A brightness change elsewhere does not clear a
   fixture that still looks fake or reads as decoration.
2. **Light throw.** From the visible exit, trace the direction to a named
   receiving surface in the work view. Inspect the footprint and where the
   light falls off, not just mean brightness or a bright reflection. If
   attribution is uncertain, isolate that one source or coherent light group
   at fixed camera and exposure; keep the diffuser's glow and other sources
   unchanged when possible. A diff can locate a difference, not decide whether
   it looks coherent. Keep intentional accents local.
3. **Shadow from that throw.** In the same comparison, pick one object that
   interrupts the throw and follow its cast shadow onto the receiving surface.
   Inspect where the shadow begins, which way it falls, and whether its edge
   and softness make sense for the source position, size and distances.
   Compare the light beside and inside that shadow, not only the brightest
   patch. Distinguish this cast shadow from contact shading, baked dirt and
   shadows that remain when this source alone is off. If the light is
   deliberately diffuse, reflected or unobstructed, explain why no distinct
   cast edge should be visible in this view; do not add a hard shadow or a
   beam in the air merely to prove illumination.

For example, a hanging shade can brighten the floor while its underside still
reads like a pasted-on glowing disk. A small room fixture might plausibly cast
a soft shadow from a tray onto the illuminated desk, but not a hard shadow
aimed toward itself. In the existing critique, note the fixture, footprint and
shadow as separate observations. If the scene depicts switching a fixture on or off,
compare the finished states at the same camera and exposure. The visible
emitter or illuminated opening and the surfaces it lights must respond
plausibly. An isolation probe intentionally holding the emitter's appearance
fixed is useful for attribution, not proof of the on/off state. Label the two
comparisons accordingly. If a cast edge should be visible but cannot be seen
or attributed, leave that part not verified rather than passing it on the
brightness change. Adjust what failed and return to the actual work view.

#### Build and integrate the authored scene

Build individual assets and finishes from what happens there. For example, in a
print workshop the ink, rollers, working plate and drying rack should explain the
prints and where repeated contact burnishes a handle. Show those relationships
with placement, supports, material boundaries and traces of use instead of
scattering generic props or adding global wear. Use a material family for
coherence and vary finish by part and use. Spend detail on a silhouette, joint,
or close surface the working views can actually reveal.

For a photographed environment, check [Gaussian splats](gaussian-splats.md)
against the captured views and keep collision geometry separate.

For an authored Blender scene, use the matching
[optional tool route](optional-design-tools.md) to inspect the source and verify
the final camera frame. For Geometry Nodes variants, PBR baking or a GLB
handoff to Three.js, follow [Blender to Three.js](blender-gltf.md). Keep
the editable graph and verify the evaluated mesh and its behavior separately.
An authorized image generator can supply a specific
image or colour texture on an authored asset. Place it in the scene and inspect its scale and
lighting with its surroundings; it is not evidence of geometry or interaction.

Use the whole working frame to revise the arrangement, and take a targeted close
view when a material, placement or connection changes what the whole scene can
credibly show. Return to the work view after each useful adjustment. When
integrating, compare the authored view with the real product state from a matching
view where practical: preserve the important silhouette, material/light hierarchy
and boundaries at the handoff from rendered object to live content. Change the
room, camera or UI together if one breaks that result. Keep separate semantic UI
when it is clearer. A rendered setting can stay intact around an object that
alone needs to respond. An image cannot verify the live state or hit area.

Use the existing [authoring resources](reference-library.md#authoring-resources-during-exploration-optional)
for a technique that answers the current question.

### Room quality in the working view

Use the relevant rows while the room can still change, then judge them in a
real working view. The quality column names an observable result; the Do
column gives a way to get there. “AI slop” is shorthand for generic or
incoherent craft below, not evidence of how something was made. A warning is
a reason to inspect, not a style ban. A broken action, clipped part or lost
value is a defect regardless of style.

| Quality to aim for | Do | Don't | Visible warning signs |
|---|---|---|---|
| A place with purpose and credible scale | Hide the title and most obvious theme prop. Read the way from a familiar scale cue to the work. Size surfaces for the real activity; let openings, tools and traces of use explain the place. | Don't arrange a branded shell around an already fixed UI. Don't fill gaps with props that only repeat the theme. | Relabel it and nothing else would change; giant knobs or flimsy supports at normal human scale; the same illustration on unrelated surfaces. |
| Depth and a clear visual hierarchy | Lock the work object's on-screen size. Change a near overlap, the space behind it, or the far layer's contrast one at a time. Use a small grayscale view to find competing edges, then check in color at operating size. | Don't zoom farther out to claim depth or blur unfinished scenery away. Don't make every detail equally loud. | Foreground hides the destination; a bright mullion merges with the subject; the exterior looks like an unfinished blockout at the largest intended view. |
| Individual assets, credible joins and material response | At the nearest intended distance, read what carries the object, how it fits, and what gets handled. Give related pieces distinct thickness, wear and finishes where their use differs. | Don't disguise an unresolved form with trim or fake contact with shadows. Don't use one glossy material or global wear for unlike parts. | Freestanding-looking prints or displays without a seat, unsupported edges, handles that pass through walls, repeated generic geometry, mismatched roughness or reflections. |
| Light that explains form and directs attention | For visible practicals use the [fixture, throw and shadow check](#check-the-fixture-and-its-light). Follow the source into a surface and a neighboring material with a different finish. Move or shape a competing light patch or reflection locally. Compare rendered and live parts under the same apparent source. | Don't use global exposure or outlines to solve a local problem. Don't assume dark, glossy or shadow-heavy means high-quality. | Everything equally bright; glowing rims unrelated to a light source; a moving part that appears pasted in because its shading never responds to the setting. |
| Integrated UI with a quiet reading surface | Give each surface a distinct job. Follow one action to its owner and result in a dense or alternate state. After a resize or move, [recheck occlusion](#refine-the-shot-and-the-set-together). In the least readable reachable view check what is directly behind the label; move a competing edge, change the backing or keep a stable separate label. | Don't force every control onto geometry or use a large prop for tiny controls. Don't duplicate a panel's purpose or leave a conflicting action operable. | Conventional dashboard in an ornamental frame; reflections cut through text; score appears to change owners when sorted; a blocked choice still looks actionable. |
| Motion and close-up that carry the task | Cue the actual working object before moving. If camera and display both change, keep one recognizable cue until its destination is clear and compare against a direct cut as a baseline, not a replacement for a [required spatial entry](#compose-for-the-actual-cadence). At a rendered-to-live seam, follow an edge and selected mark in the last rendered and first usable frame at the same crop; operate the visible target. | Don't decorate a cosmetic zoom or hide a broken handoff behind another effect. Don't let a close-up expose an unresolved fake joint or flat stand-in. | A jump in scale, label, focus or hit area; a new room for an alternate state with no orientation cue; spectacular travel that never reveals the work. |

#### Follow the content through the room

- **Compose with the real occupants.** Before sizing the set, check the
  product's actual roles and optional media, not just an empty lobby. Where
  participant video is supported, give each expected feed (including the
  host where applicable) an identifiable place. Try occupied and camera-off
  states with representative fixtures, including the fullest supported view.
  Keep names, actions and results associated without covering the work. Do
  not activate cameras, invent feeds or force empty frames into every state.
- **Follow one person when identities can be confused.** Try duplicate or
  similar names, or a missing feed. Trace a person from setup through action
  and result, including a reorder or rejoin where supported. Can each audience
  still tell who did what using stable, permitted cues, not list position?
  Preserve intentional anonymity. Never expose private roles or internal IDs
  to disambiguate people.
- **Read the type, not just the contrast.** Apply [product typography](typography.md#choose-type-for-the-actual-product)
  to setup, working UI and lettering on assets, including baked type. Check
  what actually renders at reading size and in the closest view.
- **Track a word through the move.** Watch at speed, then compare adjacent
  frames around the strongest tilt and any content handoff. Follow the
  word's shape, baseline and inset relative to marks on its surface. Normal
  perspective moves them together; independent stretch, slip or reflow calls
  for a stable layout in surface coordinates or a deliberate handoff. Good
  corner fits, frame counts and still endpoints cannot establish this.
- **Inspect the perimeter too.** Follow edges into the corners when overlays
  appear, move or leave. For a stray patch of blur, tint or shadow, compare
  the same live state with the suspect layer or inherited effect disabled;
  check the underlying render before blaming the recording. Keep intentional
  depth of field or glass where the effect follows its source and reads well.

For a jump, flicker or unexplained blur, [trace the first divergence](motion-performance.md#trace-a-visible-discontinuity)
before changing the scene or the recording.

#### Light the task, not just the room

Setup and active work can have different lighting needs. Keep useful cast
shadows in setup, provided controls remain readable. If a cast shadow or
reflection harms the active task, try a visible work light, a soft bounce, a
re-aimed source or a quieter backing just for the task surface. Let a real
change of use motivate it: for example, when a player starts writing or
turns the instrument into its working position. No lamp or animation is
required if another treatment reads better.

Compare the same dense working state with the local treatment off and on,
holding camera and exposure fixed where possible. Read the needed text,
control and result before and after; retain contact shadows and separation
elsewhere. Check moving parts as they cross the lit area and check the
rendered-to-live handoff if present. Entering directly, returning or using
reduced motion should show the correct light for the current state without
waiting for an animation. Do not blanket-fill the room, remove all shadows,
or communicate a state by light alone. Use the existing
[rendered relationship study](../../../knowledge/design-references/examples/spatial/README.md#diagnose-one-rendered-relationship)
if the cause is unclear. For a fitted moving assembly, use the existing
[fit and motion checks](#fit-and-motion).

## Camera as an interface primitive

Before production edits, for a camera/scene transition, compare a direct
cut or static view with purposeful travel and other feasible compositions.
Use a cut or move for orientation or reveal, not by default. It can follow
a visible cue: keep the object someone inspects recognizable as the detail
comes into focus. If a state change already reads in the wide shot, stay there.
Explore existing physical affordances and occluded/reachable regions only
when actual scene geometry and product intent support them.

## Compose for the actual cadence

For recurring work, make a usable wide shot, not a room selector. Put the
current state and frequent next actions where they can be understood and
reached together. Adjust surface dimensions, incline, focal length, camera
height and sightlines to give the actual interface room; don't shrink it
onto a photogenic prop. A marker
that merely navigates to the data is not a substitute for an at-a-glance job.
A single model supplies both overview and detail. Keep keyboard focus,
state and recovery intact; a separate plain control can be the best fit.

For real setup, lobby, active play and result transitions, use the actual
state machine. Keep an identifiable place, object, or action across the
change. A door opening in response to readiness or a light cue can beat a
flythrough. When no spatial transition is required, a still cut or no motion
may be better. Rejoin, repeat and reduced-motion paths
should land on the actual current state without replaying a mandatory intro.
Do not invent phases or partition concurrent work to justify shots.

When the brief calls for a distinct setup-to-use scene, compose two task views:
where setup happens and where the first action in use belongs. At matched
working scale, the destination should read as a different scene in a still,
before the motion sells it: a changed depth or foreground/background
relationship, a newly opened sightline to the working area, or a spatial
reconfiguration around the next action. It need not be a separate room or
scene file. Do not slide, translate or recrop the same rendered backdrop
to simulate a second scene. A pan, zoom, palette change or overlay on the
same composition cannot stand in for the destination.

When the brief calls for a spatial transition between setup and use, show
a perceptible, spatially motivated reveal on the normal entry path. Do not
substitute a bare hard cut from setup to the destination. The camera can
stay still while the room or an object reveals the working view. Avoid
lateral camera travel by default. Keep it only if a concrete requirement
cannot be met by a feasible reveal without lateral travel. Compare with
the strongest feasible such reveal at the same product state, preserving
the distinct destination and the first actionable view. A bare cut is
not that alternative. Showing a different room, crossing a real opening,
or looking polished does not by itself establish the exception. In a
read-only review, flag an unsupported exception as a revision item; do
not invent test results for a reveal that was not available to run.

Use the surroundings or an object already meaningful to the work to reveal
or lead into the destination. **Ideas, not templates or requirements:** pass
through a doorway or window; let walls part or a curtain open; cross into the
world inside a snow globe, a television, or an opening book. Choose or invent
a passage that belongs to this task and this place. Don't copy a previous
module's entrance or add extra travel just to use one of these ideas.
Keep reduced-motion access equivalent with a static or low-motion version
of the reveal. Direct entry into an already active state and rejoin are not
the normal setup-to-use transition and need not replay it.

Watch for the first frame that looks ready, not just the settled end frame.
Check the last visibly locked state, when the first target looks actionable,
and when the same visible target actually accepts input and updates product
state. Do this even if the working object is stationary. If the product must
stay locked longer, make that wait legible; do not unlock early to hide it.

Follow outgoing labels and action cues until they are visually gone, even
after input is disabled. Compare the last visible old cue with the first
usable new view. Where an edge, mask, or foreground crosses the old view,
look just before, during, and after the crossing. Revise the timing or
geometry if severed lettering reads as a stray fragment or an old cue
still looks available and competes with the new action. For text that
visually belongs to a moving surface, compare the last frame with lettering
and the next frame in which that part of the carrier is exposed. Keep the
lettering attached until that part turns out of view, is covered, or changes
as part of a visible removal or replacement. A still-readable face going
blank on a timer is not an occlusion. Separate this visual check from input
lockout; keeping the old lettering visible does not keep its controls active.
A physical carrier passing behind a believable occluder is not itself a defect.

If the working object changes, block its start, the useful clearance during
the change, and its final stop from the working camera. Build the path from
the joint or track; don't tween the framing to explain movement of the part.
Then use the actual action: inspect the last blocked moment, the first usable
moment with no input yet, and the first result. While an edge passes, read
the live text and try the action, not just its end-frame hit area. Keep the
reading plane stable or change what moves. Don't defer focus or the
first permitted input until a visual transition completes. If the motion
can't keep live text and controls usable, change the geometry/path or use
the direct handoff. Preserve equivalent access with reduced motion.

### Refine the shot and the set together

If the controls don't work at the current angle, start with the surface
that really carries them. Adjust its form, size, support or tilt together
with the camera, labels and hit areas. Temporarily hide the UI if it obscures
whether the object itself reads as built and usable. For an on-object
control, align its visual baseline, edges and clickable area to the actual
visible face, including its inset and occlusion. An axis-aligned rectangle
inside the face bounds is still a screen-space overlay, not registration.
A deliberately separate, level utility is fine when clearer; make it read
as separate rather than claiming the underlying object carries it.

After any relevant resize or move of UI, a media aperture, camera framing or
scene geometry, reopen placement on both sides of the rendered/live boundary.
Compare the same actual product state before and after at the supported crops
and breakpoints, including dense states and the relevant moments of any
transition. Follow newly competing edges in the composited view: check what
the changed element covers and what covers it, including foreground props
baked into the plate and neighboring live content. Work-critical text, states
and controls must stay visibly clear as well as actionable; hit tests and
layer bounds alone cannot confirm this. If they conflict, recompose the
carrier, neighboring geometry or layout and repeat the same visual check.

### Check text against its visible carrier

When a projected or live label is meant to sit on a physical surface, inspect
the rendered letterforms at working zoom against the usable face, not the
CSS box or the outer silhouette of the asset. Find the inner edges after
bevels, seams, fixtures and glare; compare both ends of the text and the
space above and below its visible strokes. Check optical vertical alignment
on the local face, not just line-box centering. A glyph that crosses a rim
or a material break, or crowds one edge enough to weaken readability, is a
placement defect even when nothing is technically clipped.

Compare the reachable states that change the string, type metrics, framing or
carrier, including the tight supported crop and any moving state that remains
readable or actionable. A settled short label does not prove a changing
status fits. Adjust the projected safe area, baseline, layout or geometry
before shrinking type; use a clear separate reading surface when the face
cannot carry it. Judge the correction in the same live frames.

### Fit and motion

Read the working frame, then block the coupled assembly before detailing or
duplicating parts. Use a meaningful scale cue (threshold, seat, hand or
avatar). Derive the opening, support and mating faces from the same room or
object datum: place an item by its actual underside on the support plane,
and size or place it between the actual inner faces with intended clearance.
Derive a moving part from its joint or track, not a separate visual offset.
Shared axes and intentional offsets are choices, not a symmetry rule.

For fitted assemblies and mechanisms whose moving parts pass near or through
other geometry, run the applicable
[mesh-fit study](../../../knowledge/design-references/examples/spatial/README.md#fit-an-assembly-to-the-room)
in the blockout, and repeat on the final source after relevant changes.
A convincing render is not a reason to skip it. Verify static mating faces
in their installed pose. Evaluate animated parts in the actual authored
frame range, including their attachments, other moving parts in the assembly,
and nearby scene geometry. Use live intermediate poses or substeps when the
render-frame samples are not enough. Treat intentional contacts as specific
pairs with reasons, not blanket exclusions. In a reproducible scene build,
call the check before preview and final render/export so it does not depend
on remembering a separate command.

Judge each salient assembly by what it visibly claims, not whether it has
a UI event. A symbolic or decorative object need not work like a real one.
For a materially doubtful claim choose the smallest discriminating check:

- **Attachment/support:** Inspect the actual mating faces and measure their
  gap or penetration. Two ray hits alone do not establish contact.
- **Travel:** Use the real joint/track, parked, intermediate and operating
  poses, and the adjacent hardware and environment.
- **Access:** Trace approach, clearance and usable standing/reach space on
  both relevant sides; an opening or a clear sweep proves neither.
- **Use:** Check what the destination or work surface lets a person do,
  including the required room or hand space; reach alone is not purpose fit.

Use a side view or section to interpret the measured joint, and compare the
work view after correcting the fit. Unavailable geometry, missing coverage,
and inconclusive results remain unverified. Do not infer design quality
from a measurement.

### Compare the work view again

For an uncertain work view, compare different camera heights, positions and
lenses with the same task and comparable on-screen working area. Compare tilt
and height of real text lines, the farthest controls, and focus/reading order
in the actual desktop view. Clean corner mapping proves geometry, not
ergonomics. Compare the revised and incumbent working frames for both
legibility and whether the controls still belong to their objects. Use the
[camera study](../../../knowledge/design-references/examples/spatial/README.md#camera-and-control-legibility-study)
when a reframing choice is unclear. If the scene already has useful
viewpoints, render its [named cameras](../../../knowledge/design-references/examples/spatial/README.md#render-authored-cameras)
instead of rebuilding the example.

When a rendered relationship looks wrong, isolate it at the **same camera,
crop and exposure**. Follow the apparent key, practicals and bounce into the
cast and contact shadows, occlusion, highlights, reflections and transmission.
Check whether intensity, colour and spread explain what is visible. Compare
the camera axes, scale and overlaps with the actual supports, clearances,
attachments and reach. Keep a prop only if it helps the composition or the
job; make UI and motion obey the same world where they claim to inhabit it.
In editable source, isolate the suspect light or view the forms without
materials, then correct the cause and rerender the working state. For a baked
plate, fix what the pixels support; do not infer hidden geometry. Stylized
gravity, impossible materials or off-camera fill can be intentional when the
effect is coherent and the project permits it. The optional [scene diagnosis study](../../../knowledge/design-references/examples/spatial/README.md#diagnose-one-rendered-relationship)
uses existing Blender tools, not a new acceptance gate.

If a live part looks pasted into a bake, compare a matched pose in the
authored and working views. A broad shift even on a matte neutral area
suggests checking texture colour spaces and the output transform before
repainting. If only a glossy edge differs, check normals, roughness and
the reflected surroundings. For lost contact, move just the part: does
its shadow follow or remain on the plate? Test one explanation at a time;
these differences are clues, not diagnoses.

## Pick the lightest medium that can express the idea

Find the existing editable sources relevant to the task and choose by what
is most uncertain. If the unresolved question is the world's identity,
materials or overall composition, start with a visual sketch, reference
or an authorized generated image. If fit, proportion, reach, projection or
motion decides the result, start with editable geometry. A picture can
suggest a direction; it cannot establish dimensions or fit.

When depth, reach, sightlines or motion could change who sees or acts on
what, use simple editable geometry to discover the arrangement, not just
to fit or project a settled interface.

Block only enough to see the action, information and result at working scale.
Render or inspect the actual working view; a plan can explain a problem but
cannot replace that view. Use what you see to move, remove, resize, turn or
reassign a surface or object, then look again with the same task and state.
For example, equally spaced markers in plan can turn away from the viewer
or hide behind an action object. Moving the action out of the sightline or
changing how the markers face the user probes different causes. Keep the
organization if the observation supports it; a different layout is not owed.

When spatial and visual choices can both invalidate the idea, explore them
in the same working frame before detailing either. Use depth, focal light
and the eye path to support the actual state change. Compare camera options
when they change what can be seen or done. Co-design geometry, information
and native hit areas rather than repairing the view with an overlay. A render
can reveal a conflict; use the relevant geometry or working interaction to
check fit, movement or target behavior where the image cannot.

- **Baked/hybrid:** Blender Python can block out and render, with optional
  masks or layers, and export projected surface corners. Project semantic
  DOM into a real plane; Canvas/SVG can paint the atmosphere or visualization,
  not replace necessary accessible controls. Use the same state as detail.
- **Live 3D:** use existing Three.js/R3F/glTF and picking when parallax, direct
  manipulation or spatial change earns the cost. Drei/Rapier are optional
  ecosystem tools, not prerequisites; cosmetic physics never decides a payment,
  score, readiness or result. Preserve a clear fallback.
- **Art and motion:** image generation, original vector art, compositing,
  Blender or simple CSS can support a specific idea. Load `motion-build.md`
  for actual in-app motion; use the existing video-production workflow for
  linear production. For optional
  audio-driven timing, use [local audio analysis](../../video-production/references/audio-analysis.md).

Find techniques and runnable examples by the open design question via
`reference-library.md` (spatial resources). Borrow a mechanism, not a set.
A mist-lit low shoreline and a warm urban room solve different experiences;
neither their palettes nor their camera angles belong in every module.

For a source-backed decision or shot record, use `scene-evidence.md` at the
existing applicable checkpoint. Judge the final wide and detail views with
real user states; a green projection or reuse check only proves its own claim.

Example: a positions screen proposes a new football-pitch representation.
An existing tactics board has the same role via a project alias. Compare
retaining a 2D field for precise accessible selection, integrating an
existing board with synchronized controls, and a hybrid. A camera move
toward the board might clarify the relationship, or an instant cut might
be better on repeated use. Either can win with evidence; ignoring the
existing board, presenting a fabricated anchor, or claiming the quality
from a successful geometry check cannot establish acceptance.

For repeatable building layouts, pair [seeded architecture](procedural-architecture.md) with [walkable entrance and crowd checks](navigation-and-crowds.md). Inspect the camera path and eye-height views separately from the navigation result.
