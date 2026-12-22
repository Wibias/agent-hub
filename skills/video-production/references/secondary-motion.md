# Inspect secondary motion on a saved Blender take

Work on a trusted isolated Blender copy. Use metre units, stable triangulation
and one active cloth modifier on the garment. Bind the pinned band to the rig
before Cloth, set a nonempty weighted pin group, enable cloth collision and
add Collision to the evaluated body. Start with a gap. Match the cache start
to the scene start and cover the entire range. Clear stale caches in the copy.
Check fast hand and leg motion and self contact with subframes.

~~~powershell
& $blender -b --factory-startup --disable-autoexec --python-exit-code 1 jacket.blend -P "$video/scripts/bake-secondary-motion.py" -- Body Coat motion.npz
~~~

The [extractor](../scripts/bake-secondary-motion.py) evaluates frames in order
and writes a new numeric sample archive. This is a geometry snapshot, not
a persistent Blender physics cache. Keep render and viewport modifiers
consistent. Use the same approved cache for delivery. Verify pin movement,
fabric movement relative to the body, folding and the final rendered shot.

Run [swept contact](../../design-with-ai/references/character-deformation.md)
on the archive. It contains vertices and faces for both meshes, body_count
for the vertex split, and start for frame conversion. Compare each collider
that matters. A torso test says nothing about other limbs. Rerender affected
shots with handles and recheck transitions in the [edit](shot-management.md).
