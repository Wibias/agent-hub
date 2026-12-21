# Pixel-art post-processing

Use for a 2D canvas game or pixel-art interface that needs lights, impact
ripples, aberration, bloom, fog or a grade without blurring the art grid. For a
Three.js output path, use [scene postprocessing](scene-postprocessing.md); for
hit timing and shake, use [game feel](game-feel.md).

## Layers at their own resolution

Draw each kind of content where its resolution fits, then composite once. Mixing
them on one canvas smears the art, splits effects across pixels and blurs text.

| Layer | Resolution | Filter | Holds |
|---|---|---|---|
| scene | output, art scaled by an integer | nearest | everything that is lit |
| light | a quarter | linear | ambient fill plus additive lights; mid grey means "as painted" |
| glow | a quarter | linear | deliberate halos: flames, gems, spell cores |
| fx | the art grid | nearest | unlit sparks, slashes, projectiles |
| hud | output | nearest | interface and text, never distorted or graded |

- Fill the light layer with the ambient every frame; it multiplies the scene, so
  an empty one turns everything black. Light up to about twice the painted value.
- Art that glows is drawn on the unlit effect layer with a glow dot, not on the
  scene, where the ambient darkens it or its own light blows it out.
- Soft alpha on effect layers becomes whole pixels through an ordered dither on
  that layer's own texel grid.
- Keep the backing store at a fixed size and fit it to the window with CSS and
  pixelated rendering; resizing it changes the grid.

## The chain

Everything that moves the image moves the sample position first, so all layers
stay registered. Order: displacement (rings, lenses, heat, wet floor), then
aberration on the scene only, then the light map, fog, effect layers, bloom,
then the grade, vignette and grain, then the HUD, flash and fade.

## Effects and starting values

- **Impact ripples**: a Gaussian band moving outward at about 1.5 screen heights
  a second, strength decaying with a half-life near 0.2 s. Measure distance in
  screen heights and correct for aspect, or rings become ovals. Ease each ring
  in at birth so it does not pinch the figure it starts on. Keep the last four
  rings and sum them. Strength from about 0.011 for a small hit to 0.05 for a
  boss death; on a menu, ripple only when the selection changes.
- **Chromatic aberration**: radial from the centre, a small resting base that
  kicks up on events with `max` and decays quickly. Split the scene only; effects
  and HUD stay crisp.
- **Lens bends** around a charged spell or projectile: a few per frame, with
  strength kept at or below about 0.5. Always pair one with a light and a glow
  dot; a bend without a visible source reads as a bug.
- **Bloom**: threshold on the lit maximum channel, high enough that pale painted
  stone does not bloom. Most bloom should come from the glow layer, which is
  drawn on purpose. Use a tight and a wide radius, and reduce bloom over effect
  pixels so they keep their silhouette.
- **Selection by contrast**: darken the light map inside unchosen items and give
  the chosen one a warm pool. Brightening only the chosen item clips pale art.
- **Heat haze** keyed off warm bloom, so only real fire shimmers without masks.
- **Wet floor**: a small horizontal shimmer below the floor line over a flipped,
  faded copy of the room. Without a mask, everything below the line moves.
- **Fog** in two drifting noise sheets, quantised to the art grid, dithered, and
  visible only where there is light.
- **Grade**: slight desaturation, a tint within a few percent, a gentle S-curve,
  vignette, and a fine grain under the HUD.

Rings are physical force, aberration is shock to the viewer, flash is light.
Most moments need one or two of the three, not all.

## Pitfalls

- Decay every effect in the fixed step after the hitstop check, never per
  rendered frame, so hitstop holds the effect at its peak.
- Guard normalisation against zero length; one NaN in a blurred texture gives a
  black frame.
- Upload canvases only when they change and reuse texture storage.
- Keep straight alpha on upload, or effects get dark fringes.
- Flip Y once at upload and convert position uniforms in one place.
- Capture through the game's step hook; real-time screenshots of a moving ring
  land late. Keep a bypass toggle and compare before and after stills for every
  change.

Source lineage: MengTo/skills (MIT) `game-development/pixel-game-shaders` and
the layer model in `game-development/pixel-game` at
`b94a46da91b50358f961db38ad27c37ac10beb69`, adapted as methods and starting
values; no shader or starter code copied.
