# Transfer a local gait between skinned GLBs

For a VRM 1.0 character with VRMA motion, follow the shared
[humanoid gesture route](../../design-with-ai/references/vrm-bridge.md)
and review the retargeted motion in the film camera. Preserve the final
edit's clock and renderer.

Use for an existing owned clip or a procedural source gait and a second
character. Start with [reviewed assets](../../design-with-ai/references/character-creation.md).
Keep both bind poses, source action, units, forward direction and fps.
Record the Three revision. Inspect the real skeleton after GLTFLoader
normalizes names. Reject ambiguous mappings, missing load-bearing joints,
nonuniform scale and unaccounted parent transforms.

## Sample, transfer and bake

For aligned, identity-world skinned meshes, map each target bone name to
its source name. Measure the hip-height ratio above the same floor. For
each pair store the inverse source world rest quaternion multiplied by
the target world rest quaternion as a rotation Matrix4 in localOffsets.
The following loop assumes the mixer runs once and holds its final pose.

~~~js
import { retarget } from 'three/addons/utils/SkeletonUtils.js'
for (let i = 0; i < frames; ++i) {
  mixer.setTime(i / fps)
  sourceScene.updateMatrixWorld(true)
  retarget(targetMesh, sourceMesh, {
    names, hip: sourceHip.name, scale: hipRatio,
    localOffsets, preserveBonePositions: true
  })
  targetScene.updateMatrixWorld(true)
}
~~~

Do not transfer source limb translations onto a differently sized skeleton.
Test rest-to-rest first. Preserve the target segment lengths and knee plane,
solve reachable ankle height with two-link IK, restore foot orientation and
compensate hip travel against the stance anchor. Check both feet at swaps.
Bake local quaternions and hip translation at i/fps. Restore bind transforms
before exporting with the clip. Reload the delivered GLB and evaluate every
sample including the last. A 180-sample 30 fps sequence holds its last
sample at 179/30 seconds through the end of the six-second video.

## Measure the delivered skin

Use the reloaded mesh's getVertexPosition and matrixWorld after mixer and
world updates. Identify stable sole vertex sets in bind space. Record the
selection, counts and units. For each frame compare each stance vertex
against its own world position at plant onset. Inspect both foot trajectories
for handoff slips. For each nondegenerate triangle edge compare posed length
to bind length. Record any length cutoff and inspect extreme locations.
Use a JSON array with one object per frame.

| Key | Measurement |
|---|---|
| i, side | Zero-based frame and designated support side (0 left, 1 right) |
| drift | Largest horizontal stance displacement in metres |
| floor, swing | Lowest signed sole height in metres on support and opposite feet |
| min, p99, max | Minimum, 99th percentile and maximum posed/rest edge ratios |

Choose limits for the shot. Example diagnostic bounds only, with $motion
pointing to the video-production character-motion.py script.

~~~powershell
python -I -B $motion samples.json --audit-retarget --frames 180 --fps 30 --set '{"drift":0.004,"floor":0.001,"clearance":0.04,"min":0.5,"max":1.5}'
if ($LASTEXITCODE) { throw "Inspect retarget samples and failed bounds ($LASTEXITCODE)" }
~~~

The checker consumes supplied measurements and requires some swing clearance
on both sides. Inspect every stride separately for timing, knee flips,
penetration, skin folds and clothing collisions. Revise weights or motion
when deformation fails. A proxy film demonstrates motion only. Review
[the decoded take](blender-character-motion.md#deliver-frames) independently.

If only a few edges fail, locate their endpoints on the source. On a working
copy try shorter strides and a smaller arm swing, then smooth weights across
connected neighbours with inverse-distance weighting. Keep the four largest
influences per vertex for this export and normalize. Check seams, finger and
face detail before accepting smoothing. Re-export and repeat the same tests
on both skins without widening bounds. Keep the source rig and failed report.

To record an approved procedural gait and prop interaction for a seekable Three.js shot, follow [character performance](character-performance.md).

For a baked UAL GLB, run [motion cleanup](motion-cleanup.md) before and after transfer. Review contacts on the receiving skin.

For simultaneous holds on a sampled rig, [fit the whole tree](full-body-contacts.md) after mapping the clip. Verify the receiving skin again.
