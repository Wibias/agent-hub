# Bind an original mesh from a skinned proxy

Use this when the original must keep its topology, UVs, material assignments
and relative morphs. Start with a trusted, disposable local .blend in Object
mode. Use Blender 5.3.1 with the bundled glTF exporter (tested on Windows x64,
CPU). The native path needs no extra packages.

1. Align proxy, armature and original in **world rest space**. Check units,
   axes, handedness, landmarks and the gap at each joint. The helper uses
   world transforms and never guesses scale, orientation or correspondence.
2. Use a static root armature in Pose Position with all poses reset. The proxy
   needs one linear Armature modifier, positive deform weights everywhere and
   no envelopes or modifier mask. Use neutral relative shape keys. Prepare a
   visible, unparented original without animation, constraints, modifiers or
   existing deform groups. Apply mirrored transforms and fix face winding on
   working copies. Keep the rig selectable. Pack required resources.
3. In PowerShell set `$b` to Blender and `$script` to the skill's
   `scripts/transfer-skin-weights.py`. Supply exact object names and a fresh
   output directory. Set the distance in Blender world units from the measured
   clearance. The example uses a synthetic test scale.

```powershell
& $b -b --factory-startup --disable-autoexec bend.blend --python-exit-code 1 -P $script -- Proxy Original final-bend-native --max-distance 0.07
if ($LASTEXITCODE) { throw "Discard incomplete output and inspect Blender's log" }
```

[Blender Data Transfer](https://docs.blender.org/manual/en/latest/modeling/modifiers/modify/data_transfer.html)
interpolates the nearest face on world-space copies. Only deform groups enter
the transfer. The helper keeps up to four strongest positive weights per
vertex, normalizes them and binds an independent copy to the existing rig.
Inspect the printed maximum gap and count of trimmed vertices. Isolate the
selected copy in `review.blend` because both inputs remain in the scene.
`skin.glb` exports the copy and skeleton without motion clips.

## Close layers

Nearest faces can belong to a different limb. The native guard rejects
opposing or undefined normals. Same-facing layers can still pass. Prefer
`--source-island 0` when vertex 0 belongs to the intended disconnected donor
surface. Substitute its actual zero-based vertex index. Split connected problem
regions manually if needed.

For overlapping surfaces with opposite normals, an optional alternative is
`--robust-zip robust.zip`. Use only the reviewed
[Robust Weight Transfer v1.2.0 ZIP](https://github.com/sentfromspacevr/robust-weight-transfer/releases/download/v1.2.0/robust-weight-transfer-v1.2.0.zip)
with SHA-256 `e11a037c54ffd0701fb2080c4cdacb4d25f8fce1f9a1df9f3fdb5ed1653fe4bc`.
This executes third-party Python and a native DLL. Use a fresh trusted
background process. The script checks the pin, extracts into the output's
`runtime` folder, registers the add-on for the call and unregisters it.
Keep that directory private and disposable. Review GPL and bundled notices
before redistribution. Surface inpainting needs reliable anchors. In the
two-layer trial it recovered all 625 vertices without manual island selection.

## Acceptance

Reopen the copy and compare topology, UV corners, material slots, masks and
shape deltas with the original. Reimport the GLB in a clean scene. Check
rest positions, seams, normalized weights, two opposite bends and each morph.
GLB triangulation and attribute splits can increase vertex counts. Inspect
the receiving viewer for clipping, weight leaks, shader differences and
silhouette loss. Stop on mismatch. These tests establish no anatomical fit,
collision clearance, motion quality or arbitrary shader fidelity.
