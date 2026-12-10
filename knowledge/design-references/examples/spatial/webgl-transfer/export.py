"""Cycles -> glTF and linear static lightmaps for a trusted Blender scene."""
import argparse
from fnmatch import fnmatchcase
import json
import math
from pathlib import Path
import re
import shutil
import sys
import bpy
from mathutils import Vector
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from atlas import pack, tile_size
from partition import export_partition, probe_transitions

def cli():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("out", type=Path)
    p.add_argument("--camera", default="Work")
    p.add_argument("--size", default=128, type=int)
    p.add_argument("--samples", default=16, type=int)
    p.add_argument("--reference", action="store_true")
    p.add_argument("--width", type=int, help="Override reference width, preserving camera aspect")
    p.add_argument("--probe", type=int, metavar="WIDTH",
                   help="Capture an equirectangular EXR from 'Reflection Origin'")
    p.add_argument("--environment", type=Path, help="Use an authored linear equirectangular EXR")
    p.add_argument("--receiver", action="append", default=[], help="Bake only static meshes matching these case-sensitive glob patterns (repeatable)")
    p.add_argument("--atlas", type=int, metavar="MAX_PAGE", help="Pack zone-local EXR lightmaps into pages")
    p.add_argument("--texels-per-meter", type=float, help="Adapt tile from world area; --size is the ceiling")
    p.add_argument("--zone-probes", type=int, metavar="PROBE_WIDTH",
                   help="Capture local reflection probes from annotated Empty objects")
    p.add_argument("--material-webp", type=int, metavar="QUALITY",
                   help="Opt-in glTF material WebP; leave HDR irradiance and probes as linear EXR")
    p.add_argument("--tile-comparison", type=Path,
                   help="Write an unatlased comparison from the exact same bake to a second new directory")
    p.add_argument("--webp-comparison", type=Path,
                   help="Write an optional material-WebP variant from the same lighting assets")
    p.add_argument("--partition", action="store_true", help="Export opt-in authored room packages in the same manifest")
    p.add_argument("--ktx-profile", choices=("off", "etc1s", "uastc"), default="off")
    p.add_argument("--ktx-quality", type=int, default=85, help="Higher-quality profile for opted-in material color")
    p.add_argument("--mobile-texture-size", type=int, metavar="MAX_DIM")
    p.add_argument("--ktx-cli", type=Path, help="Optional trusted Khronos CLI for UASTC full mip chains")
    p.add_argument("--ktx-cli-sha256")
    p.add_argument("--ktx-cli-library-sha256", help="Khronos ktx.dll pin on Windows")
    p.add_argument("--geometry-compression", choices=("off", "draco"), default="off")
    p.add_argument("--gpu", action="store_true", help="OptiX instead of default CPU")
    a = p.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    if not 32 <= a.size <= 1024 or a.size & (a.size - 1):
        p.error("--size must be a power of two between 32 and 1024")
    if not 1 <= a.samples <= 4096:
        p.error("--samples must be between 1 and 4096")
    if a.probe is not None and not 64 <= a.probe <= 2048:
        p.error("--probe must be 64–2048 pixels wide")
    if a.width is not None and not 128 <= a.width <= 4096:
        p.error("--width must be 128–4096 pixels")
    if a.atlas is not None and (not 64 <= a.atlas <= 4096 or a.atlas & (a.atlas - 1)):
        p.error("--atlas must be a power of two in 64-4096")
    if a.texels_per_meter is not None and (not math.isfinite(a.texels_per_meter) or a.texels_per_meter <= 0):
        p.error("--texels-per-meter must be finite and positive")
    if a.zone_probes is not None and not 64 <= a.zone_probes <= 1024:
        p.error("--zone-probes must be 64-1024 pixels wide")
    if a.material_webp is not None and not 1 <= a.material_webp <= 100:
        p.error("--material-webp expects a quality of 1-100")
    if a.webp_comparison and not a.material_webp:
        p.error("--webp-comparison requires --material-webp QUALITY")
    if a.tile_comparison and not a.atlas:
        p.error("--tile-comparison requires --atlas")
    if not 1 <= a.ktx_quality <= 100:
        p.error("--ktx-quality expects 1–100")
    if (a.ktx_cli or a.ktx_cli_sha256 or a.ktx_cli_library_sha256) and (
            a.ktx_profile!="uastc" or not a.ktx_cli or not a.ktx_cli_sha256):
        p.error("Khronos CLI requires UASTC, explicit executable and SHA256")
    if a.mobile_texture_size is not None and (not 64 <= a.mobile_texture_size <= 4096 or
            not a.partition or a.ktx_profile == "off"):
        p.error("--mobile-texture-size expects 64–4096 with --partition and --ktx-profile")
    if (a.ktx_profile != "off" or a.geometry_compression != "off") and not a.partition:
        p.error("Production codec options require --partition")
    if a.partition and (a.material_webp or a.webp_comparison or a.tile_comparison):
        p.error("Keep small-scene comparison flags separate from production package encoding")
    if a.environment and a.probe:
        p.error("specify either --probe or --environment")
    return a

