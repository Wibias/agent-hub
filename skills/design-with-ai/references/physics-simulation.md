# Interactive rigid bodies

Use when contact must change a result, e.g. a held object tumbles after release.
Keep authored button motion on the existing UI route. Stage
[physics-simulation.mjs](../scripts/physics-simulation.mjs) beside the project's
Three.js. The Windows study used the [deterministic compat package](https://github.com/dimforge/rapier/tree/master/bindings/typescript)
0.21.0 (Apache-2.0). Pin the reviewed package in the project lock. The embedded
WASM adds substantial transfer and executes local code. Load on demand, avoid
remote imports, check CSP and dispose on unmount including late async resolution.

## One clock and one owner per transform

Use metres, seconds, +Y up, an identity scene root and stable insertion order.
Choose simple colliders from the actual contact surfaces. Match centre of mass,
mass ratio, friction and restitution before adding detail. Enable CCD for fast
projectiles. Measure penetration at contact and sweep the full travel as in
[scene construction](scene-construction.md#fit-and-motion).

~~~js
import { simulation, replay } from './physics-simulation.mjs'
const sim = await simulation(120)
const { RigidBodyDesc: body, ColliderDesc: shape } = sim.RAPIER
try {
  sim.add('table', body.fixed().setTranslation(0, -.05, 0), shape.cuboid(2, .05, 1))
  sim.add('ball', body.dynamic().setTranslation(0, .1, 0).setCcdEnabled(true), shape.ball(.1))
  const take = sim.record(72, 24, tick => {
    if (tick === 0) sim.grip('ball', target(0), measuredGrip(0), .005)
    if (tick < 120) sim.move('ball', target(tick + 1))
    if (tick === 120) sim.release('ball', {x: 1, y: 0, z: 0})
  })
  replay(take, 36, { ball: ballMesh })
} finally { sim.dispose() }
~~~

Supply target and measuredGrip from [the hand solve](character-interaction.md)
as world xyz at the body origin. Offset the palm to the grip anchor. Reject
unreachable or obstructed targets before moving. This is a translation-only
kinematic hold and can push through walls. For a rotating two-way grip, use a
separate kinematic hand proxy and a removable fixed joint. Release after the
last held step, specifying launch velocity or inheriting the last linear velocity.
For live input use a bounded fixed-step accumulator and sim.step(), sample the
display pose without feeding interpolation back into physics. Pause on hidden
tabs. Never drive positions concurrently from React, Motion and physics.

## Articulations

For a pendulum or shoulder create a joint with
`sim.world.createImpulseJoint(sim.RAPIER.JointData.spherical(localA, localB), parentBody, childBody, true)`.
The two local anchors must coincide in world space at rest. For a door or knee
use a revolute joint on a normalized local axis and set anatomical limits in
radians. Build ragdoll proxies per segment, disable adjacent self-contact, save
bone-to-body rest offsets, then recover parent-relative bone transforms from
the simulated world poses. Review drift, tunneling and constraint error under
load. A single joint test does not qualify a full ragdoll.

Repeat identical timestamped inputs on fresh worlds. Compare every recorded
pose, release velocity, collision outcome and the rest state. For film hand
the reviewed take to video-production, preserving tick zero and the frame rate.

For a fixed-step controller sharing a blocked entrance with NPCs use [gameplay orchestration](gameplay-orchestration.md).
