# Combat VFX that agree with the simulation

Use when spells, weapon strikes or elemental reactions in a live game must land
where the simulation says they land: effects that miss visibly, double hits,
reactions on the wrong targets, washed-out impacts or effects that stall the
frame. For how a hit should feel (hitstop, shake, telegraph timing) use
[game feel](game-feel.md); for weather and ambient particles use
[particle effects](particle-effects.md); for bloom and grading use
[scene postprocessing](scene-postprocessing.md).

Start from an encounter someone can lose and write the player's option in one
sentence, for example: wet the ground under a pack, then shock the whole pack
with one cast while a flying enemy stays unharmed. That difference must still
read with sound muted, effects reduced and the normal game camera.

## Find the real hit

1. Play the shipped encounter with ordinary controls and follow one activation
   through input, animation, resource cost, targeting, collision query, status
   change, rendering and sound. Check the alternate paths too: projectiles,
   reflected shots, damage over time, a second renderer.
2. Record a miss, a block and a hit from the gameplay camera with the same save,
   inputs, zoom, lighting and seed. Keep the frame before release, the first
   impact frame, the first readable reaction and the ground after cleanup.
3. Put numbers on safe response time, area, contact time, duration, overlap
   count and frame budget, using the game's values. An art pass never silently
   lengthens a stun, widens a cone or charges a cost twice.

## Resolve each contact once

- The simulation decides the outcome once. Each resolved event carries a stable
  key (for example run, cast serial, hit index, victim, victim life serial),
  simulation time, cause, surface, world point, normal and affected actors.
  Effects, animation, audio and the HUD consume that event; they never decide.
- Two feet of one creature share one key; a deliberate second pulse increments
  the hit index. Late or replayed events are safe to apply again.
- Run the simulation on a fixed or bounded step and pass presentation time
  separately. Fire one-shot markers with a crossing test
  (`previousAge < marker && marker <= age`) and remember the last consumed marker
  per activation, so pauses, dropped frames and crossfades neither skip nor
  repeat them.
- Snapshot state before announcing a defeat or recycling an actor, so an old
  flash never lands on a respawned body.

## Put the contact in the right place

1. Read sockets after locomotion, the authored pose, aim and IK have been
   applied. A hand or root origin can sit 30–100 cm from the visible tip.
2. Blades: sweep base, middle and tip between the previous and current pose, add
   substeps when the swept distance exceeds the thinnest target, and resolve
   shields, walls and bodies in time-of-impact order.
3. Projectiles: integrate from the release point and test the segment from the
   previous to the current position against moving targets and the level. Stop
   the trail at the contact point. Homing has an explicit turn budget.
4. Beams: clip to the first obstruction every update; gameplay ticks keep their
   own interval.
5. Areas: draw the preview from the same samples the resolver accepts, so a
   wide spell never visibly covers an enemy it then misses.

## Make defences legible

- **Block**: anchor at the shield face, sparks along the surface, shield sound,
  no flesh response unless a separate injury resolved.
- **Parry**: show the contact before the counter, stop the attacker's
  follow-through and leave the opening clear.
- **Miss or dodge**: air movement and maybe an environment impact; no target
  flash, thud, blood or camera kick.
- **Death**: emit the killing contact once; the body landing is its own quieter
  event; stop shock loops and attack tells immediately.
- During hitstop, state which clocks freeze, freeze world-space emission with
  the paired bodies, play the first sound transient once, and do not queue
  input or damage again on resume.

## Reactive surfaces

When elements interact (water conducts, frost freezes, fire evaporates or
ignites), treat the surface as gameplay data, not a shader:

- Store a support layer per walkable surface, so a bridge deck and the river
  below never connect except through an authored link. Sample a human-scale
  puddle at roughly 10–20 cm and link neighbours four ways; reject links across
  walls, holes and steps above the movement limit.
- Write a reaction table for the game: incoming effect, existing state, what
  changes, visible evidence. Apply reactions in a stable order within a tick
  through a pending buffer; only the owning reaction consumes material.
- Each eligible actor takes one hit, however many cells it touches. A visual
  budget may shorten arcs; it never removes a victim.
- A status may outlast its visual; keep a faint local cue for the remainder.
- Probe: two actors on either side of a lip, a long winding connection, expiry
  exactly at the hit tick and one tick either side, an actor jumping just
  before discharge, a bridge over water after save and reload, and many casts
  with particles disabled compared against full presentation by damage keys.

