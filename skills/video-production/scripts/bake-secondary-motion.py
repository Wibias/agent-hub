"""Evaluate pinned Blender cloth against a moving collider in a disposable scene."""
import bpy
import numpy as np
from pathlib import Path
import sys


def surface(obj, graph):
    evaluated = obj.evaluated_get(graph)
    mesh = evaluated.to_mesh()
    try:
        mesh.calc_loop_triangles()
        points = np.array([tuple(evaluated.matrix_world @ v.co) for v in mesh.vertices])
        faces = np.array([tuple(t.vertices) for t in mesh.loop_triangles], dtype=np.int32)
        return points, faces
    finally:
        evaluated.to_mesh_clear()


def sample(body, cloth, output):
    scene = bpy.context.scene
    if (body == cloth or body.type != 'MESH' or cloth.type != 'MESH' or
            scene.frame_end <= scene.frame_start or scene.unit_settings.scale_length != 1):
        raise ValueError("Need distinct meshes and a metre timeline")
    if not any(m.type == 'COLLISION' and m.show_viewport for m in body.modifiers):
        raise ValueError("Missing body collider")
    sim, = [m for m in cloth.modifiers if m.type == 'CLOTH' and m.show_viewport]
    cache = sim.point_cache
    if (cache.frame_start != scene.frame_start or cache.frame_end < scene.frame_end or
            not sim.collision_settings.use_collision or not sim.settings.vertex_group_mass):
        raise ValueError("Check pins, collisions and simulation range")
    frames = []
    for frame in range(scene.frame_start, scene.frame_end+1):
        scene.frame_set(frame)
        graph = bpy.context.evaluated_depsgraph_get()
        a, fa = surface(body, graph)
        b, fb = surface(cloth, graph)
        triangles = np.vstack((fa, fb+len(a)))
        if not frames:
            faces, split = triangles, len(a)
        if split != len(a) or not np.array_equal(faces, triangles):
            raise ValueError("Changing topology")
        frames.append(np.vstack((a, b)))
    vertices = np.stack(frames)
    if not np.isfinite(vertices).all() or np.array_equal(vertices[:, split:], np.broadcast_to(
            vertices[0, split:], vertices[:, split:].shape)):
        raise ValueError("Invalid or stationary cloth")
    with output.open("xb") as stream:
        np.savez(stream, vertices=vertices, faces=faces, body_count=split, start=scene.frame_start)


if __name__ == "__main__":
    body, cloth, path = sys.argv[sys.argv.index("--")+1:]
    sample(bpy.context.scene.objects[body], bpy.context.scene.objects[cloth], Path(path))
