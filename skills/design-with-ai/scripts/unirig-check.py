"""Check a single trusted UniRig output with the isolated bpy interpreter."""
import math
from pathlib import Path
import sys


def check(path):
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=str(path.resolve(strict=True)))
    mesh, = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    arm = mesh.find_armature()
    if not arm or not any(m.type == "ARMATURE" and m.object == arm for m in mesh.modifiers):
        raise ValueError("No active armature modifier")
    groups = {g.index for g in mesh.vertex_groups if g.name in arm.data.bones}
    weights = [[g.weight for g in v.groups if g.group in groups and g.weight > 0]
               for v in mesh.data.vertices]
    if not weights or not all(1 <= len(row) <= 4 and abs(sum(row)-1) < 1e-4 for row in weights):
        raise ValueError("Incomplete, unnormalized or excessive skin weights")

    def points():
        bpy.context.view_layer.update()
        evaluated = mesh.evaluated_get(bpy.context.evaluated_depsgraph_get())
        return [v.co.copy() for v in evaluated.data.vertices]

    before = points()
    for bone in arm.pose.bones:
        if bone.parent is None:
            continue
        rest = bone.matrix_basis.copy()
        bone.rotation_mode = "XYZ"
        bone.rotation_euler.x += math.radians(15)
        distances = [(x-y).length for x, y in zip(before, points(), strict=True)]
        bone.matrix_basis = rest
        if not all(map(math.isfinite, distances)):
            raise ValueError("Invalid pose coordinates")
        moved = sum(d > 1e-5 for d in distances)
        if 0 < moved < len(distances):
            print(len(arm.data.bones), "bones,", len(weights), "weighted vertices,",
                  bone.name, "moved", moved, "vertices")
            return
    raise ValueError("No localized deformation")


if __name__ == "__main__":
    check(Path(sys.argv[1]))
