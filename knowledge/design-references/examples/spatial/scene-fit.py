"""Read-only mesh probes for Blender scene authoring, not a simulator or acceptance gate."""
import argparse
import json
import math
import sys
from dataclasses import dataclass
from pathlib import Path

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree


@dataclass
class Mesh:
    vertices: list
    triangles: list
    shells: list
    closed: bool

    @classmethod
    def from_object(cls, obj, depsgraph):
        evaluated = obj.evaluated_get(depsgraph)
        mesh = evaluated.to_mesh()
        if mesh is None:
            raise ValueError(f"{obj.name}: expected an evaluated surface")
        try:
            mesh.calc_loop_triangles()
            vertices = [evaluated.matrix_world @ v.co for v in mesh.vertices]
            triangles = [tuple(t.vertices) for t in mesh.loop_triangles]
        finally:
            evaluated.to_mesh_clear()
        if not triangles:
            raise ValueError(f"{obj.name}: evaluated surface is empty")
        edges = {}
        adjacent = {}
        closed = True
        for a, b, c in triangles:
            closed &= (vertices[b] - vertices[a]).cross(vertices[c] - vertices[a]).length_squared > 0
            for i, j in ((a, b), (b, c), (c, a)):
                adjacent.setdefault(i, set()).add(j)
                adjacent.setdefault(j, set()).add(i)
                edge = tuple(sorted((i, j)))
                count, winding = edges.get(edge, (0, 0))
                edges[edge] = (count + 1, winding + (1 if i < j else -1))
        remaining = set(adjacent)
        shells = []
        while remaining:
            i = remaining.pop()
            shells.append(i)
            todo = [i]
            while todo:
                for j in adjacent[todo.pop()] & remaining:
                    remaining.remove(j)
                    todo.append(j)
        closed &= all(e == (2, 0) for e in edges.values())
        return cls(vertices, triangles, shells, closed)

    def at(self, transform=None):
        vertices = self.vertices if transform is None else [transform @ v for v in self.vertices]
        bounds = tuple((min(v[i] for v in vertices), max(v[i] for v in vertices)) for i in range(3))
        return (BVHTree.FromPolygons(vertices, self.triangles, all_triangles=True),
                [vertices[i] for i in self.shells], bounds)


def _inside(point, bvh, epsilon):
    """Three independent ray-parity observations; disagreement stays unknown."""
    closest, _, _, distance = bvh.find_nearest(point)
    if closest is None or distance <= epsilon:
        return None
    votes = []
    for direction in ((1, .283, .517), (.419, -1, .731), (-.617, .239, 1)):
        direction = Vector(direction).normalized()
        cursor = point
        count = 0
        # The cap protects a pathological mesh/numerical stall; never call that clear.
        for _ in range(512):
            hit, _, _, _ = bvh.ray_cast(cursor, direction)
            if hit is None:
                votes.append(count % 2 == 1)
                break
            following = hit + epsilon * direction
            if (following - cursor).dot(direction) <= 0:
                return None
            cursor = following
            count += 1
        else:
            return None
    return votes[0] if votes[0] == votes[1] == votes[2] else None


def relation(first, second, first_closed, second_closed, epsilon):
    """Distinguish surface intersections, containment, and unsupported negatives."""
    a, points_a, bounds_a = first
    b, points_b, bounds_b = second
    # Separation is conclusive on one axis. Otherwise inspect the actual
    # triangles: overlapping bounds alone say nothing about a pocket or void.
    if first_closed and second_closed and any(
        hi_a + epsilon < lo_b or hi_b + epsilon < lo_a
        for (lo_a, hi_a), (lo_b, hi_b) in zip(bounds_a, bounds_b)
    ):
        return "no_hit"
    if a.overlap(b):
        return "surface_overlap"
    if not first_closed or not second_closed:
        return "surface_only"
    checks = [_inside(v, b, epsilon) for v in points_a] + [
        _inside(v, a, epsilon) for v in points_b
    ]
    if True in checks:
        return "containment"
    if None in checks:
        return "ambiguous"
    return "no_hit"


def _number(value):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        raise ValueError("expected a finite number")
    return float(value)


