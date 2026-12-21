# Scroll-driven 3D scene tours

Use when scrolling a page should move a Three.js camera through distinct parts
of a scene in chapters, optionally shifting lighting or mood along the way. For
framing a single subject use [camera composition](camera-composition.md); for
bloom and output colour use [scene postprocessing](scene-postprocessing.md).
Motion standards and reduced-motion rules in `standards.md` apply throughout.

## Structure

- Fix the WebGL canvas behind the page and stack one full-viewport section per
  chapter in normal document flow. Native scrolling keeps momentum, the
  scrollbar, anchors and assistive technology working. Wrappers let pointer
  events through; only cards and buttons take them.
- Map the scroll position between the measured centres of the chapter sections
  to a progress value from 0 to 1, eased slightly inside each segment. Recompute
  the centres on resize and layout changes.

## Camera path

- Author five to seven chapter shots, each with position, target, field of view
  and, if depth of field is used, aperture and focus offset. Check every
  position-to-target sightline so foreground objects never cut across the
  subject.
- A spline alone drifts off the authored shots; straight interpolation feels
  mechanical. Blend them with a weight that is zero at each waypoint and peaks
  between them (for example `sin(πt)` scaled to about 0.65), so the camera arcs
  between chapters and lands exactly on each shot. Interpolate field of view and
  focus with the same eased segment time.
- Damp the camera toward the sampled goal with an exponential factor over delta
  time, and offer an instant snap for programmatic jumps and deterministic
  capture.
- Clamp camera position and target inside the space on every frame, including
  pointer parallax and free orbit. Keep pointer parallax small.
- Free orbit starts from the current camera, hides the chapter cards and keeps
  the clamp; returning to the tour eases back to the active chapter.

## Mood along the scroll

Interpolate lighting, sky, fog, practical lights, weather and grade between
neighbouring moods across the progress range instead of switching at chapter
boundaries. Animated lights read their base intensity from the blended state so
flicker does not overwrite it. A mood the user picks by hand stays until they
reset it.

## Keep scrolling smooth

- Build environment maps for every mood ahead of time, off the critical load
  path; generating one on first scroll stalls for hundreds of milliseconds.
- Do not request a shadow-map update or traverse the scene on scroll events.
  Cache the object lists you need at load and refresh shadows on a steady
  cadence in the render loop.
- Render a depth pass for depth of field at reduced resolution, skip it on
  frames where the camera is still, and disable shadow rendering during that
  pass, restoring it afterwards.
- Give cut-out foliage a depth material with the same alpha test as its
  colour material; otherwise the depth pass sees whole cards and blurred
  leaves turn into soft rectangles.

## Chapter interface

- Place each chapter's card opposite the subject the camera frames, keep it
  clear of fixed navigation and viewport edges, and check legibility in the
  brightest and darkest moods.
- Fade cards by distance from their chapter. Animate the children of a
  `backdrop-filter` surface, not its ancestor: opacity or transforms on an
  ancestor create a stacking context that breaks the backdrop.
- A chapter rail highlights the nearest chapter and scrolls to its centre.

## Accessibility (local addition)

- Under `prefers-reduced-motion: reduce`, replace camera travel with a direct cut
  or a short cross-fade at each chapter, and turn off pointer parallax and
  automatic mood cycling. Content remains in the document order.
- Chapter text lives in the DOM, not only in the scene. Every rail button and
  mode toggle has an accessible name and keyboard focus.
- Single-key shortcuts must be possible to turn off or remap, or only act while
  the scene has focus.

## Verify

Scroll to every chapter centre and capture each shot at the target viewports:
no card or navigation collision, no foreground object crossing the lens, cards
legible in every mood. Scroll continuously and record frame times; there must be
no stall when a new mood starts and no console errors. Repeat with reduced
motion enabled and with keyboard-only navigation.

Source lineage: MengTo/skills (MIT) `3d/scroll-3d-scene-tour` at
`b94a46da91b50358f961db38ad27c37ac10beb69`, adapted as methods; no scene code
copied. The accessibility section is a local addition.
