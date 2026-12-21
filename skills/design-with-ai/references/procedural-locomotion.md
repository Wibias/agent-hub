# Walking, stopping and grasping in Three.js

Use this route for an interactive skinned actor. For a fixed performance, hand the approved rig and cues to [video-production](../../video-production/references/character-performance.md). A baked gameplay clip, a gait controller and an IK layer each write transforms. Give each joint one base writer on a given tick.

## Choose a base

- For an authored idle, jump, lift or walk, start with the reviewed [KinemIQ v1.0 GLB pack](https://github.com/Kinemiq/free-game-animations/releases/tag/v1.0). Load the mannequin once per independent skeleton. Use GLTFLoader, bind the chosen animation with AnimationMixer, set the loop policy, and check root travel and floor contact. The 35 clips share this mannequin's 66 bones. Retarget other skeletons and verify their bind pose separately.
- For a bank of forward clips or a wave over a run, use [animation blending](animation-blending.md).
- For changing speed, direction or ground, start with a fresh mannequin. The supplied GLB opens in an idle pose. [kinematicWalker](../scripts/character-locomotion.mjs) validates the named chains, calls pose() on the skins to restore bind and checks controller warnings. Use metres, positive uniform scale, a Y-up world and explicit raycastable ground meshes. Update moving ground matrices first. Pass the same seed on reset.

~~~js
const walker = kinematicWalker(model, [floor, ramp], 11)
walker.targetSpeed = 1.25
// In the fixed-step simulation, once per tick
walker.update(1 / 60)
// On teardown
walker.dispose()
~~~

Feed reachable waypoints from [navigation](navigation-and-crowds.md) to a steering layer. Stop on a partial route before the obstacle. Choose one root-motion owner and compare actual clearance to agent radius. Rebuild the controller on reset. Check a walk, jog, stop, turn and ramp. Measure stance drift in the support frame with a calibrated sole or toe near its contact height. The controller can already report PLANTED while the forefoot descends. Inspect heel roll, penetration and floating separately.

## Add a grasp

Start with [contact and reach](character-interaction.md). For an explicit elbow pole and a closed hand, await [makeGrip](../scripts/contact-lock.mjs) once per arm. Pass direct upper, lower and hand bones, side ('left' or 'right'), a nonzero world pole direction, and a marker parented to the hand. Provide three consecutive phalanges for each of thumb, index, middle, ring and little. Translate the mannequin mapping's pinky key to little.

1. Calibrate marker.position in the wrist's local coordinates against the deformed, closed hand. Choose a world wrist quaternion and a separate world handle point. Restore the unconstrained pose each tick, apply base motion and save the pre-IK rotations for the next tick.
2. Call `grip(handlePoint, wristQuaternion, weight, curl, tolerance)` after the base pose. Ramp the reach weight to one before closing fingers. The result reports the measured marker gap in scene units. Require reached, appropriate curl and visible skin clearance before attachment. An out-of-range or blended solve must leave ownership unchanged.
3. For a handover use one prop transform and independent markers per handle. Require overlap at the exchange. Open and release the first hand while the second maintains contact. Check the prop before, during and after the transfer. Replan missed reaches and watch for elbow flips, forearm clipping and drift.

## Run the optional fixture

Work in an isolated project with copies of the skill's scripts and tests. The Node modules must resolve from the copied files. Use Node 24, Three.js 0.187.0 and @hackbuild/ik 0.1.4. The solver loads packaged WebAssembly. Review code and host WASM policy before running. No model weights or service are involved.

[Three Procedural Locomotion](https://github.com/PabloMesquida/three-procedural-locomotion/tree/3441e5992828c29202f50d1a1250cf4830b1df32) is a private source package. In a fresh local project stage the pinned source as an immediate child named locomotion. Use a reviewed source checkout without a prebuilt dist. Compile explicitly before installing the local package. Do not copy upstream example characters into a product.

~~~sh
npm install --ignore-scripts --save-exact three@0.187.0 @hackbuild/ik@0.1.4 typescript@6.0.2 @types/three@0.186.0
node node_modules/typescript/bin/tsc -p locomotion/tsconfig.lib.json
npm install --ignore-scripts --install-links ./locomotion
node tests/verify-kinemiq.mjs kin
~~~

Extract the pinned CC0 GLB archive as kin first. Keep its README. The probe samples all 35 clips on the actual skin's skeleton, repeats a seek, checks uphill travel, and rejects broken rigs and a missed reach. It uses neutral materials. Inspect the intended mesh, materials and animation in the receiving application. See [the provenance record](../UPSTREAM.md) for hashes.

## Provisioned Windows runtime

When available, use the reviewed project under `$HOME/AppData/Local/AgentHub/design-tools/field/actor`. It holds kin, dependencies and the two sibling fixture directories. From its root run `node design-with-ai/tests/verify-kinemiq.mjs kin`. Compare the staged scripts and tests with the active skills before reuse. Stage updated copies in a private project when they differ.

When [gameplay](gameplay-orchestration.md) drives the root, remove clip travel and blend gait from the measured controller speed.
