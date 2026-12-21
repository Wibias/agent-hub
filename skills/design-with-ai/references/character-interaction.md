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
