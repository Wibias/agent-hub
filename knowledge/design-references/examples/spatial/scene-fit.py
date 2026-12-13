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


def _bounds(points):
    return tuple((min(v[i] for v in points), max(v[i] for v in points)) for i in range(3))


def _separate(bounds_a, bounds_b, epsilon):
    return any(hi_a + epsilon < lo_b or hi_b + epsilon < lo_a
               for (lo_a, hi_a), (lo_b, hi_b) in zip(bounds_a, bounds_b))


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
        bounds = _bounds(vertices)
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
    if first_closed and second_closed and _separate(bounds_a, bounds_b, epsilon):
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


def _names(names):
    if (not isinstance(names, list) or not all(isinstance(n, str) and n.strip() for n in names)
            or len(set(names)) != len(names)):
        raise ValueError("expected a list of unique object names")
    return names


def _world_bounds(obj, matrix):
    corners = [matrix @ Vector(v) for v in obj.bound_box]
    if obj.is_evaluated and all(math.isfinite(x) for v in corners for x in v):
        return _bounds(corners)
    return None


def _curve_proxy(inst, source, graph):
    """Blender may emit a beveled curve's own evaluated surface as a mesh instance."""
    if (source is None or source.type != "CURVE" or inst.object.type != "MESH"
            or inst.object.original != source):
        return False
    direct = source.evaluated_get(graph)
    if (inst.parent != direct or inst.instance_object != direct
            or any(tuple(a) != tuple(b) for a, b in zip(inst.matrix_world, direct.matrix_world))):
        return False

    def geometry(mesh):
        mesh.calc_loop_triangles()
        return [tuple(v.co) for v in mesh.vertices], [tuple(t.vertices) for t in mesh.loop_triangles]

    try:
        mesh = direct.to_mesh()
        return mesh is not None and bool(mesh.polygons) and geometry(mesh) == geometry(inst.object.data)
    except RuntimeError:
        return False
    finally:
        direct.to_mesh_clear()


def _sample(scene, members, expected, allowed, eps):
    graph = bpy.context.evaluated_depsgraph_get()
    surfaces = {"MESH", "CURVE", "SURFACE", "FONT"}
    objects = {o.name: o for o in scene.objects
               if o.type in surfaces and o.visible_get()}
    names = sorted(objects)
    issues = [f"{n}: expected visible geometry in the active view layer"
              for n in sorted(expected - objects.keys())]
    if len(objects) < 2:
        issues.append("No second visible object to check")

    bounds = {}
    for name, obj in objects.items():
        evaluated = obj.evaluated_get(graph)
        if evaluated.type == "MESH" and not evaluated.data.polygons:
            issues.append(f"{name}: evaluated surface is empty")
            continue
        extent = _world_bounds(evaluated, evaluated.matrix_world)
        if extent is None:
            issues.append(f"{name}: evaluated bounds unavailable")
            continue
        bounds[name] = extent

    for inst in graph.object_instances:
        if not inst.is_instance or not inst.show_self or inst.object.type not in surfaces:
            continue
        extent = _world_bounds(inst.object, inst.matrix_world)
        if extent is not None and all(_separate(bounds[n], extent, eps) for n in members if n in bounds):
            continue
        if not _curve_proxy(inst, objects.get(inst.object.name), graph):
            issues.append(f"{inst.object.name}: realize nearby instance before testing")

    candidates = set()
    for part in members:
        if part in bounds:
            for other in bounds:
                if part != other and not _separate(bounds[part], bounds[other], eps):
                    candidates.add(tuple(sorted((part, other))))

    trees = {}
    for name in sorted((expected & bounds.keys()) | {n for pair in candidates for n in pair}):
        obj = objects[name]
        if obj.hide_render or any(m.show_viewport != m.show_render for m in obj.modifiers):
            issues.append(f"{name}: viewport and render visibility or modifiers differ")
        try:
            mesh = Mesh.from_object(obj, graph)
            trees[name] = mesh.at(), mesh.closed, len(mesh.shells) == 1
        except (RuntimeError, ValueError) as error:
            issues.append(f"{name}: {error}")
            continue
        if not mesh.closed and name in expected:
            issues.append(f"{name}: not a closed solid")

    pairs = []
    for a, b in sorted(candidates):
        if a not in trees or b not in trees:
            continue
        tree_a, closed_a, single_a = trees[a]
        tree_b, closed_b, single_b = trees[b]
        # Blender may pad a curve's object bounds well beyond its actual bevel.
        # Reject disjoint evaluated surfaces before an open edge makes a pair unknown.
        if _separate(tree_a[2], tree_b[2], eps):
            continue
        result = relation(tree_a, tree_b, closed_a, closed_b, eps)
        pair = {"pair": [a, b], "result": result}
        # One shell's allowed overlap can otherwise mask containment of another.
        if (result == "surface_overlap" and (a, b) in allowed
                and closed_a and closed_b and single_a and single_b):
            pair["reason"] = allowed[a, b]
        pairs.append(pair)
    return {"objects": names, "pairs": pairs, "issues": issues}


