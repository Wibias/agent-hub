# Blender → WebGL lighting transfer

Transfer an authored working view without re-lighting every matte surface by eye or freezing moving parts into the lightmap. The Blender file remains the editable source. The viewer is a comparison workbench, not a game runtime or UI template.

## Export

1. Prepare a supported perspective/orthographic working camera (default `Work`) and practical lights. Add an Empty named `Reflection Origin` where the work is seen if a room reflection is needed.
2. Set `dwa_role = static` on matte/partly matte receivers. Set `dwa_role = dynamic` on a moving assembly's parent, including its descendants; individual overrides are honored. Untagged or `neutral` objects are live-lit but cast into the static bake. Keep glossy/metal objects live-lit unless their diffuse component needs a bake. Assign `--receiver` to a few relevant surfaces for a quick comparison.
3. Mark any practical that must remain stateful or cast a live moving shadow as `dwa_live = true` (a light on a dynamic branch also stays live). A scoped spot may set `dwa_shadow = true` and `dwa_shadow_range` in scene units. Position it where the scene suggests a real light and fit its cone tightly around the work. Without a local light, there is no moving shadow contribution to subtract from the fixed bake.
4. Keep the primary material UV. For polished results author non-overlapping islands with safe borders in a secondary layer named `DWA_Lightmap`; otherwise the exporter makes a secondary UV using Smart Project. Set map size from visible texel density, not mesh count. Use integer object property `dwa_lightmap_size` (32–1024, power of two) for per-receiver overrides. Use glTF-compatible Principled material inputs; bake custom procedural color/normal/roughness into separate texture inputs beforehand if needed.

```powershell
& $blender --background --factory-startup --disable-autoexec $blend --python-exit-code 1 --python .\export.py -- $newFolder --camera Work --reference --size 128 --samples 96 --probe 256
node .\serve.mjs $newFolder $threePackageDirectory
```

`--probe` is optional and needs the Empty. Use `--environment studio.exr` instead to supply an authored, linear equirectangular image. Width, samples, CPU/GPU and receiver selection are export options; another named camera can be exported to a separate directory for an angle comparison. Source files are not changed.

## Integrate

`lighting.json` indexes `scene.glb`, the current evaluated camera, reference PNG, optional environment EXR, and receiver EXRs keyed by exported object IDs and UV channels. It also describes practical runtime light approximations. The helper accepts the application's installed Three.js and loaders; the example uses Three r187. Reuse it with your own scene hierarchy, interaction, animation and responsive camera framing, not the viewer UI.

Use `configureRenderer` to match baseline sRGB output and exposure; `createWorkCamera` reproduces the source camera for comparisons. Call `bindLiveShadows(gltf.scene)` and `installPracticalLights(THREE, scene, manifest, {mode})` with the same mode you pass to the bake helper. Feed the optional reflection probe to the existing PMREM installer. For previews, opaque moving parts cast and opaque meshes receive by default; use `dwa_cast_shadow` / `dwa_receive_shadow` on branches to tune that scope. Product code can retain the returned light handles and animate intensity, color or pose. Then call `applyBakedLighting(THREE, gltf.scene, manifest, {baseUrl, loadTexture, mode: "baked"})` with an EXR loader. In `pbr` mode all objects are live-lit. Dispose adapter handles when changing view modes/scenes.

The v2 bake provides only the fixed Cycles rig's direct and indirect diffuse without albedo, including static contact. It excludes both moving geometry and live lamps from the bake and captured reflection probe. The browser does not instantiate the baked lamps in hybrid mode; live direct diffuse and specular, including shadow attenuation, remain active even on mapped receivers. Runtime ambient/IBL diffuse and a second AO pass are suppressed only on those receivers; the probe still contributes roughness-dependent specular. Legacy v1 bundles retain the original diffuse suppression until re-exported. In comparison PBR mode the full authored lamp roster is installed with the map disabled. The live spot adds moving contact locally; it cannot occlude energy already baked from other sources, and live indirect bounce is not solved. Unbaked parts need sufficient live illumination and/or an environment map.

