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
view. A visible source can explain the light; an intentional stylized source or
fill can still serve the shot. Move the source or change the surfaces it lights
before using overall exposure to solve a local hierarchy problem.

Build individual assets and finishes from what happens there. For example, in a
print workshop the ink, rollers, working plate and drying rack should explain the
prints and where repeated contact burnishes a handle. Show those relationships
with placement, supports, material boundaries and traces of use instead of
scattering generic props or adding global wear. Use a material family for
coherence and vary finish by part and use. Spend detail on a silhouette, joint,
or close surface the working views can actually reveal.

If Blender suits the question, an available authorized Blender MCP connection can
inspect the scene, run authored Blender Python where useful, and show the actual
camera view after edits. Direct Blender editing or a local Python render can do
the same work without MCP; use another suitable medium when it answers the question. An authorized image generator can supply a specific image or colour
texture on an authored asset. Place it in the scene and inspect its scale and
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
change. A door opening in response to readiness, a still cut, a light cue,
or no motion can beat a flythrough. Rejoin, repeat and reduced-motion paths
should land on the actual current state without replaying a mandatory intro.
Do not invent phases or partition concurrent work to justify shots.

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
gravity, impossible materials or off-camera fill are fine when their effects
are coherent and intentional. The optional [scene diagnosis study](../../../knowledge/design-references/examples/spatial/README.md#diagnose-one-rendered-relationship)
uses existing Blender tools, not a new acceptance gate.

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
