# Game feel and readable encounters

Use when a playable action scene feels floaty, unfair or flat: hits that do not
land, attacks that cannot be read, a boss that feels cheap, a camera that loses
the fight. Start with the player's answer to each threat: what they see, when
they can act, and what punishes a mistake. The values below are starting points
for a 1080p side view at 60 simulation steps a second; tune them in play and
keep working values when the request is visual.

## Clock

- Run the simulation on a fixed step with an accumulator, a capped frame delta
  and a small substep limit. Render once per frame. Feel values are seconds of
  simulation, so they do not depend on the display's refresh rate.
- **Hitstop skips the update.** While it lasts, return before simulating; the
  renderer keeps drawing and shake still moves. Scaling delta time to zero lets
  animation timers drift.
- Keep two clocks: simulation time (frozen by hitstop, slowed by slow motion)
  drives animation; a step clock that always advances drives input buffers and
  hit flashes, so a press during a freeze still counts.
- Decay shake and flash exponentially per step, never with a constant lerp.
- Expose a step hook that pauses real time, advances n ticks and renders once,
  and boot with a fixed seed. Tests and captures go through it, never through
  wall-clock sleeps.

## Player control

- Ease velocity with exponential damping, faster for stopping and turning than
  for accelerating, slower in the air.
- Jump with variable height (releasing early cuts the rise), about 0.1 s of
  coyote time and about 0.14 s of input buffer.
- Advance the walk cycle from distance travelled, not time, so feet never skate.
- A dodge has invulnerability in its middle only, so a mistimed dodge still
  gets hit, plus a stamina cost and a visible trail.
- Attacks are data: duration, active window, damage, poise damage, reach,
  stamina cost and lunge. Allow a combo press late in recovery and a dodge
  cancel shortly after the active window; those two windows make combat feel
  responsive instead of locked.
- Let an action fail only at zero stamina, so the last sliver buys one more
  swing.

## Threats the player can read

- **No strike without a readable wind-up.** Hold the pose long enough to react
  (about 0.7 to 1.0 s for a melee enemy) and add a tell part-way through: a
  glint at the weapon, a tone, a tremble. Recovery afterwards is the punish
  window.
- Turning takes time, so getting behind an enemy is worth something.
- With several melee enemies, let one attack at a time. Enemies that queue
  feel fair; enemies that strike in sync feel cheap. Push bodies apart by their
  drawn width so they never stack or overlap.
- A parry window of about 0.2 s before contact breaks the attacker's stance and
  opens a stronger counter. It must look and sound different from a block.
- Poise breaks into a stagger; a staggered or unaware target takes extra
  damage.

## Hit feel

Scale the response with the event. Starting values:

| Event | Hitstop | Shake (px) |
|---|---|---|
| light hit | 0.08 s | 7 |
| heavy hit or critical | 0.14 s | 13–14 |
| block | 0.05 s | 6 |
| parry | 0.12 s | 10 |
| player hit | 0.09 s | 14 |
| kill | 0.12 s, then brief slow motion | 12 |

- Flash the struck body for two step-clock frames with a warm per-channel gain,
  not a mix toward white: the form and material stay readable on the frame
  people pause on. Cap any full-screen flash low and cap stacked lights.
- Sparks fly away from the attacker; knockback is its own decaying impulse and
  never pushes a body off a ledge; a dying body falls away from the blow.
- Damage numbers sit above the target, offset away from the attacker, outlined,
  with at most a few stacked. One banner slot: a new critical banner replaces
  the old one at once instead of crossfading.
- Offer shake as off, half or full; it is an accessibility setting.

## Camera

Look ahead in the direction of travel, clamp to the level, and when an enemy is
alert nearby pull toward the midpoint so both fighters stay in frame. Ease with
an exponential factor over delta time and snap shake to the art grid.

## Bosses

1. **Find the authority.** Locate the AI decision, fixed update, collision
   queries, pose sampling, combat events and save record. Run the current fight
   and record the moment of commitment, the first damaging tick and the first
   safe punish.
2. **Fit the room to the attack.** Project the reach onto the floor. Leave room
   for the backswing, two escape routes and a path to close the distance. Check
   from the entrance with the live camera that the attacking limb and the safe
   lane stay in view.
3. **Commit before contact.** Write one row per move: range, aim cutoff, active
   interval, defenses, recovery and legal follow-ups. A phase change waits for a
   decision boundary.
4. **Resolve each strike once.** Lock bearing and target, clip reach against the
   scene, sweep the moving volume over each active step, and consume a valid
   overlap once, including a block or a dodge. Route damage, hitstop, sound,
   shake and numbers from that single event.
5. **Change the answer in phase two**, for example a delayed second cut after a
   familiar lift, while keeping a punish window.
6. **Persist the defeat and reward together**, retire the boss's hazards, then
   reload the save and revisit the room.

## Verify

Replay the same input through the step hook: normal speed, a render stall, the
camera facing the other way, a late entry and an interrupted recovery. Compare
event logs and frames at commitment, contact and recovery. If event ticks differ,
fix the simulation; if only a hand or effect drifts, fix pose sampling. Check
sound off and reduced motion. Report the move table, the replay inputs and the
cases left untested.

Source lineage: MengTo/skills (MIT) `game-development/pixel-game` and
`game-development/game-bosses` at `b94a46da91b50358f961db38ad27c37ac10beb69`,
adapted as methods and starting values; no starter code or assets copied.