### Scale an authored room

- Pass `--texels-per-meter 18 --size 128` to size tiles from evaluated, world-space surface area, with the supplied ceiling. Keep `dwa_lightmap_size` on close-up surfaces that need a higher budget. Set safe nonoverlapping material-independent UV islands where automatic packing wastes coverage. Atlas selection is optional: fewer requests can cost more decoded pixels.
- `--atlas 512` packs cropped EXR pages by `dwa_zone` (short lowercase slugs, inheritable; unassigned objects use a shared zone). Four texels of RGBA edge extrusion separate tiles, in addition to the Cycles island margin. Texcoord transforms are written into the exported glTF, not the source .blend. The existing lightmap adapter loads one texture per page and UV channel, shares compatible bound materials, and disposes resources on teardown. Sheets use RGB half-float ZIP EXR and deliberately no mipmaps; keep a scene-specific aliasing check at far working views. This is tile packing, not a replacement for a good per-mesh unwrap.
- Preserve material encoding by default. `--material-webp 96` is an opt-in Blender glTF export choice for the *material* textures, not lightmaps or probes. Compare fine print, alpha, normal and roughness detail in a real browser before selecting it. WebP is a network encoding; it does not reduce decoded GPU texture residency. The packaged path below can instead use hardware-compressed KTX2/Basis textures where the browser supports them. Do not quantize the HDR lighting to an 8-bit color texture.
- For inert repetitions, share evaluated mesh data and material, opt in only individual nodes with `dwa_instance=true` under a near spatial group with `dwa_batch_zone=true`; prefer multiple smaller clusters if whole-zone bounds submit too many hidden instances. Apply a repeated bevel once to the prototype before linking; exporting per-instance modifiers can otherwise duplicate buffers. Do not tag pick targets, movable or individually stateful parts, transparent props or separately lightmapped meshes. The runtime validates compatible flags, material/geometry identities and transforms, then computes instance bounds for Three's frustum culling. It does not merge individually authored meshes or claim occlusion culling.
- `--zone-probes 256` captures the spectrum at Empty nodes with `dwa_probe_zone` and `dwa_probe_half_extents` [X,Y,Z] in meters in world-aligned Blender axes; these are per-room PMREM captures. Box projection approximates local parallax on static surfaces; it does not solve mirrors, dynamic occlusion or doorway blending. Untagged or unbound moving objects retain the global probe. Bind baked maps and practical shadows before local probes, then instance; restore in reverse order when changing modes. Keep the shadowed rig small.
- The example loads one GLB and only those probe files bound by the selected mode. A single local bundle is intentional, not geometry streaming or automatic LOD. Add explicit streaming and LOD only when sector travel and a cold-load or geometry budget warrant them; nominal texture bytes are not driver VRAM telemetry.

For a matched A/B use Fathom Archive, an editable multi-bay test space. `--tile-comparison` and `--webp-comparison` produce variants from the same bake. The second benchmark profile isolates the atlas, the third adds instancing, the fourth swaps in the regional probes; an optional final profile isolates material compression. All use the same camera and viewport.

```powershell
& $blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python .\atrium.py -- $newBlend
& $blender -b --factory-startup --disable-autoexec $newBlend --python-exit-code 1 --python .\export.py -- $atlas --gpu --reference --size 128 --samples 160 --probe 256 --zone-probes 256 --texels-per-meter 18 --atlas 512 --tile-comparison $tiles --material-webp 96 --webp-comparison $compressed
node .\verify-export.mjs $atlas $threePackageDirectory $tiles
node .\scale-proof.mjs $tiles $atlas $threePackageDirectory $playwrightEsm $chromeExe $newEvidenceFolder gpu $compressed
```

The benchmark reports loopback payload and readiness, geometry buffers, lightmap and nominal texture allocations, calls/triangles, frame cadence, CPU submission and GPU timer samples if the browser supplies them. The real pointer ray and native keyboard button operate the same unbatched chart drum. Repeat or alternate run order on the target device before interpreting small timing differences; later profiles may reuse shader or OS caches. Prefer screenshots and sample equality over claiming preserved quality from the file format alone.

