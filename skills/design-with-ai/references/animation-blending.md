# Blend or search KinemIQ locomotion

Use a fresh [KinemIQ v1.0 mannequin](https://github.com/Kinemiq/free-game-animations/releases/tag/v1.0)
and the three matching GLBs below. The pack is CC0. Check rights separately for replacements.
This adapter assumes that rig, metre units, a fixed root bone, forward +Z
and a flat floor. Choose one writer for the base pose and one for world travel.

- Use [Animouse](https://github.com/jango-git/animouse/tree/d71f92781ba006b0387e61686f9f063901bb42a7)
  for a speed curve with exact steering. The blend tree synchronizes the
  walk and jog cycles. Idle runs independently. Ramp speed across changes.
- Use [Hackbuild Motion Match](https://github.com/hackbuild/hackbuild-motion/tree/f101350dbe3a3484b5f44b092cbcef99fbbdb3c1/packages/motion-match)
  for pose selection along a desired trajectory. This needs local WASM SIMD.
  It may lag a turn or stop. Reserve braking distance and check the actual
  endpoint against door clearance before transferring ownership.
- Prefer [procedural gait](procedural-locomotion.md) for slopes and foot
  planting. Both clip routes can slide. Use [Godot motion](godot-motion.md)
  for a Godot project.

## Run one controller

For a fixed step or climb [plan the traversal](character-traversal.md) before leaving the last supported stance. Suspend the gait mixer while the accepted take owns the pose.

In a trusted isolated ES module project put [animation-controller.mjs](../scripts/animation-controller.mjs)
under scripts and [the fixture](../tests/verify-animation-controller.mjs)
under tests. Both packages are MIT. Pin executable JS and WASM and review the
lockfile. The matcher loads its bundled core. Use only cleared local assets.
The two dynamic imports still need to resolve when bundling.

~~~sh
npm install --ignore-scripts --save-exact three@0.187.0 animouse@0.10.0 @hackbuild/motion-match@0.1.3
node tests/verify-animation-controller.mjs kin
~~~

Pass the extracted pack root as kin. With GLTFLoader take animations[0]
from GLB/Idle_relaxed.glb, GLB/Walk_forwards.glb and GLB/Run_jog_forwards.glb.
Start the actor and its travel group at identity. Finish loading before ticking.

~~~js
import { animationController, waveLayer } from './scripts/animation-controller.mjs'

travel.add(actor)
const base = await animationController(actor, [idle, walk, jog], 'match')
const wave = waveLayer(actor)

function fixedTick(frame, speed, turnRate, weight) {
  wave.restore()
  const p = base.tick(speed, turnRate)
  travel.position.set(p.x, 0, p.z)
  travel.rotation.y = p.yaw
  wave.apply(frame / 60, weight)
}
~~~

Set mode to 'blend' for Animouse. Run exactly once per 1/60 s step. The
machine advances its own mixer. Use metres per second from zero through
base.speeds[2] and radians per second within ±π/4. Use a wave weight in
[0, 1]. Restore any subsequent IK edits in reverse order before the next
tick. For physics, apply consecutive differences to an authoritative mover
and reconcile blocked travel before writing the visual pose. Keep visual
offsets away from collision decisions. Restore the layer and call
base.dispose() on teardown. Start a fresh rig for replay.

## Check the pose

The adapter subtracts linear pelvis travel from cloned tracks. Matching
samples the actual 66 local rotations, root-relative hips and two toe
markers at 60 Hz. The database holds idle plus straight and both curved
paths derived from each forward gait. Turns reuse straight poses. It has
no authored pivot, backward stride or stopping clip. Contact flags use a
4.5 cm toe-height heuristic. Treat them as hints.

Test both turns, the wave during a jog, braking, [grip](procedural-locomotion.md)
and replay. Measure wrapper displacement, pelvis position and horizontal
toe movement during low stance separately. Compare against a known walk.
Inspect lifts and pivots. A stationary wrapper alone cannot prove foot lock.
For another camera [bake one take](../../video-production/references/character-performance.md)
after all layers and replay it without the live controller.

On a provisioned Windows host, use the actor project under
$HOME/AppData/Local/AgentHub/design-tools/performance. Check the helper
and test copies against the active skill and pass ../../field/actor/kin.