## Build the look in passes

Build one clear silhouette with unlit geometry first, then the material that
explains it, then local light and secondary motion. If a new layer hides the
target, narrow or remove it before adding another. Give each element its own
travel, spread, inertia and residue, so they do not all read as explosions.

| Symptom | First isolation | Likely repair |
|---|---|---|
| Looks like a glowing sticker | Freeze particles, orbit the camera | Thickness, contact with the support, self-occluding geometry |
| Magic seems to miss | Compare socket, hit volume, log and first reaction | Coordinate space or marker timing |
| Every element reads as an explosion | Play as grey silhouettes | Different travel, spread, inertia and residue |
| White screen for a whole attack | Disable bloom, emissive and receiver light in turn | Narrower core, shorter high-energy time |
| Trail stretches across a teleport | Inspect previous position and activation ID | Break history on discontinuity |
| Ranged attack lost in rain | Isolate it against the busiest background | Darker rim on the main body, fewer competing streaks |

## Rendering

- Size effects in world units from the ordinary camera distance: measure a hand,
  a boot and a shield on screen and match the effect to them.
- Load colour textures as sRGB and masks, noise, normals and depth as data.
- Soft particles: convert scene depth and particle depth to the same linear
  distance, fade opacity over a few centimetres for spray and tens of
  centimetres for mist, and multiply premultiplied colour by the same factor.
  Never sample a target while writing to it.
- Choose straight or premultiplied alpha for the whole pipeline and use the
  matching blend factors. Draw translucent vapour back to front with depth test
  on and depth write off.
- Ribbons and bolts: compute the side vector from the tangent and the view
  direction, keep it continuous near parallel cases, and hold a lightning shape
  for a few frames instead of re-randomising every frame.
- Brightness travels from hand to receiver with a short attack and a fast fall.
  Give scarce light slots to the strongest visible contact; no light per spark,
  no full-scene exposure pulse. Check tone mapping once with bloom off: if the
  silhouette only exists with bloom, repair the core.

## Budget

Run the same fight with each layer disabled and record CPU and GPU separately;
measure the combined frame, since pass percentiles do not add up.

- Cost follows screen coverage: tighten cards, cap overlap, render low-frequency
  fog at reduced resolution.
- Cost follows impact count: pool and batch, stagger cosmetic work.
- Only the first cast stutters: warm shader variants, decoders and audio before
  the encounter.
- Cost grows after travel: stop emitters, remove callbacks, reclaim instances
  and dispose of resources that have no other owner.
- Allocate fixed-capacity pools once and reset every field of a reused slot.
  Drop decorative trails first; never reclaim a telegraph in flight.

## Reduced motion and low power

Keep timing, target, safe lane, secondary victims and exhausted state visible.
Swap camera kicks for a contact pose, full-screen flashes for a local mark,
turbulent haze for a bounded contour and dense debris for a couple of weight
cues. Keep one legible outline in every mode and respect gore and sound
settings separately.

## Verify by replay

- Freeze one reproducible encounter: build, seed, save, equipment, quality,
  camera, viewport, pixel ratio, refresh rate and inputs.
- Log at two independent points: the resolver (each contact or negative outcome
  by key) and presentation (first visible confirmation and audible onset on a
  shared clock). Hits, kills, blocks and parries need one primary visual and,
  with audio on, one primary audio cue within a tolerance set from the refresh
  rate and measured audio latency; misses and cancels emit no contact cue.
- Count active short-lived effects per frame, including a drain window after
  the last source stops; count permanent decals separately.
- Every enemy type, including summons, elites and boss phases, has a response
  entry; a test fails on a missing one.
- Cover: hit, near miss, clean block, shield break; several enemies in one
  puddle with one airborne; expiry on the hit tick; cancel on either side of
  release, slow motion and pause; death, scene change and pool reuse; bright,
  dark and wet backgrounds; ten casts at maximum overlap; reduced motion, muted
  audio, monochrome and the smallest viewport.

Hand off matched captures or a short replay, the inputs to repeat them, measured
timing and frame costs, and any remaining limit or unverified device.

Source lineage: MengTo/skills (MIT) `game-development/game-vfx` at
`b94a46da91b50358f961db38ad27c37ac10beb69`, adapted as methods; no scripts,
creature palettes, game values or video prompts copied.