def axis(v):
    return [v.x, v.z, -v.y]

def keyed(owner):
    data = getattr(owner, "animation_data", None)
    return bool(data and (data.action or any(t.strips and not t.mute for t in data.nla_tracks) or data.drivers))


def moves_with_authoring(obj):
    while obj:
        if keyed(obj) or keyed(getattr(obj.data, "shape_keys", None)):
            return True
        if obj.type == "MESH":
            for modifier in obj.modifiers:
                if modifier.type == "ARMATURE" and modifier.object and keyed(modifier.object):
                    return True
        obj = obj.parent
    return False


def role(obj):
    motion = moves_with_authoring(obj)
    while obj:
        r = obj.get("dwa_role")
        if r is not None:
            if r not in {"static", "dynamic", "neutral"}:
                raise ValueError(f"{obj.name}: invalid dwa_role {r!r}")
            return "dynamic" if motion else r
        obj = obj.parent
    return "dynamic" if motion else "neutral"

def make_uv(obj):
    uv = obj.data.uv_layers
    if not uv:
        uv.new(name="UVMap")
    old_index = uv.active_index
    old_render = next((p.name for p in uv if p.active_render), uv[0].name)
    if "DWA_Lightmap" in uv:
        return uv.find("DWA_Lightmap")
    if len(uv) > 3:
        raise ValueError(f"{obj.name}: no spare TEXCOORD in the range 1–3")
    uv.new(name="DWA_Lightmap")
    idx = uv.find("DWA_Lightmap")
    uv.active_index = idx
    bpy.ops.object.mode_set(mode="EDIT")
    try:
        bpy.ops.mesh.reveal(select=True)
        bpy.ops.mesh.select_all(action="SELECT")
        result = bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.055,
                                 margin_method="FRACTION", correct_aspect=True)
        if "FINISHED" not in result:
            raise RuntimeError(f"{obj.name}: lightmap UV projection did not finish")
    finally:
        bpy.ops.object.mode_set(mode="OBJECT")
        uv.active_index = old_index
        uv[old_render].active_render = True
    if not any(poly.area>0 and any(uv[idx].uv[i].vector.length_squared>0 for i in poly.loop_indices)
               for poly in obj.data.polygons):
        raise ValueError(f"{obj.name}: lightmap UV projection produced no usable face")
    return idx

def save_linear_exr(image, path):
    # Image.save() may use the image file defaults (including an sRGB transfer).
    # Make the irradiance contract explicit; half-float ZIP remains linear.
    scene = bpy.context.scene
    settings = scene.render.image_settings
    previous = (settings.file_format, settings.color_mode, settings.color_depth, settings.exr_codec)
    try:
        settings.file_format = "OPEN_EXR"
        settings.color_mode = "RGB"
        settings.color_depth = "16"
        settings.exr_codec = "ZIP"
        image.save_render(str(path), scene=scene)
    finally:
        settings.file_format, settings.color_mode, settings.color_depth, settings.exr_codec = previous


def receiver_size(obj, args):
    if args.texels_per_meter and "dwa_lightmap_size" not in obj:
        evaluated = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
        mesh = evaluated.to_mesh()
        try:
            mesh.transform(evaluated.matrix_world)
            area = sum(p.area for p in mesh.polygons)
        finally:
            evaluated.to_mesh_clear()
        size = tile_size(area, args.texels_per_meter, args.size)
    else:
        size = obj.get("dwa_lightmap_size", args.size)
    if type(size) is not int or not 32 <= size <= 1024 or size & (size - 1):
        raise ValueError(f"{obj.name}: dwa_lightmap_size must be a power of two in 32–1024")
    return size


