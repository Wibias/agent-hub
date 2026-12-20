# Editable PBR surfaces for interactive scenes

Use this optional Windows route when a scene needs editable procedural textures.
Keep the existing material until its replacement works at the intended camera distance.
Use the project's existing material pipeline when it already meets that need.

## Local setup

Use Python 3.11+ with Pillow and reviewed, unpacked copies of
[Material Maker 1.8 Windows standalone](https://github.com/RodZill4/material-maker/releases/tag/1.8)
and [Codex Material Maker 0.4.0](https://github.com/xrowex/codex-material-maker/tree/1c2b0f0e047b218747c6a255465238e079eff17f).
Both codebases use MIT licenses. Keep notices and check rights for imported assets
and examples separately. No account, model weights or network service is required
for local authoring and rendering. Treat the runtime, graphs, shaders and external
references as executable input. Review them before use. The temporary profile
isolates settings only. It provides no sandbox or outbound network restriction.

Run from a fresh project scratch folder in PowerShell. Use absolute paths.
Set $standalone to the folder containing material_maker.exe and $codex to the
checkout containing src/mmcodex. Prepare once on a new machine. Skip prepare
when the private copy is already installed. An optional AGENTHUB_DESIGN_TOOLS
overrides the parent directory.

~~~powershell
$dwa = "$HOME/.agents/skills/design-with-ai"
$exporter = "$dwa/scripts/material-export.py"
$root = if ($env:AGENTHUB_DESIGN_TOOLS) { $env:AGENTHUB_DESIGN_TOOLS } else { "$HOME/AppData/Local/AgentHub/design-tools" }
$tools = "$root/material-maker-1.8"
python -I -B $exporter prepare $standalone $codex
~~~

The helper checks the reviewed EXE hash and copies the runtime into a new
CLI-only folder. Keep the original GUI installation intact. Review the Python
source and catalogs separately. The EXE hash does not cover them.

## Create and export

~~~powershell
$graph = Join-Path $PWD 'StudioConcrete.ptex'
Push-Location $tools
try {
    python -B -m mmcodex --install $tools doctor
    if ($LASTEXITCODE) { throw 'Check catalog' }
    python -B -m mmcodex --install $tools create --recipe concrete --name 'Studio Concrete' --color '#73818b' --accent '#433c32' --resolution 4096 --seed 83 -o $graph
    if ($LASTEXITCODE) { throw 'Check recipe' }
    python -B -m mmcodex --install $tools validate $graph
    if ($LASTEXITCODE) { throw 'Review graph' }
} finally { Pop-Location }
python -I -B $exporter export $graph preview --size 512
if ($LASTEXITCODE) { throw 'Inspect preview failure' }
python -I -B $exporter export $graph concrete4k --size 4096
if ($LASTEXITCODE) { throw 'Inspect 4K failure' }
python -I -B "$dwa/scripts/material-validation.py" concrete4k --size 4096
~~~

Keep the seed, editable .ptex, versions and validated.json beside the job.
Use a new output directory per run. Choose 512, 1024, 2048 or 4096 explicitly.
The helper uses mmcodex graph validation and passes --size directly to the
native GLTF/Plane exporter. Graph resolution alone does not set the CLI output
size. Check internal node detail separately. Use --vary albedo normal ao roughness metallic
only when all five channels should vary, or name just the expected ones.
A dielectric can have constant zero metallic. Check repeat runs by comparing
rgb_sha256 for each map with matching graph, size and tool versions.

## Windows startup and failure handling

On this build shader work can start before the rendering device exists.
The private override loads gate.tscn and waits frame by frame for
mm_renderer.rendering_device before entering the original parse_args.gd.
See the [upstream issue](https://github.com/RodZill4/material-maker/issues/1506).
Allow eight seconds for device readiness and 180 seconds for the process by
default. Recreate the copy after moving it because the scene paths are absolute.
Retest upgrades independently. Never patch the GUI or retry crashes blindly.

Require one PBR material output. Unlit graphs such as load_effect can silently
switch to Godot CanvasItem. The catalog can also reject dynamic inputs such as
mwf_mix in medieval_wall. Preserve the source and inspect the graph in the GUI
when validation fails. Avoid bypassing a rejection.

Require zero exit, MM_DEVICE_READY, Done and validated.json. Inspect export.log
on failures. The known single-resource shutdown message and ObjectDB warning
may remain after Done. Reject shader errors, target substitution, incomplete
or duplicate maps and timeouts. Never promote partial files. Run
`python -I -B "$dwa/tests/test_material_export.py" -v` for local regression checks.

## Verify the actual surface

- Load material_albedo.png as sRGB. Treat material_normal.png and material_orm.png
  as data. Use a tangent-space Normal Map in Blender and normalMap in Three.js.
- ORM packs occlusion in red, roughness in green and metallic in blue. In
  MeshStandardMaterial reuse one texture for aoMap, roughnessMap and metalnessMap.
  Set roughness and metalness factors to 1 when the maps carry the full values.
  In Blender split Non-Color with Separate Color, connect G and B to Principled
  and preserve R separately for occlusion. Follow [Blender to Three.js](blender-gltf.md)
  when shipping a GLB.
- Inspect a lit plane, sphere and the target mesh. Check UVs, repeat seams, grazing
  highlights, relief direction and the actual interaction. Disable maps individually
  to confirm their contribution. Neutral white AO or roughness can show no difference.
  Compare 2K with 4K at delivery distance and measure GPU use before shipping.
  The report checks decoded RGB data only. It cannot certify art direction, alpha,
  seamless tiling or the correctness of the final scene.
