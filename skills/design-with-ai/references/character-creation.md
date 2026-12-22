# Local adult character assets

For USD outfits and sampled clearance see [asset variants](asset-variants.md).

Use an existing approved character when available. For original human studies,
record the intended adult age, silhouette, scale, clothing and use rights.
[MPFB](https://github.com/makehumancommunity/mpfb2/blob/master/LICENSE.md)
separates program terms from bundled CC0 assets. Track licenses separately
for every garment, texture, custom rig and clip. The built-in rig identifier
`mixamo` selects a naming convention. It requires no Adobe upload or motion.
Use opaque clothed or articulated mannequin previews. Keep intermediate
body meshes private and separate from presentation assets.

## Local bridge

Use a reviewed Blender profile with MPFB 2 and the companion
[MPFB Bridge](https://github.com/makehumancommunity/mpfb-mcp/blob/master/INSTALL.md)
enabled as extensions. Start the bridge only on loopback in an isolated
session. Other local processes can reach a listening port. Never expose it to the network. The client runs the local mpfb-mcp executable over stdio. That
server sends named commands to Blender over TCP. No model service is needed.
Set $python to the interpreter in the reviewed bridge environment with
the MCP 1.x SDK, $server to its mpfb-mcp executable and $skill to this skill.

~~~powershell
$client = Join-Path $skill 'scripts/character-assets.py'
& $python -I -B $client --server $server --port 9877
if ($LASTEXITCODE) { throw "Bridge probe failed ($LASTEXITCODE)" }
~~~

Check status and available rig identifiers. Only in a fresh writable scene,
run the same command with `--create-pair` for two adult test bodies with
different height, proportions and build. Capture stdout as JSON lines.
A partial failure can leave objects behind. Inspect the scene before retrying.
The client verifies named basemesh association, rig, weights and modifier.
It does not save. Save the editable scene before closing the session.
Both actors start at the origin. Isolate each mesh and armature for export.
Close the listener after use.

## Prepare a runtime copy

Fit the body first, rig before dressing, refit after shape changes and inspect
all garment weights. Preserve source shape keys. On an export copy bake the
evaluated mix if morph editing is unnecessary, remove helper geometry at
rest and retain the armature modifier. Export the selected hierarchy as
a skinned GLB. Record axes, units, rest transforms and influence truncation.
Reload it, compare joint names, dimensions and silhouette, then test bends.
A rig creation receipt cannot establish deformation quality. For a shared
performance use [animation retargeting](../../video-production/references/animation-retargeting.md).

For a separate unrigged mesh that cannot use MPFB topology, consider [optional UniRig](unirig.md). Do not apply MPFB weights by vertex index to an unrelated mesh.

Keep approved versions in a [character library](actor-comparison.md) when reusing one rig across Three.js and Godot.