def bake(obj, id_, out, size):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    if obj.data.users > 1:
        obj.data = obj.data.copy()
    uv = make_uv(obj)
    if not 1 <= uv <= 3:
        raise ValueError(f"{obj.name}: keep authored material UV at index 0")
    im = bpy.data.images.new(id_, width=size, height=size,
                             alpha=False, float_buffer=True, is_data=True)
    im.colorspace_settings.name = "Linear Rec.709"
    original = [(slot,slot.material) for slot in obj.material_slots]
    materials = []
    try:
        if not original:
            obj.data.materials.append(bpy.data.materials.new(id_ + "-default"))
            materials.append(obj.data.materials[0])
        else:
            for slot, mat in original:
                temp = mat.copy() if mat else bpy.data.materials.new(id_ + "-slot")
                materials.append(temp)
                slot.material = temp
        for temp in materials:
            if not temp.use_nodes:
                temp.use_nodes = True
            nodes = temp.node_tree.nodes
            t = nodes.new("ShaderNodeTexImage")
            t.image = im
            nodes.active = t
        result = bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"},
                                     use_clear=True, margin=max(2, size // 64),
                                     use_selected_to_active=False, uv_layer="DWA_Lightmap",
                                     target="IMAGE_TEXTURES")
        if "FINISHED" not in result:
            raise RuntimeError(f"Bake did not finish: {obj.name}")
        obj["dwa_lightmap"] = id_
        relative = f"lightmaps/{id_}.exr"
        save_linear_exr(im, out / relative)
        return dict(id=id_, object=obj.name, path=relative, channel=uv, size=size)
    finally:
        if not original:
            obj.data.materials.clear()
        else:
            for slot, mat in original:
                slot.material = mat
        for temp in set(materials):
            if temp.users == 0:
                bpy.data.materials.remove(temp)
        bpy.data.images.remove(im)

def zone_id(value):
    if not isinstance(value, str) or not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,30}", value):
        raise ValueError(f"Invalid room zone: {value!r}")
    return value


def zone_of(obj):
    while obj:
        if "dwa_zone" in obj:
            return zone_id(obj["dwa_zone"])
        obj = obj.parent
    return "shared"


def atlas_pages(maps, objects, out, cap, pad=4):
    import numpy as np
    staged = []
    for i, page in enumerate(pack(maps, cap, pad), 1):
        w, h = page["width"], page["height"]
        pixels = np.zeros((h, w, 4), dtype=np.float32)
        pixels[:, :, 3] = 1.0
        relative = f"lightmaps/page-{i:04d}.exr"
        for row, x, y in page["entries"]:
            n = row["size"]
            source = out / row["path"]
            tile = bpy.data.images.load(str(source), check_existing=False)
            try:
                tile.colorspace_settings.name = "Non-Color"  # Read numeric EXR samples without a transfer curve.
                raw = np.empty(n * n * 4, dtype=np.float32)
                tile.pixels.foreach_get(raw)
                pixels[y-pad:y+n+pad,x-pad:x+n+pad] = np.pad(
                    raw.reshape((n,n,4)), ((pad,pad),(pad,pad),(0,0)), mode="edge")
            finally:
                bpy.data.images.remove(tile)
            uv = objects[row["object"]].data.uv_layers["DWA_Lightmap"]
            values = np.empty(len(uv.uv) * 2, dtype=np.float32)
            uv.uv.foreach_get("vector", values)
            if not np.all(np.isfinite(values)) or np.any(values < -1e-5) or np.any(values > 1+1e-5):
                raise ValueError(f"{row['object']}: lightmap UV is outside the tile")
            coords = values.reshape((-1, 2))
            coords[:] = (np.clip(coords, 0, 1) * n + [x,y]) / [w,h]
            uv.uv.foreach_set("vector", values)
            staged.append(source)
            row.update(path=relative, rect=[x,y,n,n], width=w, height=h, padding=pad)
        image = bpy.data.images.new(relative, width=w, height=h, alpha=False, float_buffer=True, is_data=True)
        try:
            image.colorspace_settings.name = "Linear Rec.709"
            image.pixels.foreach_set(pixels.reshape(-1))
            image.update()
            save_linear_exr(image, out / relative)
        finally:
            bpy.data.images.remove(image)
    for source in staged:
        source.unlink()


