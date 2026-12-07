# Asset craft: source, adapt, or build

Optional authoring resource for a visible object, not another design checkpoint.
Choose the method that best serves the product: use an existing project asset,
adapt an appropriate sourced asset, model the missing part, or keep a simple
shape when it actually fits the visual language. A beautiful asset is not an
excuse for a weaker interaction. An authoring lead is not design acceptance.

## Build an object from its construction

A complete original task-light study, in meters with Z up. It compares a capped
cylinder shade and straight stem with a separately modelled base, curved tubular
neck, socket, hollow spun shade, reflector, rolled lip, diffuser and switch.
The authored cross sections have real thickness rather than painted edge lines.
The palette, camera and lighting are the same in each corresponding comparison.
The lamp is an example of a modelling method, not a style prescription or a
complete electrical assembly.

Generate editable, named OBJ objects and matching MTL palettes with standard
Python (no packages or network):

```sh
python profile_study.py /tmp/task-light
python -m unittest test_profile_study.py
```

Use a new absolute scratch output folder. Import `primitive.obj` and
`profiled.obj` separately into the same Blender scene. Select Y Forward and Z Up
so the original axis convention is preserved; use scale 1. Keep the MTL beside
the OBJ. In Blender, adjust the Principled BSDF metallic/roughness to the values
in `PALETTE` (MTL is a basic palette, not a complete PBR exchange format). Use
smooth-by-angle normals or deliberately sharp seams, not indiscriminate smoothing.
The Python `lathe()` takes an ordered radius/height section; `sweep()` takes a
centerline in the XZ plane and tube radius. Edit the section or curve to change actual
geometry. Use the same approach for mouldings, bezels, knobs, furniture legs,
collars and shaped metal shells. Do not copy the lamp's styling into other tasks.