## Optional production packages for larger connected scenes

Run `export.py --partition` from the same existing production path. Small scene exports still produce one `scene.glb` and use the original viewer. Package export keeps the same camera/lightmap/probe contract and adds `partition:{version:1,initial,views,rails,packages,codecs}` in `lighting.json`; packages remain standard GLB.

- Use inherited `dwa_zone` on complete assemblies, not just parts of a moving hierarchy. Untagged/common geometry goes into the shared package and stays leased while a room requires it. On each working camera author `dwa_view_zone`, comma-separated `dwa_view_visible` (rooms whose absence could show through portals or affect the view) and optional `dwa_preview_neighbors`. The current scene stays visible until all required packages for the new camera have mounted. Superseded fetches abort; an already-running image/GLB decoder may finish and its discarded result is disposed. Re-entry reconstructs representation from stable application state, not from GLB transforms.
- Use `dwa_id` for a stateful semantic target, never `dwa_instance`, LOD or occlusion tags on it or any authored input/shadow-critical proxy. Repeated inert assets still use tested opt-in instance groups. Two authored LOD levels (`dwa_lod`, `dwa_visibility_inert`, direct children with `dwa_lod_level` 0/1) trade only distant detail; match envelope and material. Hysteresis prevents threshold flutter. The optional occlusion test accepts only authored stable closed opaque boxes and fully hidden inert leaves; grazing or missing evidence means visible. Check it at actual working/projection sizes instead of treating it as generic GPU occlusion or a physics volume.
- `--ktx-profile uastc` or `etc1s` is opt-in. Mark explicitly approved opaque material color with Blender material property `dwa_ktx=true`; optional `dwa_ktx_quality` and `dwa_ktx_mobile_max` override defaults. `--mobile-texture-size 128` writes a lower-resolution package variant for the same object IDs and animation contract, not a rescaled lightmap. Normal, alpha, labels, shared/ambiguous usage and unapproved source data are not repacked. The native Blender Basis bridge emits one compressed level and uses linear minification; full filtered mips are available through the optional authorized Khronos CLI route via `--ktx-cli <absolute-exe> --ktx-cli-sha256 <pin>` (also `--ktx-cli-library-sha256 <ktx.dll-pin>` on Windows). Standard uncompressed material mips remain available; the linear HDR atlas and PMREM stay separate from the LDR material codec.
- `--geometry-compression draco` uses Blender's geometry-only encoder and the local Three decoder. Exclude an exact-geometry room by marking one member `dwa_geometry_exact=true`. No material compression is implied. Check raycasts, geometry seams and animation state after quantization. No decoder CDN: use the same local Three package and serve its named Basis and Draco assets.
- Author a probe transition Empty with `dwa_probe_between="from,to"`, `dwa_probe_axis="x"|"y"|"z"` and increasing `dwa_probe_band=[lo,hi]` in **runtime world axes**. Blend between the two matching probe volumes across the connector. Only specular is blended, not baked or live diffuse. A capture can border multiple others. Up to four connected captures share the same normalized world-space weights (independent of receiver ownership, camera directions and draw order); align crossing bands to the actual portal geometry. Room extents parameterize an axis-aligned box proxy for parallax, not mirror occlusion or arbitrary concave ray tracing. Keep unrelated room groups separate: on the pinned renderer, each minimum-size half-float cube costs about 4 MiB before temporary decode.
- Add an optional JSON array scene property `dwa_camera_rails` for a continuous camera traverse: `[{"from":"room-a","to":"room-b","seconds":3.4,"coverage":["visible-through-gap"],"waypoints":[{"position":[0,3,2.4],"target":[0,9,1.8]}]}]`. Author waypoint coordinates in Blender XYZ; exporter converts to runtime axes. `coverage` adds packages visible in the **swept** view; both endpoint requirements and their shared dependencies are also pinned. Reverse rides use the same path unless `reversible:false`. Author a clearance route; a spline is not automatic collision detection. Keep same camera projection type and aspect per rail. Navigation uses a fixed working view when no rail is authored or reduced motion is requested.
- The previous view holds until all route coverage is available; textures and programs are prepared before the camera moves. Retire excess packages at the endpoint only, after coverage is substituted atomically. When a modeled hard limit rules out complete coverage, retain the previous working view and controls and report it, instead of hiding required geometry. This is authored streaming with actual travel, not free-roaming portal/PVS or GPU occlusion. During travel both endpoints’ semantic actions retain their identities; canvas hits remain depth-tested. Product state is owned by the application, not a loaded asset.
- Example profile budgets are 128 MiB / 72 MiB; preload (2/0), shadows (1024/512), DPR ceiling (2/1), desktop MSAA, codec worker concurrency (2/1) and the optional material resolution tier differ. The renderer can lower drawing-buffer resolution to cap its nominal share while preserving scene coverage. Admission reserves resolved/multisample buffers, shadow maps, CPU/GPU geometry and mips, shared material sources and EXR/half-float PMREM, incoming/source overlap and temporary decoder output. Under pressure it attempts admitted lower authored texture tiers on incoming rooms (including a mixed quality plan) without disturbing current coverage. If a smaller drawing buffer can close the remaining gap, the preview can also reduce its pixel ratio once without changing CSS hit geometry. No optimization removes an authored room or a functional object just to fit the budget. The top-level and memory-level overBudget describe the same modeled live total; transitionBytes describes a separate pressure forecast. The material/GLB estimate is conservative on the supported exporter formats. Actual browser/driver/compositor overhead, transcoder native heap and resource allocation telemetry are distinct. A consuming renderer with additional render targets must include them with `estimateRenderMemory`; the preview does not use a post-processing compositor.
- Debug views may select `?budget=mobile`, `?budget-mib=40`, `?enforce=off` (comparison only), `?all=1`, `?prefetch=off`, `?batch=off`, `?lod=off`, `?occlusion=off` or `?probes=global`. Optional `?cache=on` reserves bounded CPU transport bytes (12 MiB desktop / 4 MiB mobile); parsed and GPU resources still release normally. It is not a service worker or an HTTP-cache assumption. The shared GLB represents common scene geometry. Set `dwa_package_depends="room-id,other-id"` on a member for additional authored shared package dependencies; cycles and missing references are rejected. The exporter externalizes byte-identical material images across zones or profile variants to content-addressed, catalog-declared paths. Identical raster encodes are reused within one bounded export. Large textures cap search effort without downscaling or relaxing mip/alpha/color checks; a timed-out native encode has one lower-effort retry with the same checks. A single decoded Three Source stays leased through the last referencing package, while each glTF retains its UV transforms, sampler and color semantics. GPU storage is shared where upload semantics match. Placement of unrelated/individually authored geometry still belongs to the source scene, not to an automatic mesh merger.
- Use named Blender clips with stable names and track identities across tiers. Their timelines are driven by Three's AnimationMixer as authored, independent of the product reducer. Mounted clips can be played, paused, sought or stopped; an unloaded track freezes its normalized phase and assumes exactly one writer when reloaded. Animated tracked objects/hierarchies are excluded from inert LOD/instancing/occlusion. Keep moving/rigged receiver geometry out of static bakes; exporter detects keyed objects/hierarchies, shape keys and animated armature modifiers in addition to the author tag. Animations outside glTF (for example unsupported Blender driver or material behaviors) still require authoring/export verification. The preview has no simulation of offscreen motion during eviction.
- `?tiers=off` fixes native room textures for comparison; `?adaptive=off` disables the optional drawing-buffer fallback. On reduced profiles high-resolution protected normal/detail maps stay unchanged unless the author offers a safe lower source tier.
- `node rail-proof.mjs BUNDLE THREE PLAYWRIGHT_ENTRY CHROME_EXE NEW_EVIDENCE_DIR` compares actual RAF-driven trips, rotation, visual checkpoints, a pressure refusal and hit-tested controls. The related `endurance-proof.mjs` takes the same arguments plus `--profile desktop|mobile --seconds 480 --budget-mib 256`, with optional `--latency 65` or `--wddm`. It executes cold/return trips, a controlled intercepted GLB cancellation and retry, authored play and phase restoration, keyboard and spatial pointer controls, real GPU timer samples and final resource disposal. The mobile profile here is a small viewport/touch emulation on desktop hardware, not physical mobile performance or thermal qualification.

