# Textured character comparison

Use this profile after the [single-mesh check](actor-comparison.md) when a character has separate skinned parts. Start in a fresh disposable checkout at skills/design-with-ai with the shared lib/spawn.mjs in its original relative location. Use trusted local files only. npm packages, esbuild, Blender Python and Godot execute code. Do not import unknown assets in an open project. Use a separate directory for each run.

## Reproduce the walking control

Windows x64, Node 24, installed Chrome with WebGL2, Blender 5.3.1 and Godot 4.8 console. Set $blender and $godot to their executable paths. Stop on any nonzero status.

~~~powershell
npm install --prefix . --ignore-scripts --no-audit --no-fund --save-exact @khronosgroup/gltf-viewer@1.2.0 @gltf-transform/core@4.5.1 three@0.188.0 gltf-validator@2.0.0-dev.3.10 playwright@1.66.1 esbuild@0.28.2
& $blender -b --factory-startup --python-exit-code 1 -P scripts/make-actor.py -- --walk
& $blender -b actor.blend --python-exit-code 1 -P scripts/render-actor.py
node tests/actor-validator.mjs actor.glb
Copy-Item references/walk.example.json walk.json
Get-FileHash actor.glb
node --input-type=module -e "import {inspectSurface} from './scripts/actor-surface.mjs';import {readFileSync as read} from 'node:fs';console.log(JSON.stringify(await inspectSurface(read('actor.glb'),JSON.parse(read('walk.json'))),null,2))"
~~~

The example records a specific original export. Compare the inventory with the approved Blender parts, texture sources, joint order and named animation tracks. Review changed bytes and source pictures before setting sha256 and inventory in walk.json. Never automatically bless the candidate. Keep sample times and expected rotations and morphs independent of the export. For this fixture the shoes lift alternately while the head tilts and the ears extend. This is a stylized step in place.

~~~powershell
node scripts/compare-actor.mjs walk.json $godot frames
~~~

Require a new output directory. Discard partial results on error. Match three-, khronos- and pod- PNGs 0 through 2 to source frames 1, 13 and 25. Check feet, head tilt, ear stretch, checker pattern, silhouette, highlights and seams. Lighting differs by renderer. Image hashes only reject identical frames within one renderer. Three and Godot compare the sampled local rotation, morph and constant Honey material numerically. Khronos supplies independent fixed-time pictures for visual review. The inventory binds mesh assignments, joint order, inverse bind bytes, channel names and the selected base color and normal image bytes. It cannot certify tangent orientation, all bone motion, root travel, contact or identical shading.

## Boundaries and failure controls

Use one shared skin, at least three uniquely named skinned mesh nodes, one named clip, one morph-bearing part, one separately named constant material, and one mapped surface. Use embedded PNG or JPEG, plain GLB without required extensions and one orthographic camera matching the Godot front view (position 0,1.25,6 looking along negative Z, vertical span 3). The authored rig has identity rest rotation on the sampled joint. Keep the parent static. The three non-root skin warnings on this fixture correspond to parts below the identity armature. Investigate every other warning. Do not infer Unity or Unreal parity.

Run `node tests/actor-textured.mjs rejected $godot` in the same fixture folder after the positive run, with rejected a new directory. This exercises the following faults. On separate copies remove the normal binding, remove Crown rotation, or replace its sampled quaternion values with identity. Update only the test copy's file name and asset hash. Require failures for the map, channels and middle pose respectively. A digest failure alone does not demonstrate these checks. Preserve the clean fixture.

The [Khronos renderer](https://github.com/KhronosGroup/glTF-Sample-Renderer) and validator use Apache-2.0. Three, glTF Transform and esbuild use MIT. Playwright uses Apache-2.0. The isolated browser serves reviewed bytes and bundled WASM by request interception and rejects other page requests. This does not cover browser background services. Keep package locks in the lab. Clear rights separately for assets and motion. No model or hosted rendering account is required.
