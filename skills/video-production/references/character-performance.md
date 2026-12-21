# Bake and replay a Three.js performance

For a [validated jump or climb](../../design-with-ai/references/character-traversal.md), reload the take on its matching rig. Seek the same 60 Hz samples for both cameras. Check entry and exit, support, brace and contact release. Keep the saved action independent of the live controller.

For a [blend tree or motion search](../../design-with-ai/references/animation-blending.md), bake at 60 Hz. Restore layers, tick the base, apply accepted travel, then wave, solve grips and update the prop. Include the travel group, every driven bone and the prop. Stop the live writers before replay. For 30 fps sample the same saved clip at frame / 30 for both cameras. Check the turn, contact and final hold from each view.

For a linear shot from an interactive rig, agree on the action beats, scene units, frame rate, rest pose, cue timing and ownership of the prop. Reuse an approved rig and any [walk and grip controls](../../design-with-ai/references/procedural-locomotion.md) in a local Three.js scene. For footage-driven movement use the matching capture route. For alternate body proportions [retarget](animation-retargeting.md) and check contacts again.

## Make the take seekable

[The recorder](../scripts/bake-character-performance.mjs) samples local position and rotation synchronously. Finish all asset loading first. Assign stable, unique binding names across the whole mixer root, including both skeletons and the prop. Include every animated ancestor. Preserve parentage, scale and static ancestors. Morph weights, scale animation, physics caches, audio and cuts need separate tracks. Keep a prop under a stable parent when its owner changes.

~~~js
const clip = bakePerformance({
  name: 'Relay', nodes, fps: 30, frames: 360,
  evaluate(frame, seconds) {
    // At sample zero present the initialized pose. Advance only between samples.
    if (frame) { tick(1 / 60); tick(1 / 60) }
    applyHandles(seconds)
    scene.updateMatrixWorld(true)
  }
})
const mixer = new THREE.AnimationMixer(scene)
const action = mixer.clipAction(clip).setLoop(THREE.LoopOnce, 1)
action.clampWhenFinished = true
action.play()
~~~

Record in ascending order, with a fixed seed, timestep and cue schedule. The last displayed sample occurs at (frames − 1) / fps. The clip lasts frames / fps. Split longer takes before one million node samples. Stop live writers before playing back. Parse a saved Three.js AnimationClip with the same rig. Seek with mixer.setTime(frame / fps), update world matrices and compare world anchors in shuffled order against the original. Check first and last samples and cuts explicitly. Replay from a fresh action after a clamped ending.

## Exercise a transfer

Copy both sibling skill trees under a common project with the reviewed [runtime dependencies](../../design-with-ai/references/procedural-locomotion.md). From the video-production copy run the following with the explicit path to the v1.0 mannequin.

~~~sh
node --test tests/bake-character-performance.test.mjs
node tests/verify-character-performance.mjs ../design-with-ai/kin/KinemIQ_Mannequin.glb
~~~

The synthetic 12 s study uses two weighted mannequins, one scaled to 96%, and a prescribed case path. The sender walks, jogs, stops, grips, lifts, releases and turns away. The receiver closes around the second handle. The 30 fps overlap covers frames 244 and 245. The test samples stance, finger rotation, marker error, distance from skinned vertices to the bar axes, case interior and reverse playback. Its absolute thresholds and dimensions belong to this setup. Vertex sampling does not prove continuous collision or clearance around the supports.

## Deliver locally

Render the saved animation at each output time with the approved camera and light. Wait for textures and environment before frame zero. When using streamed scenery, check [environment shots](environment-shots.md). For a silent technical review starting at 000.jpg in a fresh directory, the Windows probe used local FFmpeg with libx264.

~~~sh
ffmpeg -v error -framerate 30 -i out/%03d.jpg -c:v libx264 -pix_fmt yuv420p -crf 16 -movflags +faststart -n out/relay.mp4
ffprobe -v error -count_frames -select_streams v -show_entries stream=codec_name,width,height,avg_frame_rate,nb_read_frames,duration -of json out/relay.mp4
~~~

Confirm 360 decoded frames, 30 fps and 12 s for this study. Inspect the encoded take at approach, lift, both hands on, release, retreat and any edit boundaries. Finish and verify production audio and timing in the receiving edit. The silent study covers the motion and encoding path only.

On a provisioned Windows host compare the fixture and helper copies with the active skills first. From `$HOME/AppData/Local/AgentHub/design-tools/field/actor`, run `node video-production/tests/verify-character-performance.mjs kin/KinemIQ_Mannequin.glb` to exercise the weighted pair using the local packages.
