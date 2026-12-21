"""Run with blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python cloth-study.py."""
import json
import math


def flag(scene, name="Pinned fabric", across=20, down=12):
    """Build a new metre-scale sheet pinned on the left. The caller owns the scene."""
    import bpy
    if not (2 <= across <= 128 and 2 <= down <= 128):
        raise ValueError("Check grid resolution")
    stride = across+1
    vertices = [(1.5*x/across, 0.02*math.sin(6*x/across), 2-y/down)
                for y in range(down+1) for x in range(stride)]
    faces = [(a, a+stride, a+stride+1, a+1)
             for y in range(down) for a in range(y*stride, y*stride+across)]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    sheet = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(sheet)
    pins = sheet.vertex_groups.new(name="Pins")
    pins.add(list(range(0, len(vertices), stride)), 1.0, "REPLACE")
    fabric = sheet.modifiers.new(name="Cloth", type="CLOTH")
    fabric.settings.vertex_group_mass = pins.name
    fabric.settings.quality = 6
    fabric.point_cache.frame_start = scene.frame_start
    fabric.point_cache.frame_end = scene.frame_end
    return sheet


def study():
    import bpy
    if not bpy.app.background or bpy.data.filepath:
        raise RuntimeError("Run the study in a fresh background process")
    scene = bpy.context.scene
    scene.frame_start, scene.frame_end = 1, 36
    sheet = flag(scene)
    reference = [v.co.copy() for v in sheet.data.vertices]
    peak = drift = 0.0
    for frame in range(1, 37):
        scene.frame_set(frame)
        obj = sheet.evaluated_get(bpy.context.evaluated_depsgraph_get())
        deltas = [(v.co-r).length for v, r in zip(obj.data.vertices, reference, strict=True)]
        if not all(map(math.isfinite, deltas)):
            raise ValueError("Invalid simulation")
        drift = max(drift, *deltas[::21])
        peak = max(peak, deltas[-1])
    if drift > 0.002 or peak < 0.1:
        raise RuntimeError((drift, peak))
    print(json.dumps({"frames": 36, "pin_drift_m": drift, "corner_displacement_m": peak}))


if __name__ == "__main__":
    study()
