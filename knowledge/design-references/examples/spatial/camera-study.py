import argparse
from math import radians
from pathlib import Path
import sys

import bpy
from mathutils import Quaternion, Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from export_plane import export


def main():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description="Compare views of the Signal Chamber .blend")
    parser.add_argument("out", type=Path, help="New scratch output directory")
    parser.add_argument("--sides", action="store_true", help="Also render two lateral working views")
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

    def snapshot(name, camera):
        scene.camera = camera
        export(scene, camera, plane, [0, 1, 2, 3], out / (name + ".json"))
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


if __name__ == "__main__":
    main()
