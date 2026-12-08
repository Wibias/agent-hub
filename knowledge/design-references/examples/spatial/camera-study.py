import argparse
import json
from math import radians
from pathlib import Path
import sys

import bpy
from mathutils import Quaternion, Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from export_plane import export


def rebuild_carrier(scene, plane, points, right, up, normal, center):
    from make_chamber import box, quad
    previous_body = scene.objects["Cast console body"]
    previous_bezel = scene.objects["Bronze bezel"]
    old_supports = [o for o in scene.objects if o.name.startswith("Console support")]
    if len(old_supports) != 2:
        raise ValueError("Expected the two original Signal Chamber supports")
    for obj in [plane, previous_body, previous_bezel, *old_supports]:
        obj.hide_render = True

    yaw = Quaternion(Vector((0, 0, 1)), radians(14))
    right, up, normal = (yaw @ v for v in (right, up, normal))
    center = center + Vector((0, .08, -.16))
    width = (points[1] - points[0]).length
    height = (points[0] - points[3]).length
    rotation = normal.to_track_quat("Y", "Z").to_euler()
    steel, bronze = previous_body.data.materials[0], previous_bezel.data.materials[0]
    box("Folded console housing", center - normal * .16,
        (width + .34, .27, height + .33), steel, .08, rotation)
    box("Recessed retainer", center - normal * .054,
        (width + .17, .08, height + .17), bronze, .037, rotation)

    for x in (-width * .37, width * .37):
        heel = center + right * x - up * (height * .40) - normal * .275
        box("Floor mounting shoe", (heel.x, heel.y, .076), (.57, .81, .152), bronze, .027)
        box("Stanchion seated against the folded housing", (heel.x, heel.y, (heel.z + .08) * .5),
            (.35, .32, heel.z + .08), steel, .030)
    corners = [center + right * (x * width / 2) + up * (y * height / 2)
               for x, y in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
    return quad("Fitted working face", corners, plane.data.materials[0])



def render_named_views(scene, names, out, max_edge):
    """Render existing cameras, without rebuilding a carrier or saving the scene."""
    if not bpy.data.filepath or "--disable-autoexec" not in sys.argv:
        raise ValueError("Open a trusted .blend with --disable-autoexec before this script")
    if len(set(names)) != len(names) or not 1 <= len(names) <= 12:
        raise ValueError("Choose 1 to 12 distinct authored camera names")
    if not 128 <= max_edge <= 4096:
        raise ValueError("--max-edge must be between 128 and 4096")
    cameras = [scene.objects.get(name) for name in names]
    for name, camera in zip(names, cameras):
        if camera is None or camera.type != "CAMERA":
            raise ValueError(f"No camera named {name!r} in the active scene")
    if scene.render.use_multiview:
        raise ValueError("Named comparisons need a single render view; disable multiview in a scratch copy")
    sequencer = scene.sequence_editor
    if scene.render.use_sequencer and sequencer:
        strips = sequencer.strips if bpy.app.version >= (4, 4, 0) else sequencer.sequences
        if strips:
            raise ValueError("Active sequencer may replace the rendered camera; use a scratch scene without it")
    tree = getattr(scene, "compositing_node_group", None) if bpy.app.version >= (5, 0, 0) else scene.node_tree
    if scene.render.use_compositing:
        mute_file_outputs(tree, set())
    out.mkdir(parents=True, exist_ok=False)
    r = scene.render
    # Rendering re-applies the current frame's bound camera, even for stills.
    for marker in scene.timeline_markers:
        marker.camera = None
    edge = max(r.resolution_x, r.resolution_y)
    percent = min(r.resolution_percentage, 100 * max_edge // edge)
    if percent < 1:
        r.resolution_x = max(4, r.resolution_x * max_edge // edge)
        r.resolution_y = max(4, r.resolution_y * max_edge // edge)
        percent = 100
    r.resolution_percentage = percent
    r.image_settings.file_format = "PNG"
    r.use_file_extension = True
    entries = []
    for index, camera in enumerate(cameras, start=1):
        scene.camera = camera
        name = f"view-{index:02}.png"
        r.filepath = str(out / name)
        bpy.ops.render.render(write_still=True)
        if not (out / name).is_file():
            raise RuntimeError(f"No render produced for {camera.name!r}")
        entries.append({"camera": camera.name, "image": name})
    (out / "views.json").write_text(json.dumps({
        "scene": scene.name, "frame": scene.frame_current,
        "maxEdgeRequested": max_edge, "border": r.use_border,
        "views": entries,
    }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def mute_file_outputs(tree, seen):
    """Keep the compositor look, but prevent authored output nodes writing elsewhere."""
    if tree is None or tree in seen:
        return
    seen.add(tree)
    for node in tree.nodes:
        if node.type == "OUTPUT_FILE":
            node.mute = True
        elif node.type == "GROUP":
            mute_file_outputs(node.node_tree, seen)


def main():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description="Compare authored camera views or run the Signal Chamber example")
    parser.add_argument("out", type=Path, help="New scratch output directory")
    parser.add_argument("--sides", action="store_true", help="Also render two lateral working views")
    parser.add_argument("--carrier", action="store_true", help="Also compare a rebuilt carrier at the same room camera")
    parser.add_argument("--camera", action="append", help="Render an existing named camera; repeat for more views")
    parser.add_argument("--max-edge", type=int, help="Named-view preview edge in pixels (default 960)")
    options = parser.parse_args(args)
    if options.camera and (options.sides or options.carrier):
        parser.error("--camera cannot be combined with example-only --sides or --carrier")
    if options.max_edge is not None and not options.camera:
        parser.error("--max-edge requires --camera")
    out = options.out.resolve()
    source = Path(__file__).resolve().parent
    if out == source or source in out.parents:
        raise SystemExit("Choose a scratch directory outside the example")
    scene = bpy.context.scene
    if options.camera:
        render_named_views(scene, options.camera, out, 960 if options.max_edge is None else options.max_edge)
        return
    camera = scene.objects.get("Workbench")
    plane = scene.objects.get("Signal glass")
    if camera is None or plane is None:
        raise SystemExit("Expected the Signal Chamber Workbench camera and Signal glass")
    bpy.context.view_layer.update()
    points = [plane.matrix_world @ plane.data.vertices[i].co for i in range(4)]
    right = (points[1] - points[0]).normalized()
    up = (points[0] - points[3]).normalized()
    normal = right.cross(up).normalized()
    center = sum(points, Vector((0, 0, 0))) / len(points)
    out.mkdir(parents=True, exist_ok=False)
    scene.cycles.samples = min(scene.cycles.samples, 12)
    scene.render.image_settings.file_format = "WEBP"

    def snapshot(name, camera, face=plane):
        scene.camera = camera
        export(scene, camera, face, [0, 1, 2, 3], out / (name + ".json"))
        scene.render.filepath = str(out / (name + ".webp"))
        bpy.ops.render.render(write_still=True)

    snapshot("context", camera)
    detail = camera.copy()
    detail.data = camera.data.copy()
    detail.name = "Working insert"
    scene.collection.objects.link(detail)
    detail.location = center + normal * 12 + right * 1.15 + up * .45
    detail.rotation_euler = (center - detail.location).to_track_quat("-Z", "Y").to_euler()
    snapshot("working-insert", detail)

    distant = detail.copy()
    distant.data = detail.data.copy()
    distant.name = "Distant working insert"
    scene.collection.objects.link(distant)
    distant.location = center + (detail.location - center) * 1.6
    distant.data.lens = detail.data.lens * 1.6
    snapshot("working-distant", distant)

    if options.sides:
        baseline = detail.location - center
        for name, angle in (("working-left", -24), ("working-right", 24)):
            detail.name = name
            detail.location = center + Quaternion(up, radians(angle)) @ baseline
            detail.rotation_euler = (center - detail.location).to_track_quat("-Z", "Y").to_euler()
            snapshot(name, detail)

    if options.carrier:
        fitted = rebuild_carrier(scene, plane, points, right, up, normal, center)
        snapshot("fitted-carrier", camera, fitted)


if __name__ == "__main__":
    main()
