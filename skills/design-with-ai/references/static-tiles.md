# Deliver a static landscape as 3D Tiles

Use this optional path when a static mesh needs spatial streaming. Keep the
editable source and compare against a single GLB when the scene fits the
receiving application's transfer, frame-time and memory budgets. Keep actors,
animation, physics and gameplay state in the receiving application so tile
replacement and disposal cannot reset them.

## Convert a trusted OBJ

Obj2Tiles 1.13.0 is a standalone AGPL-3.0 converter. Use a reviewed release
for your platform. On Windows x64, obtain `Obj2Tiles-Win64.zip` from the
v1.13.0 release. Before extraction and execution, compare SHA-256 with the
`digest` field for that exact asset in the GitHub release API. The verified
Win64 SHA-256 for this study was
`f8e4d467a75d9afe521bb6ac740139b4d857db7dd1b3965b6641fcf43b829e05`.
Keep the executable and bundled library in their private extraction directory.
[Release](https://github.com/OpenDroneMap/Obj2Tiles/releases/tag/v1.13.0)
· [Release API](https://api.github.com/repos/OpenDroneMap/Obj2Tiles/releases/tags/v1.13.0)

Start with a bounded triangulated OBJ, indexed UVs, its MTL and owned local
textures. Confirm the up axis, units, normal direction and texture orientation.
Use a fresh output directory and keep intermediate processing within that area.
This Windows example uses a three-LoD horizontal quadtree, JPEG atlases capped
at 256 pixels per side, and unlit shading for a baked map.

```powershell
& $obj2tiles --local --glb --octree --no-zsplit --lods 3 --lod-ratio 0.25 --divisions 1 --split-strategy GlobalBounding --max-texture-size 256 --unlit --strict --error 16 fixture/valley.obj native-tiles
if ($LASTEXITCODE) { throw "Obj2Tiles failed with exit code $LASTEXITCODE" }
node "$skillRoot/scripts/check-static-tiles.mjs" native-tiles/tileset.json
if ($LASTEXITCODE) { throw "Inspect the reported tileset or URI" }
```

`--glb` emits explicit 3D Tiles 1.1 with direct GLB payloads. Treat the
ratio and geometric error as tuning inputs. Inspect actual triangle counts,
texture coverage and bounds at each level. Tune against camera distance and
viewport in the receiver. The example uses local coordinates. For
georeferenced data independently check datum, units, ECEF placement and
bounds. Obj2Tiles 1.13.0 can emit explicit nulls for unused `transform` and
`children` fields. The browser test omits these optional fields in a
test-only copy. The test wrapper also rotates this specific Z-up OBJ back to
+Z in tile coordinates. Derive orientation for each asset from the exported
positions and bounds. [Obj2Tiles CLI and coordinate options](https://github.com/OpenDroneMap/Obj2Tiles/blob/v1.13.0/README.md)

## Audit and exercise the receiver

The checker follows tile content and nested tileset JSON, resolves relative
URIs from each referring file, blocks paths outside the entry directory
including symlink escapes, and checks the core buffer and image URIs in GLB
manifests. It reports hierarchy depth, payload count and image presence.
It checks trusted explicit local JSON/GLB trees. Full schema, glTF geometry,
textures in custom extensions, coordinate accuracy, implicit tiling, 3TZ
and legacy payload formats are outside its scope.
[3D Tiles 1.1 specification](https://github.com/CesiumGS/3d-tiles/tree/1.1/specification)

Host approved files on the same origin. Set the camera and call
`setResolutionFromRenderer(camera, renderer)` after a resize. Update the
camera's world matrix and call `tiles.update()` before drawing. Choose a
cache budget for the receiving device. When removing a scene, stop updates,
detach `tiles.group` and call `tiles.dispose()`.
[3d-tiles-renderer 0.5.5](https://github.com/NASA-AMMOS/3DTilesRendererJS/tree/v0.5.5)

Drive the same camera far, near and far again. Record fetched files, visible
tile URIs and rendered triangle counts. Confirm coarse tiles return on
retreat and resize the viewport once. Inspect frames and transitions for
holes, seams, silhouette shifts and texture jumps. Deliberately break a
leaf or preview URI in a disposable copy and watch for both the failed
request and the loader's error. Distinguish retained cache entries from
geometry drawn on screen. GPU sampling on a shared device is machine-wide
and needs a controlled run before it can support a per-scene budget.

## Replay the bounded Windows fixture

From a private work directory, set `$skillRoot` to the directory containing
`scripts` and `tests`, `$obj2tiles` to the verified standalone executable
and `$chrome` to an existing Chrome executable. Use Python 3 and Node.js
24. Keep npm packages and the cache local. The test uses an ephemeral
loopback server and a disposable Chrome profile.

```powershell
'{"private":true}' | Set-Content package.json -Encoding utf8
npm install --ignore-scripts --legacy-peer-deps --no-audit --no-fund --save-exact --cache .npm-cache three@0.187.0 3d-tiles-renderer@0.5.5 playwright-core@1.61.1
if ($LASTEXITCODE) { throw 'Local dependencies failed to install' }
python "$skillRoot/tests/make-static-landscape.py" fixture
if ($LASTEXITCODE) { throw 'Landscape generation failed' }
```

Run the conversion and URI check above, then:

```powershell
node "$skillRoot/tests/verify-static-tiles.mjs" native-tiles evidence . $chrome
```

Use fresh `fixture`, `native-tiles` and `evidence` paths for each run. See
`evidence/report.json` and the saved endpoint images. The fixture uses a
100 by 100 unit synthetic terrain with 12,800 triangles and a 256-pixel RGB
texture. Its exact counts and camera stops belong to this fixture. Measure
your own scene with the same checks and thresholds chosen for that scene.

The optional Windows runtime under `$HOME/AppData/Local/AgentHub/design-tools/field/tiles` includes obj2tiles-1.13.0 and the browser dependencies when provisioned. Pass the runtime directory instead of the dot in the replay command if the generated files live in a separate work directory.
