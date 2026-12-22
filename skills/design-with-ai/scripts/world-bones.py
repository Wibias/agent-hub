"""Sample evaluated Blender joint frames for unmodified Y-up glTF skeletons."""
import bpy
import json
from mathutils import Matrix
from pathlib import Path
import sys


def capture(armature, root):
    scene = bpy.context.scene
    if scene.unit_settings.scale_length != 1 or scene.frame_end <= scene.frame_start:
        raise ValueError("Expected metre scene and nonempty animation")
    basis = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))
    rows = []
    for frame in range(scene.frame_start, scene.frame_end + 1):
        scene.frame_set(frame)
        obj = armature.evaluated_get(bpy.context.evaluated_depsgraph_get())
        points, rotations = {}, {}
        for bone in obj.pose.bones:
            world = basis @ obj.matrix_world @ bone.matrix
            axes = world.to_3x3()
            if axes.determinant() <= 0 or not axes.is_orthogonal or max(abs(s-1) for s in axes.to_scale()) > .0001:
                raise ValueError("Expected unscaled right-handed bone frames")
            points[bone.name] = list(world.translation)
            q = world.to_quaternion()
            rotations[bone.name] = [q.x, q.y, q.z, q.w]
        t = (frame-scene.frame_start)*scene.render.fps_base/scene.render.fps
        rows.append(dict(t=t, root=points[root], points=points, rotations=rotations, stance=[]))
    return rows


if __name__ == "__main__":
    name, root, output = sys.argv[sys.argv.index('--')+1:]
    rows = capture(bpy.context.scene.objects[name], root)
    with Path(output).open('x') as stream:
        json.dump(rows, stream, allow_nan=False)