def axis_frame(origin, axis):
    """Local axis of a named Empty, mapped to world including parent transforms."""
    pivot = origin.translation.copy()
    offset = origin.to_3x3() @ Vector([_number(n) for n in axis])
    if len(offset) != 3 or not all(math.isfinite(x) for x in offset) or offset.length == 0:
        raise ValueError("axis must map to a finite, non-zero world-space vector")
    return pivot, offset.normalized()


def motion_at(kind, value, pivot, axis):
    if kind == "slide":
        return Matrix.Translation(axis * value)
    if kind == "hinge":
        return Matrix.Translation(pivot) @ Matrix.Rotation(math.radians(value), 4, axis) @ Matrix.Translation(-pivot)
    raise ValueError("motion kind must be hinge or slide")


def inspect(config, scene=None):
    """Inspect one rest frame. This does not move, keyframe or save source objects."""
    scene = scene or bpy.context.scene
    if scene != bpy.context.scene:
        raise ValueError("the scene must be the current evaluated scene")
    eps = _number(config.get("epsilon", 1e-6))
    if eps <= 0:
        raise ValueError("epsilon must be positive (in Blender units)")
    depsgraph = bpy.context.evaluated_depsgraph_get()
    meshes, fixed = {}, {}

    def scene_object(name):
        obj = scene.objects.get(name)
        if obj is None:
            raise ValueError(f"Object not in current scene: {name}")
        return obj

    def mesh(name):
        if name not in meshes:
            meshes[name] = Mesh.from_object(scene_object(name), depsgraph)
        return meshes[name]

    def tree(name):
        if name not in fixed:
            fixed[name] = mesh(name).at()
        return fixed[name]

    def marker(name):
        return scene_object(name).evaluated_get(depsgraph).matrix_world

    report = {"scene": scene.name, "frame": scene.frame_current, "epsilon": eps,
              "motions": [], "sections": []}
    for spec in config.get("motions", []):
        moving, obstacles = spec["moving"], spec["obstacles"]
        if not moving or not obstacles or set(moving) & set(obstacles):
            raise ValueError("motion requires nonempty, disjoint moving and obstacle lists")
        if len(set(moving)) != len(moving) or len(set(obstacles)) != len(obstacles):
            raise ValueError("object names must be unique within each assembly list")
        values = [_number(v) for v in spec["values"]]
        if len(values) < 2:
            raise ValueError("provide at least two pose values including the intended endpoints")
        pivot, axis = axis_frame(marker(spec["origin"]), spec.get("axis", [0, 0, 1]))
        motion = {"name": spec["name"], "kind": spec["kind"], "axis_world": list(axis),
                  "pivot_world": list(pivot), "samples": []}
        for value in values:
            transform = motion_at(spec["kind"], value, pivot, axis)
            pairs = []
            for part in moving:
                moved = mesh(part).at(transform)
                for obstacle in obstacles:
                    result = relation(moved, tree(obstacle), mesh(part).closed, mesh(obstacle).closed, eps)
                    pairs.append({"moving": part, "obstacle": obstacle, "result": result})
            motion["samples"].append({"value": value, "pairs": pairs})
        report["motions"].append(motion)

    for spec in config.get("sections", []):
        start = marker(spec["start"]).translation
        end = marker(spec["end"]).translation
        delta = end - start
        if delta.length <= eps:
            raise ValueError("section start and end must differ")
        direction = delta.normalized()
        hits = {}
        for name in spec["targets"]:
            hit, normal, _, distance = tree(name)[0].ray_cast(start, direction, delta.length)
            hits[name] = None if hit is None else {
                "distance": distance, "position_world": list(hit), "normal_world": list(normal),
            }
        ordered = sorted((info["distance"], name) for name, info in hits.items() if info)
        report["sections"].append({
            "name": spec["name"], "start_world": list(start), "end_world": list(end),
            "hits": hits,
            "surface_spacing": [
                {"from": a[1], "to": b[1], "distance": b[0] - a[0]}
                for a, b in zip(ordered, ordered[1:])
            ],
        })
    return report


def main(args):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("config", type=Path, help="JSON with motions and/or sections")
    opt = parser.parse_args(args)
    config = json.loads(opt.config.read_text(encoding="utf-8-sig"))
    print(json.dumps(inspect(config), indent=2, allow_nan=False))


if __name__ == "__main__":
    main(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