Individual part closure, winding and volume were tested in the OBJ study.
The same profiled parts are used directly as named Blender meshes with full
PBR materials in the [Tide Archive](#develop-the-whole-frame); the OBJ and MTL
remain an optional bridge, not a required intermediate format.

## Develop the whole frame

An editable original Blender example: a tide-reading instrument and chart
share a work face. A cool view beyond a real wall opening gives the room
depth; a small warm pool puts emphasis on the task. Enamel and bronze recur
on the instrument, chart holder and lamp at deliberate weights. The dial
marks and chart typography do different jobs. The lamp uses the exact
profile-built parts above, assigned to the room's material family.

```sh
blender -b --factory-startup --disable-autoexec --python-exit-code 1 \
  --python tide-archive.py -- /scratch/reading.blend --direction reading
blender -b --factory-startup --disable-autoexec /scratch/reading.blend \
  --python-exit-code 1 --python ../spatial/camera-study.py -- /scratch/reading-views \
  --camera "Room" --camera "Working view"
```

Try `--direction lookout` with a different output file: the exterior and
window light take more weight while the instrument and chart still belong
together. The parameter is a demonstration of changing visual emphasis,
not a library of looks. Move or turn the **Reading station** anchor and its
pier supports, instrument, chart and lamp follow; the wall does not. The
child groups use the same work-face origin and can be rearranged without
recomputing world coordinates. A parent transform preserves relationships,
not actual contact or clearance; still use the
[existing mesh checks](../spatial/README.md#fit-an-assembly-to-the-room)
where a connection or a moving envelope is uncertain.

Try another physical job, material hierarchy or defining silhouette in one
frame before building a sequence. The technique draws on the pinned
[Lemo-Opuscar one-place study](https://github.com/lemomo-ai/lemo-opuscar/blob/439b98af08b04400f8fd8a8dd19cd773c0c96532/styles/memphis-diorama/demo/main.js)
without copying its code, assets or look. The scene is a small art-direction
study, not a UI template, product prototype or proof of model creativity.

## Source and adapt an asset

First inspect project-owned models, textures and editable scenes. If an asset
is missing, use a small purpose-matched sample from a suitable source:

- [Poly Haven models](https://polyhaven.com/models) and [asset license](https://polyhaven.com/license)
  (CC0 assets; separate website/API terms). The [desk lamp arm](https://polyhaven.com/a/desk_lamp_arm_01)
  illustrates an articulated object, with dimensions, rig and texture maps;
  [vintage cabinet](https://polyhaven.com/a/vintage_cabinet_01) offers an example of
  millwork and hardware. Inspect clay and orthographic previews as well as color.
- [ambientCG](https://ambientcg.com/) offers CC0 PBR materials, HDRIs and models.
  [Wood066](https://ambientcg.com/view?id=Wood066) and
  [Metal032](https://ambientcg.com/view?id=Metal032) are concrete material leads,
  not mandatory matches for a project.
- [Kenney Furniture Kit](https://kenney.nl/assets/furniture-kit) is a CC0
  stylized alternative when a coherent low-poly game world is the goal.

Select the exact asset and verify the rights of its files, not just the provider
name. Download only that item at a resolution suitable for the actual frame.
Keep its source URL, license, author, unchanged source file and adaptation lineage
with the existing project asset record. Do not mirror provider galleries or
assume that website copy and preview renders share the asset license. No API,
account, paid tool, automatic download or third-party bytes are required here.

For an already acquired trusted `.blend` asset, use Blender's
[Link & Append](https://docs.blender.org/manual/en/4.5/files/linked_libraries/link_append.html)
or [Asset Browser](https://docs.blender.org/manual/en/5.0/editors/asset_browser.html).
Append a collection or object when local reshaping is needed; link only when a
live library relationship is actually desired. Import glTF/GLB as an alternative
when appropriate. Open untrusted sources with auto-execution disabled; do not
execute bundled scripts. Check the original scale, origin, parent transforms,
part hierarchy, materials and texture references. Place the actual model in the
working scene, check contact and clearances, then edit its geometry and materials
rather than changing only its label or hiding unsuitable parts behind UI. Preserve
rigs when motion depends on them. Prefer resolution and mesh density justified by
projected size and the runtime budget. Render the intended view before choosing.

## Concept reference to constructed object

When the silhouette, construction or art direction is uncertain, collect a small
set of photographs or existing illustrations, or use a generated concept if the
host has an authorized image-generation capability. Compare front/side and detail
views rather than trusting a single beauty image. Identify the main volumes, joint
and support relationships, material boundaries and recognizable scale cue. Use
that understanding to shape the editable model; generated pixels alone do not
establish coherent 3D geometry. A baked image may be the right medium for a static
scene, but must not be described as editable geometry or a working interaction.

## Material and detail at working scale

Use material-specific construction and finish. Examples: a bent tube rather than
intersecting rods, a hollow sheet rather than a solid disc, a joint or fastener
where parts actually meet, wood grain along the part rather than isotropic noise.
A low-detail silhouette can be correct for a distant prop. Add detail where it
changes recognition, contact, reflection, tactile affordance or the intended style.

For textured PBR materials, use meaningful UV scale and orientation; base color
uses its color encoding, while roughness, metallic and normal data are non-color.
Use the [normal map node](https://docs.blender.org/manual/en/4.5/render/shader_nodes/vector/normal_map.html)
with the matching normal-map convention and UVs. Compare the material under the
actual shot and a neutral light before using weathering to conceal weak geometry.
Blender's [Solidify](https://docs.blender.org/manual/en/5.0/modeling/modifiers/generate/solidify.html),
[Bevel](https://docs.blender.org/manual/en/dev/modeling/modifiers/generate/bevel.html),
[Screw](https://docs.blender.org/manual/en/4.5/modeling/modifiers/generate/screw.html)
and [curve profile](https://docs.blender.org/manual/en/4.5/modeling/curves/properties/geometry.html)
features can implement these shapes natively; use them only when useful.

Compare the strongest appropriate existing or sourced alternative against the
new object at matching working size and views. Check what reads without the UI;
then return to the real task and assess the whole scene. Neither high triangle
count nor visual complexity is a quality target. A strong stylized shape can
beat a detailed photorealistic one. Reuse the existing concept comparison and
review process; no additional required artifact, asset quota or approval.

**Quick path for a trusted local glTF:** For example, Poly Haven's
[Wooden Stool 02](https://polyhaven.com/a/wooden_stool_02) (Kuutti Siitonen,
CC0) has a 1K glTF with a companion buffer and three texture images. Keep
the advertised paths together; check the files against the provider
manifest. Import with Blender's glTF importer, preserving materials, then
set the work scene's units, visible orientation and contact height. Give
the imported hierarchy one empty as a placement parent rather than applying
placement changes to each mesh. Pack the textures in the *scratch* .blend;
reopen it and render from a working camera after moving the source files out
of reach to verify the transfer. Record author, source, license and any
material adaptations separately, even for CC0. Bring in just the objects
that help the intended composition; don't install a provider plug-in just
to use one asset.