def _evaluated(spec, scene, eps):
    if not isinstance(spec, dict):
        raise ValueError("evaluated must be an object")
    members = _names(spec.get("members"))
    first, last, steps = spec.get("first"), spec.get("last"), spec.get("substeps", 1)
    limits = scene.bl_rna.properties["frame_current"]
    if (not members or any(type(v) is not int for v in (first, last, steps)) or steps < 1
            or not limits.hard_min <= first <= last <= limits.hard_max):
        raise ValueError("expected members, integer first <= last and positive integer substeps")
    samples = (last - first) * steps + 1
    if samples > 10_000:
        raise ValueError("evaluated range exceeds 10,000 samples; split the frame range")
    expected = set(members) | set(_names(spec.get("expected", [])))
    allowed = {}
    contacts = spec.get("allowed_contacts", [])
    if not isinstance(contacts, list) or not all(isinstance(entry, dict) for entry in contacts):
        raise ValueError("allowed_contacts must be an array of objects")
    for entry in contacts:
        pair = tuple(sorted(_names(entry.get("pair"))))
        reason = entry.get("reason")
        if (len(pair) != 2 or not set(pair).intersection(members) or pair in allowed
                or not isinstance(reason, str) or not reason.strip()):
            raise ValueError("contact requires one unique member pair and a reason")
        allowed[pair] = reason
        expected.update(pair)

    report = {"domain": "VIEWPORT", "view_layer": bpy.context.view_layer.name, "members": members,
              "first": first, "last": last, "substeps": steps, "samples": [], "findings": [], "issues": []}
    # On a negative frame Blender can return a negative subframe even though
    # frame_set accepts only nonnegative offsets.
    original = scene.frame_current + scene.frame_subframe
    try:
        for i in range(samples):
            frame, offset = divmod(i, steps)
            scene.frame_set(first + frame, subframe=offset / steps)
            actual = scene.frame_current + scene.frame_subframe
            pose = {"frame": math.floor(actual), "subframe": actual % 1}
            sample = _sample(scene, members, expected, allowed, eps)
            if abs(actual - (first + i / steps)) >= .5 / steps:
                sample["issues"].append("Scene time could not resolve the requested substep")
            findings = [p for p in sample["pairs"] if p["result"] != "no_hit" and "reason" not in p]
            hit = any(p["result"] in {"surface_overlap", "containment"} for p in findings)
            status = "hit" if hit else "unverified" if findings or sample["issues"] else "no_hit"
            report["samples"].append({**pose, **sample, "status": status})
            report["findings"].extend({**pose, **p} for p in findings)
            report["issues"].extend({**pose, "message": msg} for msg in sample["issues"])
    finally:
        scene.frame_set(math.floor(original), subframe=original % 1)
    report["status"] = max((s["status"] for s in report["samples"]),
                           key=("no_hit", "unverified", "hit").index)
    return report


def inspect(config, scene=None):
    """Run rest-frame probes first; optional animation sampling restores the source frame."""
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
    if "evaluated" in config:
        report["evaluated"] = _evaluated(config["evaluated"], scene, eps)
    return report


def main(args):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("config", type=Path, help="JSON with motions, sections and/or evaluated frames")
    opt = parser.parse_args(args)
    config = json.loads(opt.config.read_text(encoding="utf-8-sig"))
    print(json.dumps(inspect(config), indent=2, allow_nan=False))


if __name__ == "__main__":
    main(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