### Night Meridian browser proof

Run `observatory.py -- <target.blend> --dense` for the separate heavy fixture variant: four original non-instanced objects with higher authored mesh complexity and packed 2K material color/linear normal textures. Export it with the same partitioned path; choose an appropriate budget and compact image limit (e.g. 512).

```powershell
& $blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python .\observatory.py -- $newBlend
& $blender -b --factory-startup --disable-autoexec $newBlend --python-exit-code 1 --python .\export.py -- $bundle --camera "View B" --partition --atlas 512 --gpu --size 128 --samples 96 --probe 256 --zone-probes 256 --texels-per-meter 18 --ktx-profile uastc --mobile-texture-size 128 --geometry-compression draco --reference
node .\verify-export.mjs $bundle $threePackageDirectory
node .\stream-proof.mjs $bundle $threePackageDirectory $playwrightEsm $chromeExe $newEvidenceFolder --order=forward
```

This opt-in browser proof separates cold browser contexts, warm traversals, one optimization at a time, and an intentionally superseded request. Renderer allocation counters and decoded sizes are estimates/proxies. Optional `--wddm` samples the Chrome GPU process dedicated and shared bytes on Windows; that includes browser/driver overhead and is not scene-only allocation. The small physical device view is not a physical mobile GPU test. See [Three KTX2Loader](https://threejs.org/docs/pages/KTX2Loader.html), [Three WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html) and the [Khronos KTX artist guide](https://github.com/KhronosGroup/3D-Formats-Guidelines/blob/main/KTXArtistGuide.md).

## Compare and verify

### Automated checks

The [DWA reference evidence workflow](../../../../../.github/workflows/verify-dwa-reference-evidence.yml)
lists the exact commands. Its Windows and Linux test jobs use Node from
`.node-version`, test-only `three@0.187.0` (`THREE_PACKAGE_DIR` must point to its
package directory), and the runner's Python 3 standard library for
`atlas.test.py` and `package-material-assets.test.py`. The Chrome job runs the
live `zones.test.mjs` check with the same Three.js version, `PLAYWRIGHT_ENTRY`
pointing to `playwright-core@1.64.1`'s `index.mjs`, and `CHROME_EXE` pointing to
the preinstalled Chrome executable. npm installs are isolated in the runner's
temporary directory with lifecycle scripts disabled.

These checks do not export a Blender scene, exercise native compression, or
qualify hardware performance. Use the export and browser proofs below for an
authored bundle.

```powershell
node .\verify-export.mjs $newFolder $threePackageDirectory
node .\visual-proof.mjs $newFolder $threePackageDirectory $playwrightEsm $chromeExe $newEvidenceFolder
```

The second command captures Blender reference, unbaked PBR and baked PBR at the same camera. Review material response, color and soft contact, not just camera agreement. The snapshot viewer does not claim complete Blender shading equivalence. Runtime field, practical-light units, material graphs, transparent layers, render noise and dynamic shadows are not interchangeable. The shader adapter uses Three internals; on an upgrade, rerun the browser proof and check failed chunk matching. The default global probe has no local parallax correction, and EXR-per-receiver is convenient for small proofs, not a shipping texture budget. No frame-rate claim follows from a single screenshot or readiness sample.

Production references: [Cycles baking](https://docs.blender.org/manual/en/latest/render/cycles/baking.html), [Blender glTF export](https://docs.blender.org/manual/en/latest/addons/scene_gltf2.html), [Three MeshStandardMaterial](https://threejs.org/docs/pages/MeshStandardMaterial.html), [PMREMGenerator](https://threejs.org/docs/pages/PMREMGenerator.html), [Three shadows](https://threejs.org/manual/pages/shadows.html), [Three InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html), [Blender EXR encodings](https://docs.blender.org/manual/en/latest/files/media/image_formats.html), [Khronos KTX2 migration](https://github.khronos.org/Vulkan-Site/tutorial/latest/15_GLTF_KTX2_Migration.html).

### Conservative color-pass occlusion for connected rooms

Use engine frustum checks first; this optional pass is not a visibility gate,
a streaming eviction rule, a depth effect, or a shadow-pass culler.

- Mark redundant opaque mesh details with `dwa_visibility_inert=true` and
  `dwa_occludee=true`. No moving, deforming, individually interactive, semantic,
  pick-blocking, or shadow-casting target is suppressed. Inert groups are built
  per mounted package from the authored world bounds. Broad-phase screen bins
  restrict exact candidate checks across all mounted packages, including shared
  architecture. An internal volume may skip repeated leaf proofs only when one
  confirmed blocker covers the entire group; every leaf must still match its
  current transform, geometry, material, tags and scene membership.
- A blocker must be the **actual rendered**, closed opaque cuboid: both outward
  triangles on every face, positive proper transform, no camera clipping, alpha,
  custom depth, procedural displacement, or baked substitute for missing
  geometry. A tagged axis-aligned static cuboid keeps the original contract.
  Use `dwa_occluder_oriented=true` for one ordinary rotated static cuboid.
  Use `dwa_occluder_dynamic=true` for an ordinary rigid door/baffle with fixed
  topology. Reproject its actual current bounds and verify its current material
  and world transform each frame; never latch an old result as the camera or
  shutter moves. Meshes with a hole, concave forms, arch apertures, shear,
  unsupported custom shaders, non-perspective cameras and uncertain overlaps
  fail open. Represent architecture with real solid components, not larger
  invented visibility volumes spanning openings.
- Use only for one perspective color camera at a time. In the packaged preview,
  remove scene-level override materials, global clipping or XR from the
  supported path; such passes fail open. If integrating a different renderer
  or additional camera, reset that helper's culls or call with `safe:false`
  before its pass. Ordinary interactive targets remain in the scene graph and
  rendering; use the existing material and loaded package state rather than
  cull outcomes for hit-testing responsibilities or residency decisions.
  The work bound deliberately leaves unproved candidates visible.
- The packaged viewer starts without this optional pass: triangle reductions
  are not a universal frame-time win. Enable `?occlusion=hierarchy` on measured
  scenes. `?occlusion=off` bypasses it; `?occlusion=flat` compares the same
  conservative current-frame mesh proof without grouping. Use
  `occlusion-proof.mjs` with the dense occlusion fixture to capture matched
  viewport states and measure per-frame CPU, GPU and draw behavior. The native
  authoring helper `night-meridian-occlusion.py` derives it from Night Meridian
  Dense without a second export or runtime pipeline.

Why this implementation: [portal/cell preprocessing](https://www.cs.princeton.edu/courses/archive/spr01/cs598b/papers/teller91.pdf)
can remove entire cells once all apertures and connectivity are known. Authored
streaming coverage already selects needed packages; an incomplete portal graph
would be unsafe as a suppressing rule for freely authored or moving architecture.
[Coherent hierarchical hardware queries](https://www.cg.tuwien.ac.at/research/vr/chcull/)
amortize query work, but query latency and a changing camera require conservative
fall back or a same-frame GPU visibility pipeline. The current Three.js WebGL
path uses CPU scene object submission and deliberately does not introduce
synchronous GPU reads, previous-frame hidden states or a custom depth renderer.
[A conservative software depth hierarchy](https://www.intel.com/content/www/us/en/developer/articles/technical/masked-software-occlusion-culling.html)
is a sensible later option if measured scenes justify occluder fusion beyond
verified solid volumes; it is not required for this pass.