def camera_data(cam, scene):
    d = cam.data
    if d.type not in {"PERSP", "ORTHO"} or d.shift_x or d.shift_y or scene.render.use_border:
        raise ValueError("Selected camera must be perspective/orthographic, uncropped, with no lens shift")
    if scene.render.pixel_aspect_x != scene.render.pixel_aspect_y:
        raise ValueError("Use square render pixels")
    width, height = scene.render.resolution_x, scene.render.resolution_y
    frame = d.view_frame(scene=scene)
    result = dict(name=cam.name, type=d.type, aspect=width / height, near=d.clip_start, far=d.clip_end,
                  position=axis(cam.matrix_world.translation),
                  target=axis(cam.matrix_world @ Vector((0, 0, -1))),
                  up=axis(cam.matrix_world.to_quaternion() @ Vector((0, 1, 0))))
    if d.type == "PERSP":
        result["verticalFovDegrees"] = math.degrees(2 * math.atan(max(abs(v.y / v.z) for v in frame)))
    else:
        result["verticalSize"] = 2 * max(abs(v.y) for v in frame)
    return result

def render_still(s, cam, out, width=None):
    s.camera = cam
    settings = s.render
    if width:
        settings.resolution_y = round(settings.resolution_y * width / settings.resolution_x)
        settings.resolution_x = width
    settings.resolution_percentage = 100
    settings.image_settings.file_format = "PNG"
    settings.image_settings.color_mode = "RGB"
    settings.filepath = str(out / "reference.png")
    result=bpy.ops.render.render(write_still=True)
    if "FINISHED" not in result or not (out/"reference.png").is_file():
        raise RuntimeError("Reference render did not produce reference.png")

def capture_probe(s, origin, out, width, filename="environment.exr"):
    old_camera = s.camera
    settings = s.render
    saved = (settings.resolution_x, settings.resolution_y, settings.resolution_percentage,
             settings.film_transparent, settings.filepath, settings.image_settings.file_format,
             settings.image_settings.color_mode, settings.image_settings.color_depth)
    probe = bpy.data.cameras.new("Temporary capture camera")
    obj = bpy.data.objects.new("Temporary capture camera", probe)
    s.collection.objects.link(obj)
    try:
        probe.type = "PANO"
        probe.panorama_type = "EQUIRECTANGULAR"
        obj.location = origin.matrix_world.translation
        obj.rotation_euler = (math.pi / 2, 0, math.pi / 2)
        s.camera = obj
        settings.resolution_x, settings.resolution_y, settings.resolution_percentage = width, width // 2, 100
        settings.film_transparent = False
        settings.image_settings.file_format = "OPEN_EXR"
        settings.image_settings.color_mode, settings.image_settings.color_depth = "RGB", "16"
        settings.filepath = str(out / filename)
        result=bpy.ops.render.render(write_still=True)
        if "FINISHED" not in result or not (out/filename).is_file():
            raise RuntimeError(f"Reflection capture did not produce {filename}")
    finally:
        s.camera = old_camera
        (settings.resolution_x, settings.resolution_y, settings.resolution_percentage,
         settings.film_transparent, settings.filepath, settings.image_settings.file_format,
         settings.image_settings.color_mode, settings.image_settings.color_depth) = saved
        bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.cameras.remove(probe)

def light_data(obj):
    d = obj.data
    default = d.energy if d.type == "SUN" else d.energy * 0.14
    r = dict(name=obj.name, type=d.type, intensity=float(obj.get("dwa_rt_intensity", default)),
             color=list(d.color), position=axis(obj.matrix_world.translation),
             target=axis(obj.matrix_world @ Vector((0, 0, -1))))
    r["contribution"] = "live" if role(obj) == "dynamic" or obj.get("dwa_live", False) else "baked"
    if obj.get("dwa_shadow", False):
        if r["contribution"] != "live" or d.type != "SPOT":
            raise ValueError(f"{obj.name}: use a separately live spot for the local shadow pass")
        extent = float(obj.get("dwa_shadow_range", 8.0))
        if not math.isfinite(extent) or extent <= 0.1:
            raise ValueError(f"{obj.name}: invalid dwa_shadow_range")
        r["shadowRange"] = extent
    if d.type == "AREA":
        r.update(shape=d.shape, width=d.size, height=d.size_y if d.shape in {"RECTANGLE", "ELLIPSE"} else d.size)
    if d.type == "SPOT":
        r.update(angle=d.spot_size * .5, softness=d.spot_blend)
        if d.use_custom_distance:
            r["distance"] = d.cutoff_distance
    return r

