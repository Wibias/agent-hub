import argparse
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


def main():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description="Compare views of the Signal Chamber .blend")
    parser.add_argument("out", type=Path, help="New scratch output directory")
    parser.add_argument("--sides", action="store_true", help="Also render two lateral working views")
    parser.add_argument("--carrier", action="store_true", help="Also compare a rebuilt carrier at the same room camera")
    options = parser.parse_args(args)
    out = options.out.resolve()
    source = Path(__file__).resolve().parent
    if out == source or source in out.parents:
        raise SystemExit("Choose a scratch directory outside the example")
    scene = bpy.context.scene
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
