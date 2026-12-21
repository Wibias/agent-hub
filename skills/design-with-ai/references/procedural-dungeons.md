# Procedural dungeons and replayable floors

Use when a game generates or repairs seeded underground floors, caves, crypts or
other room-and-corridor levels, or when a generated floor has blocked paths, bad
spawns, missing loops or rooms the camera hides. For outdoor terrain use
[procedural worlds](procedural-worlds.md); for hand-authored Tiled maps use
[tilesets and levels](tilesets-and-levels.md); for the fight inside a room use
[game feel](game-feel.md).

Start with the trip the player should remember: for example, cross a river, see
a reward on the far bank, and return by a different bridge. Build those choices
into the room connections before drawing any shore.

## Give each floor a stable identity

- Derive the layout from an identity such as theme, seed, entrance and depth.
  Use separate random streams for the plan, the carving and the decoration, so
  adding a cosmetic cut never moves the stairs. Do not truncate depth or seed to
  a narrow integer type that makes different floors collide.
- Save the identity together with the remaining settings, a generator version
  and edits keyed by stable IDs. When the generator changes, compare known saved
  floors and keep or migrate their edits explicitly: an opened chest stays open.

## Plan the route before the geometry

1. Place both stairs, at least one meaningful loop and a reward branch. Name
   rooms by their use. On a small floor, still offer a choice.
2. A simple loop: at a bend through rooms A, B and C, add the missing corner
   `D = A + C − B` in planning-grid coordinates and join A–D–C.
3. Grow into empty neighbouring slots. Low branching extends the newest tip;
   high branching adds spurs to rooms that already have two exits. Protect the
   last dead end on larger floors so it can hold a reward.
4. A recognisable shape (a nave through a crossing, rings around a shaft) can
   start from its axis or its sectors instead of a walk; the plan should read
   before any prop is placed.

## Carve in a fixed order

Use one grid as the collision truth, for example 0 rock, 3 pit or water,
2 bridge, 1 floor, where 1 and 2 are walkable.

1. Fill with rock and reserve solid piers.
2. Draw water, moats and shafts.
3. Cut corridors; where one crosses water, write a bridge, and keep a bridge when
   another path overlaps it.
4. Carve dry room interiors over the banks.

Keep the sampled centreline of every passage. Transform tiles, rooms, stairs
and passage points together, and convert grid indices to world cell centres
exactly once.

## Prove the floor is playable

Check in this order and keep the first failing seed and cell as a regression:

1. **Room graph**: every link has two distinct endpoints, rooms do not overlap,
   all rooms are reachable, and `links − rooms + 1` gives at least one cycle.
2. **Cells**: a four-way flood fill from one stair reaches every walkable cell,
   and the route to the other stair is long enough for the intended traversal.
3. **Body clearance**: shrink the walkable mask by the actor's clearance (for a
   one-metre grid, keep a cell only when its 3 × 3 neighbourhood is walkable),
   flood again, and require every room centre, every passage sample and both
   ends of every bridge to survive. A clear path to the exit alone misses a
   pinched second bridge.

Run a seed sweep in tests and add deliberate damage cases: a removed bridge
tile, an overlapping room, corrupt route data.

## Place fights, rewards and props

Reserve stair landings, doorways, patrol lanes, approaches to rewards and
sentry sight lines first. Score boss rooms after ordinary enemies: enough dry
space to turn and recover, distance from both stairs, and room for escorts.
Test the full footprint of every placement, including scattered pieces, and
keep dressing in a separate list so decoration never creates a second reward.

## Keep the camera honest

Derive floor, walls, water, cutaways, minimap and editor from the accepted grid.
For an orthographic camera with direction `c` and a protected height `h`, a wall
point `p` hides play when `t = (p.y − h) / c.y` is positive and the floor under
`(p.x − t·c.x, p.z − t·c.z)` is walkable; then lower, split or fade that wall.
Sample wide faces as well as vertices, include bridges, and repeat per camera
angle; use camera rays for a perspective camera.

## Verify

Replay the same floor in the editor, in play and after reload, and compare IDs,
actor positions and framing. Measure generation time, geometry and visibility on
the largest supported floor. Hand off the seed and settings, an annotated plan,
before and after views from the same camera, the failing path and the seed-sweep
result, and name any untested movement types or save migrations.

Source lineage: MengTo/skills (MIT) `game-development/procedural-dungeons` at
`b94a46da91b50358f961db38ad27c37ac10beb69`, adapted as methods; no generator,
scripts or assets copied.
