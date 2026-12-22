# Interactive bone contact

Use for an already skinned Three.js character reaching for a moving prop
or adjusting a planted foot. For authored linear shots use video-production.
Stage scripts/character-ik.mjs in the approved application or an isolated
study with the project's Three.js. It uses the bundled CCDIKSolver.

Inspect the skeleton by name and rest pose. Resolve unique indices from
mesh.skeleton.bones. Use an independent target bone outside the driven
chain and a real contact point at the hand or sole. List the nearest parent
first. Pick per-axis local limits in radians from the rig. The caller owns
reach planning, pole choice, collision and grip rotation.

~~~js
import { contactChain } from './character-ik.mjs'
const solve = contactChain(mesh, goal, wrist, [
  { index: elbow, rotationMin: lower, rotationMax: upper },
  { index: shoulder }
])
// After the animation mixer updates on each frame
const { gap, reached } = solve(handleWorldPosition, tolerance)
~~~

Use scene units for both the target and tolerance. Auto-updating bone
transforms must be enabled. Check the measured gap during approach, hold
and release. Where reach fails, reposition the character or release the
constraint. Do not attach the prop on a failed solve. Inspect the deformed
skin and finger clearance. For feet, raycast the evaluated surface, hold
the anchor during stance, release at toe-off and check for sliding.

For a grip that turns into a throw or drop, hand the measured anchor to
[interactive physics](physics-simulation.md). Check the transfer at full speed.

For changing gait, a directed elbow, finger closure or a transfer between two actors, use [walking and grasping](procedural-locomotion.md).

## Replay a baked hold

For a fixed interval on a moving support, prepare the rig-specific
[source and fitted take](../../video-production/references/full-body-contacts.md)
offline. Use the same rigid, unit-scale hierarchy with unique bone names
and a stationary parent above the sampled root. Keep the platform on the
same clock. Supply the original ordered JSON and checked output to
[contact-clip.mjs](../scripts/contact-clip.mjs) beside the project's Three.js.

~~~js
import { AnimationMixer, LoopOnce } from 'three'
import { contactClip } from './scripts/contact-clip.mjs'
const clip = contactClip(actor, source, fit)
const mixer = new AnimationMixer(actor)
const action = mixer.clipAction(clip).setLoop(LoopOnce, 1)
action.clampWhenFinished = true
action.play()
mixer.setTime(frameIndex / source.fps)
~~~

The adapter checks the supplied anchors at source times, converts root
world transforms to parent space and binds local tracks by UUID. Use this
instance only. Stop competing tracks on these bones, preserve other channels
and check seams when handing control back. Refit after a rig, world path or
timing change. For unpredictable motion use live IK. Python stays offline.

Recheck the sampled and interpolated skin for relative stance velocity,
floor penetration, wrist error, rail clearance and edge stretch. The Windows
trial used Three.js 0.187.0 and two proportions of the traversal fixture.
Run `node --test tests/contact-clip.test.mjs` with the adapter under scripts
in an isolated Three.js project to check a rotated parent and stale goals.
