# Check evaluated joint frames and swept contact

Work in private copies with trusted inputs. Keep the same source hash, units,
frame rate, action and joint inventory. Use [FBX sampling](fbx-comparison.md)
for independent local travel and morph weights. Those magnitudes lose direction.

## Compare an entire skeleton

For unscaled right-handed bone frames, export every evaluated pose with
[world-bones.py](../scripts/world-bones.py) in a fresh Blender process:

~~~powershell
& $blender -b --factory-startup --disable-autoexec --python-exit-code 1 pose.blend -P "$dwa/scripts/world-bones.py" -- Armature Base bones.json
~~~

Name the armature and root explicitly. Match the action range to the scene
range before export. The Windows control used FBX anim_offset=0 to place
the 24 fps action on 1..25, then glTF scene export with export_frame_range,
export_force_sampling and export_anim_slide_to_zero enabled. Inspect your
actual key ranges first. Do not shift observed samples to make errors disappear.

Reload the GLB with the project's GLTFLoader. On a disposable scene, use
[sampleSkeleton](../scripts/world-bones.mjs) with the selected bone clip:

~~~js
const candidate = sampleSkeleton(THREE, gltf.scene, clip, 'Base', reference.map(r => r.t))
~~~

Write the returned array to three.json. For Unity use the same disposable
[FBX setup](fbx-comparison.md), calling FbxSamples.World instead of Run.
It creates world.csv in the parent directory and reflects Unity X for
a right-handed Y-up comparison. Check the bind frame and an asymmetric
motion before accepting that convention on a new asset. Export matching
skin bones only. Different joint axes need an independently approved mapping.

~~~powershell
python scripts/cross-engine-motion.py bones.json three.json --joints-only --tolerance .001 --degrees .1
python scripts/cross-engine-motion.py bones.json world.csv --joints-only --unity-root Base --tolerance .001 --degrees .1
~~~

These example limits measure metres and angular separation of world
orientations. Quaternion sign aliases represent the same pose. Joint mode
requires positions and rotations for every joint, NumPy and no Coal.
Use [stance mode](textured-actor.md) separately for ground contact.
Exit 2 marks review, other errors invalidate comparison. Check the character
in motion too. Joints cannot prove the skinned silhouette or material response.

## Check motion between frames

In a private Windows CPython 3.11 x64 environment use
`pip install ipctk==1.6.2`. [IPC Toolkit](https://github.com/ipc-sim/ipc-toolkit)
is MIT. Review [filib LGPL linkage](https://ipctk.xyz/about/dependencies.html)
before redistributing native binaries. Use trusted wheels, never bundle them.

Run `python scripts/continuous-contact.py motion.npz` on evaluated triangles.
Use finite vertices [T,V,3] in common world metres and integer faces [F,3].
Concatenate the surfaces and offset the second index buffer. Preserve
connectivity, vertex order and separated starting geometry. For cloth see
[secondary motion](../../video-production/references/secondary-motion.md).

The [checker](../scripts/continuous-contact.py) tests self and mutual contact.
Exit 2 reports the first suspect pair of zero-based sample indices. Add the
starting frame to locate it in Blender. Inspect that interval with subframes,
fix the first contact and repeat. Dense meshes can consume substantial RAM.
Linear vertex trajectories may miss curved motion. Deliberate contact may flag.
No clearance margin, solver correction, pair identity or skin thickness is
inferred. Also measure [sampled clearance](asset-variants.md).