def main():
    args = cli()
    if not bpy.data.filepath or "--disable-autoexec" not in sys.argv:
        raise RuntimeError("Open a trusted .blend with --disable-autoexec")
    s = bpy.context.scene
    cam = s.objects.get(args.camera)
    if not cam or cam.type != "CAMERA":
        raise ValueError(f"Unknown camera: {args.camera}")
    probe = s.objects.get("Reflection Origin") if args.probe else None
    if args.probe and (not probe or probe.type != "EMPTY"):
        raise ValueError("--probe needs an empty named 'Reflection Origin'")
    bpy.context.view_layer.update()
    view = camera_data(cam, s)
    out = args.out.resolve()
    comparison = args.tile_comparison.resolve() if args.tile_comparison else None
    webp_comparison = args.webp_comparison.resolve() if args.webp_comparison else None
    directories = [out]
    for alternate in filter(None, [comparison, webp_comparison]):
        if alternate.exists() or any(alternate in d.parents or d in alternate.parents or alternate == d for d in directories):
            raise ValueError("Choose separate new comparison directories")
        directories.append(alternate)
    s.render.engine = "CYCLES"
    s.cycles.device = "CPU"
    if args.gpu:
        pref = bpy.context.preferences.addons["cycles"].preferences
        pref.compute_device_type = "OPTIX"
        pref.get_devices()
        if not any(d.type == "OPTIX" for d in pref.devices):
            raise RuntimeError("No OptiX device is available")
        for d in pref.devices:
            d.use = d.type == "OPTIX"
        s.cycles.device = "GPU"
    s.cycles.samples = args.samples
    s.cycles.use_denoising = True
    s.render.use_compositing = False
    s.render.use_sequencer = False
    for marker in s.timeline_markers:
        marker.camera = None
    objects = list(bpy.context.view_layer.objects)
    rendered = [o for o in objects if o.type in {"MESH", "CURVE", "FONT", "SURFACE", "META", "VOLUME", "LIGHT"} and not o.hide_render]
    meshes = [o for o in rendered if o.type == "MESH"]
    def export_role(mesh):
        r = role(mesh)
        return "neutral" if r == "static" and args.receiver and not any(
            fnmatchcase(mesh.name, pattern) for pattern in args.receiver) else r
    tagged = [(m, export_role(m)) for m in meshes]
    sizes = {m: receiver_size(m,args) for m,r in tagged if r=="static"}
    if not sizes:
        raise ValueError("Mark at least one visible receiving mesh dwa_role='static'")
    if args.atlas:
        pack([dict(id=m.name,zone=zone_of(m),size=size) for m,size in sizes.items()],args.atlas,4)
    out.mkdir(parents=True, exist_ok=False)
    (out / "lightmaps").mkdir()
    if args.reference:
        render_still(s, cam, out, args.width)
    for m, r in tagged:
        m["dwa_role"] = r
        if "dwa_lightmap" in m:
            del m["dwa_lightmap"]
    # Moving curves, text and emitters also must not appear in the static light.
    dyn = [o for o in rendered if role(o) == "dynamic"]
    for o in rendered:
        if o.type not in {"MESH", "LIGHT"}:
            o["dwa_role"] = "dynamic" if role(o) == "dynamic" else "neutral"
    source_lights = [light_data(o) for o in rendered if o.type == "LIGHT"]
    contribute = {l["name"] for l in source_lights if l["contribution"] == "live"}
    excluded = set(dyn) | {o for o in rendered if o.type == "LIGHT" and o.name in contribute}
    environment, maps, probes = None, [], []
    for m in excluded:
        m.hide_render = True
    try:
        if args.probe:
            capture_probe(s, probe, out, args.probe)
            environment = "environment.exr"
        elif args.environment:
            source = args.environment.resolve(strict=True)
            if source.suffix.lower() != ".exr":
                raise ValueError("Use a linear EXR reflection environment")
            shutil.copyfile(source, out / "environment.exr")
            environment = "environment.exr"
        if args.zone_probes:
            zones = set()
            for origin in sorted(objects, key=lambda o: o.name):
                if "dwa_probe_zone" not in origin:
                    continue
                zone = zone_id(origin["dwa_probe_zone"])
                extent = origin.get("dwa_probe_half_extents", [])
                if origin.type != "EMPTY" or zone in zones or len(extent) != 3 or not all(
                        math.isfinite(v) and v > 0 for v in extent):
                    raise ValueError(f"{origin.name}: ambiguous or invalid local probe")
                zones.add(zone)
                path = f"probe-{zone}.exr"
                capture_probe(s, origin, out, args.zone_probes, path)
                probes.append(dict(zone=zone, path=path, position=axis(origin.matrix_world.translation),
                                   halfExtents=[extent[0], extent[2], extent[1]], width=args.zone_probes,
                                     height=args.zone_probes//2, wireBytes=(out/path).stat().st_size))
            if not probes:
                raise ValueError("--zone-probes requires authored probe empties")
        for i, (obj, tag) in enumerate(tagged, 1):
            if tag == "static":
                if not obj.visible_get():
                    raise ValueError(f"Static receiver '{obj.name}' is not visible in active view layer")
                row = bake(obj, f"irradiance-{i:04d}", out, sizes[obj])
                if args.atlas or args.partition:
                    row["zone"] = zone_of(obj)
                maps.append(row)

    finally:
        for m in excluded:
            m.hide_render = False
    if not maps:
        raise ValueError("Mark at least one visible receiving mesh dwa_role='static'")
    s.camera = cam
    material_export = {} if args.material_webp is None else {
        "export_image_format": "WEBP", "export_image_quality": args.material_webp,
        "export_jpeg_quality": args.material_webp,
    }
    def glb(target, compressed=False):
        status = bpy.ops.export_scene.gltf(filepath=str(target / "scene.glb"), export_format="GLB",
                                          export_cameras=True, export_lights=False, export_extras=True,
                                          use_renderable=True, export_apply=True, export_current_frame=True, export_animations=True,
                                          export_yup=True, export_texcoords=True, **(material_export if compressed else {}))
        if "FINISHED" not in status:
            raise RuntimeError("glTF export failed")
    manifest = dict(version=2, scene="scene.glb", camera=view,
                    render=dict(toneMapping="AgX", exposure=2 ** s.view_settings.exposure,
                                blenderView=s.view_settings.view_transform, blenderLook=s.view_settings.look),
                    maps=maps, environment=environment, lights=source_lights,
                    reference="reference.png" if args.reference else None)
    def write_manifest(target, data):
        (target / "lighting.json").write_text(json.dumps(data, indent=2, allow_nan=False) + "\n", encoding="utf-8")
    if probes:
        manifest["probes"] = probes
        transitions = probe_transitions(objects)
        if transitions:
            manifest["probeTransitions"] = transitions
    if comparison:
        comparison.mkdir(parents=True, exist_ok=False)
        shutil.copytree(out / "lightmaps", comparison / "lightmaps")
        if environment:
            shutil.copyfile(out / environment, comparison / environment)
        for probe_data in probes:
            shutil.copyfile(out/probe_data["path"],comparison/probe_data["path"])
        glb(comparison, compressed=bool(args.material_webp and not webp_comparison))
        write_manifest(comparison, {**manifest, "reference": None})
    if args.atlas:
        atlas_pages(maps, s.objects, out, args.atlas)
    if args.partition:
        for entry in maps:
            entry["wireBytes"]=(out/entry["path"]).stat().st_size
        if environment:
            if args.probe:
                width, height = args.probe, args.probe // 2
            else:
                image = bpy.data.images.load(str(out / environment), check_existing=False)
                try:
                    width, height = image.size
                    if width < 1 or height < 1:
                        raise ValueError("Could not read the authored EXR dimensions")
                finally:
                    bpy.data.images.remove(image)
            manifest["environmentMemory"] = dict(width=width, height=height,
                                                 wireBytes=(out / environment).stat().st_size)
        manifest["partition"] = export_partition(bpy, out, objects, maps, cam, s, args, camera_data, zone_of)
        manifest["scene"] = None
    else:
        glb(out, compressed=bool(args.material_webp and not webp_comparison))
    write_manifest(out, manifest)
    if webp_comparison:
        webp_comparison.mkdir(parents=True, exist_ok=False)
        shutil.copytree(out / "lightmaps", webp_comparison / "lightmaps")
        for file in ([environment] if environment else []) + [p["path"] for p in probes]:
            shutil.copyfile(out / file, webp_comparison / file)
        glb(webp_comparison, compressed=True)
        write_manifest(webp_comparison, {**manifest, "reference": None})
    print(f"DWA transfer: {len(maps)} receivers -> {out}")

if __name__ == "__main__":
    main()
