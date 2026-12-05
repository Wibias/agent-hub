"""Export four planar mesh vertices as normalized screen coordinates.

Select an explicit camera and mesh in each invocation. Corner indices refer
to base mesh vertices with no geometry-changing modifiers. Blender uses
bottom-left normalized coordinates; DOM uses top-left. This file may be
imported by another Blender Python scene generator.
"""
import argparse
import json
from pathlib import Path
import sys

import bpy
from bpy_extras.object_utils import world_to_camera_view


def capture(scene, camera, corners):
    render = scene.render
    if (
        camera.type != "CAMERA"
        or camera.data.type not in {"PERSP", "ORTHO"}
        or scene.camera != camera
        or render.use_border
        or render.pixel_aspect_x != render.pixel_aspect_y
    ):
        raise ValueError("Use the active perspective/orthographic camera and an uncropped square-pixel render")
    if len(corners) != 4:
        raise ValueError("Expected world-space corners ordered TL TR BR BL")
    normal = (corners[1] - corners[0]).cross(corners[3] - corners[0])
    if normal.length == 0:
        raise ValueError("Expected a non-degenerate plane")
    span = max((corner - corners[0]).length for corner in corners)
    if abs(normal.normalized().dot(corners[2] - corners[0])) > 1e-6 * span:
        raise ValueError("Corners must be coplanar")
    # Scene generators and animation can change camera/object transforms.
    # Call view_layer.update() before reading the world-space vertices.
    points = []
    for corner in corners:
        x, y, depth = world_to_camera_view(scene, camera, corner)
        if not (camera.data.clip_start < depth < camera.data.clip_end and 0 <= x <= 1 and 0 <= y <= 1):
            raise ValueError("Every corner must be in the camera frustum")
        points.append([x, 1 - y])
    for i in range(4):
        a, b, c = (points[(i + delta) % 4] for delta in range(3))
        turn = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])
        if turn < 1e-6:
            raise ValueError("Projected corners must be strictly convex and ordered TL TR BR BL")
    return {
        "camera": camera.name,
        "width": render.resolution_x * render.resolution_percentage // 100,
        "height": render.resolution_y * render.resolution_percentage // 100,
        "corners": points,
    }


def export(scene, camera, mesh, indices, destination):
    if (mesh.type != "MESH" or mesh.modifiers or mesh.data.shape_keys or
            len(indices) != 4 or len(set(indices)) != 4):
        raise ValueError("Use an unmodified mesh without shape keys and four distinct vertex indices")
    if not all(0 <= index < len(mesh.data.vertices) for index in indices):
        raise ValueError("Vertex index outside mesh")
    bpy.context.view_layer.update()
    corners = [mesh.matrix_world @ mesh.data.vertices[index].co for index in indices]
    data = capture(scene, camera, corners)
    Path(destination).write_text(json.dumps(data, indent=2, allow_nan=False) + "\n", encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--camera", required=True, help="Name of the active render camera")
    parser.add_argument("--mesh", required=True, help="Name of the plane’s unmodified mesh")
    parser.add_argument("--vertices", nargs=4, type=int, required=True, metavar=("TL", "TR", "BR", "BL"))
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    scene = bpy.context.scene
    export(scene, scene.objects[args.camera], scene.objects[args.mesh], args.vertices, args.out)


if __name__ == "__main__":
    main()
