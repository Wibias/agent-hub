# Blender to Three.js

Use this for an authorized local interactive scene whose geometry, material or
GLB delivery matters. Keep the product camera and interaction checks in
[Scene construction](scene-construction.md). Linear films belong to
`video-production`. Use the project's own pipeline when it answers the question.

## Choose a reproducible source

Run from the authorized asset workspace. In the PowerShell examples `$skill`
is the resolved design-with-ai directory. Substitute the scene's actual names,
range and output paths. Write only to fresh, authorized destinations.

```powershell
$tool = Join-Path $skill 'scripts/local-design.mjs'
node $tool status scene
node $tool blender --which
node $tool blender --tool gn_builder -- --describe GeometryNodeMeshLine GeometryNodeInstanceOnPoints GeometryNodeRealizeInstances
```

These are optional local tools. [Provisioning](../UPSTREAM.md#local-design-toolchain)
is separate from invocation. Status checks entry points, not Blender compatibility.
Use trusted local files and reviewed scripts only. Blender Python and glTF CLI
plugins can run arbitrary code. Default to the factory-startup headless process.
Do not enable a user's add-ons or invoke a script supplied inside an asset.
Protect the source .blend and linked libraries. Do not run re-import checks in
an artist's open document.

## Author and bake

1. Decide what changes across variants and what must stay anchored. In a
   panelled studio, vary the count and center the strip while keeping the lamp
   pivot, canvas and camera target fixed. Keep a named editable group in the
   source. In `gn_builder`, connect a mesh line to instance points, the panel
   geometry to Instance, then realize instances for the delivery mesh.
   Inspect evaluated dimensions and warnings for *both* counts. glTF does not
   carry an editable Geometry Nodes graph.
2. Check UV coverage and seams. Bake the required channels at a preview size
   before raising resolution or sample count. Fit a small batch to available
   VRAM. If the device or memory budget fails, reduce the batch or use CPU.
   The following example uses an existing panel object and a trusted local
   node specification, then bakes a UV-mapped board in the resulting copy.

```powershell
node $tool blender --blend base.blend --tool gn_builder -- --spec wall.json --apply WallPanel --set Count=12 --save room.blend
node $tool blender --blend room.blend --tool mesh_stats -- --objects WallPanel Board --budget web
node $tool blender --blend room.blend --tool bake_maps -- --low Board --maps basecolor ao roughness metallic --pack-orm --res 512 --samples 4 --device GPU --out //textures
```

3. Inspect the maps and bake report, including excluded occluders. Make a
   delivery copy with the baked base color in sRGB and ORM as Non-Color.
   Red carries occlusion, green roughness, blue metallic. Connect them to
   the exporter-recognized material inputs and pack or resolve every image.
   Check the actual GLB maps. A successful bake alone changes no runtime shader.

## Export and verify both files

Start with plain GLB so the target loader needs no extra geometry decoder.
Here `$meshes` contains **all** exact source mesh names in the exported set.
Include required empty pivots in `--names`, keep them out of `--source-objects`.
Stop at a nonzero exit or a failed check. Output size alone cannot prove parity.

```powershell
node $tool blender --blend delivery.blend --tool export_asset -- --preset gltf --collection Atelier --out //room.glb
node $tool gltf inspect room.glb
node $tool gltf dedup room.glb room-dedup.glb
node $tool gltf webp room-dedup.glb room-web.glb --lossless
foreach ($file in @('room.glb','room-web.glb')) {
  node $tool blender --blend delivery.blend --require-pass --tool check_export -- --file (Resolve-Path -LiteralPath $file).Path --require uv materials textures animation --names WallPanel Joint Board --source-objects $meshes --frames "0,12,24"
  if ($LASTEXITCODE -ne 0) { throw "Round-trip check failed for $file" }
}
```

Adapt requirements to the actual model. Sample moving joints at rest, excursion
and return. Read the clip start, end and duration in Three.js. At 24 fps a
1–25 frame action can leave a first key at 1/24 s and a 25/24 s duration.
Use 0–24 for a new one-second loop or handle the source offset deliberately.
Preserve existing timing in the master.

Load both files through the real project's GLTFLoader. Check WebP support
before adopting it. Compare named nodes, clips, maps and a matched camera at
both ends under the same lighting. Inspect the transition, narrow view and
first real action, including return and reduced motion. Report bytes and
observed differences. A smaller WebP transfer does not imply less GPU memory.
Keep the original if a required node, look or behavior changes.

For new rigged actors use [character creation](character-creation.md). Check joint mapping, scale, rest pose and normalized weights again after any mesh optimization.

For editable procedural maps, follow [Material Maker](material-maker.md) before
wiring Principled BSDF. Preserve the source graph and verify packed channels
again after GLB export.

For static GLB assets under memory or geometry pressure compare
[compressed levels](web-3d-optimization.md) with the verified WebP copy.
