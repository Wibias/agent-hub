# Compare an original character in Three and Godot

For embedded textures and separate skinned parts use the [textured profile](textured-actor.md). The following instructions cover the single-mesh control.

Keep one folder per character with a trusted Blender source, a self-contained untextured GLB and a copy of [the manifest](actor.example.json). Record ownership and the approved GLB SHA-256. Only update the pin after reviewing a new export. Use a disposable working directory outside engine projects. The sample scripts overwrite their named outputs.

Tested on Windows x64 with Blender 5.3.1, Node 24.22.1 and Godot 4.8 stable console. Use a disposable AgentHub checkout or preserve skills/design-with-ai and lib/spawn.mjs from the same revision. Install beside the skill scripts and run the commands below from skills/design-with-ai. Set $blender and $godot to the executable paths. Run in PowerShell from that root.

~~~powershell
npm install --prefix . --ignore-scripts --no-audit --no-fund three@0.188.0 gltf-validator@2.0.0-dev.3.10
& $blender -b --factory-startup --python-exit-code 1 -P scripts/make-actor.py
& $blender -b --factory-startup actor.blend --python-exit-code 1 -P scripts/render-actor.py
Copy-Item references/actor.example.json actor.json
Get-FileHash actor.glb
node tests/actor-validator.mjs actor.glb
node tests/actor-check.test.mjs
node scripts/compare-actor.mjs actor.json $godot
node scripts/compare-actor.mjs actor.json $godot .
~~~

Stop on a nonzero exit. The last command requires a display and writes pod-0.png through pod-2.png. Check each against source-1.png, source-13.png and source-25.png. Expect upright, left tilt with extended ears, then right tilt with partly retracted ears. Lighting differs. Distinct hashes alone cannot establish motion.

Each sample holds seconds, local Z radians and morph weight. Use increasing times with visually distinct poses. Pod retains the frame-one offset at 24 fps. Godot samples at 24 Hz, converts importer meshes under the skeleton and draws a dedicated viewport. Three uses GLTFLoader and AnimationMixer in Node. Compare both engines to the authored values and each other within 0.0001 per component, allowing quaternion sign reversal. Output rows contain time, quaternion XYZW and weight. Linear material values are RGBA, roughness and metallic for one named surface.

Scope is one skeleton, one mesh with shared morphs, identity bone rest rotation and one named clip. This checks sampled channels and material factors. It does not certify full vertex or pixel parity. Inspect validator warnings. Pod has a non-root skinned mesh under an identity parent. Keep that parent static. Tests truncate a real GLB and inject bad manifest fields and sample values.

Use versioned folders with a unique id, source revision, unit scale, rig and contact notes, and separate rights for each clip, garment and texture. The example hash is specific to one export. Verify the bytes and set your own lowercase SHA-256 before comparison. Treat every manifest as a test for a single clip and named channels. Use additional manifests for additional poses. The single-mesh profile rejects textured assets and multiple meshes. Check clothing, contacts and world-space scale separately on the production character.

[The Khronos validator](https://github.com/KhronosGroup/glTF-Validator) uses Apache-2.0. Only run trusted Blender scripts and Godot binaries in a private local workspace. Use an empty image output directory. For optional FBX targets, export directly from the source armature with baked animation and no added leaf bones. Verify that the imported clip uses the same skeleton, and inspect morph names and duration. Static mesh import alone fails this check. Do not infer Unity or Unreal parity from the GLB results.
