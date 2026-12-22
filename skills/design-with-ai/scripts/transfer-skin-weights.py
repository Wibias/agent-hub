"""Transfer a proxy skin to a fresh copy of an aligned original in background Blender."""
import argparse
import hashlib
import io
import json
import math
from pathlib import Path
import sys
import zipfile

import bpy
from mathutils.bvhtree import BVHTree

PIN = "e11a037c54ffd0701fb2080c4cdacb4d25f8fce1f9a1df9f3fdb5ed1653fe4bc"


def require(ok, message):
    if not ok:
        raise ValueError(message)


def select(active, *others):
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = active
    for obj in (active, *others):
        obj.select_set(True)
    require(set(bpy.context.selected_objects) == {active, *others}, "Check visibility and selection locks")


def robust(source, target, distance, archive, runtime):
    # Load only the pinned archive in this fresh process. Windows may lock the DLL until exit.
    blob = archive.read_bytes()
    require(hashlib.sha256(blob).hexdigest() == PIN, "Unexpected Robust Weight Transfer archive")
    require("robust_weight_transfer" not in sys.modules, "Use a fresh Blender process")
    runtime.mkdir()
    with zipfile.ZipFile(io.BytesIO(blob)) as package:
        package.extractall(runtime)
    sys.path.insert(0, str(runtime))
    try:
        import robust_weight_transfer as addon
    finally:
        sys.path.pop(0)
    addon.register()
    try:
        select(target)
        settings = bpy.context.scene.robust_weight_transfer_settings
        settings.source_object = source
        settings.group_selection = "ALL_GROUPS"
        settings.max_distance = distance
        settings.flip_vertex_normal = False
        settings.inpaint_mode = "SURFACE"
        settings.enforce_four_bone_limit = False
        require(bpy.ops.object.skin_weight_transfer() == {"FINISHED"}, "Robust transfer failed")
    finally:
        addon.unregister()


def world_surface(obj):
    m = obj.matrix_world
    require(m.to_3x3().determinant() > 0, "Apply mirrored or singular transforms first")
    points = [m @ v.co for v in obj.data.vertices]
    faces = [tuple(p.vertices) for p in obj.data.polygons]
    require(faces and all(math.isfinite(x) for v in points for x in v), "Invalid surface")
    return points, faces


def island(surface, seed):
    points, faces = surface
    require(0 <= seed < len(points), "Invalid donor vertex index")
    adjacent = [set() for _ in points]
    for face in faces:
        for i in face:
            adjacent[i].update(face)
    seen, stack = {seed}, [seed]
    while stack:
        fresh = adjacent[stack.pop()] - seen
        stack.extend(fresh)
        seen.update(fresh)
    index = {old: new for new, old in enumerate(sorted(seen))}
    subset = [tuple(index[i] for i in face) for face in faces if face[0] in seen]
    require(subset, "Seed has no incident face")
    return ([points[i] for i in index], subset), index


def scratch(surface):
    mesh = bpy.data.meshes.new("Transfer")
    mesh.from_pydata(surface[0], [], surface[1])
    mesh.update()
    obj = bpy.data.objects.new("Transfer", mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def rows(obj, names):
    groups = {g.index: g.name for g in obj.vertex_groups if g.name in names}
    for v in obj.data.vertices:
        weights = [(g.weight, groups[g.group]) for g in v.groups if g.group in groups]
        require(all(0 <= w <= 1 for w, _ in weights), f"Invalid weight on {obj.name} vertex {v.index}")
        active = sorted(((w, n) for w, n in weights if w > 0), reverse=True)
        require(active, f"Unweighted {obj.name} vertex {v.index}")
        yield v.index, active


def transfer(src, dst, distance, archive=None, runtime=None, seed=None):
    require(src and dst and src != dst and src.type == dst.type == "MESH", "Select two distinct meshes")
    require(math.isfinite(distance) and distance > 0, "Specify a positive finite world distance")
    require(len(src.modifiers) == 1 and src.modifiers[0].type == "ARMATURE", "Expected one armature modifier")
    mod = src.modifiers[0]
    arm = mod.object
    require(arm and mod.use_vertex_groups and not mod.vertex_group and not mod.use_bone_envelopes,
            "Expected an unmasked vertex group bind")
    require(not mod.use_deform_preserve_volume and not mod.use_multi_modifier, "Use linear skinning")
    require(not dst.modifiers and not dst.constraints and not dst.parent and not dst.animation_data,
            "Use a static unparented original without modifiers or constraints")
    require(arm.data.pose_position == "POSE", "Reset pose and enable Pose Position")
    require(not arm.parent and not arm.constraints and not arm.animation_data, "Use a static root armature")
    bpy.context.view_layer.update()
    for b in arm.pose.bones:
        require(all(abs(x-y) < 1e-5 for r,s in zip(b.matrix, b.bone.matrix_local)
                    for x,y in zip(r,s)), f"Reset pose on {b.name}")
    for obj in (src, dst):
        keys = obj.data.shape_keys
        if keys:
            require(keys.use_relative and not keys.animation_data and not obj.show_only_shape_key
                    and all(k.value == 0 for k in list(keys.key_blocks)[1:]), "Use neutral relative shape keys")
    names = {b.name for b in arm.data.bones if b.use_deform}
    require(not names.intersection(dst.vertex_groups.keys()), "Original already has deform groups")
    surface = world_surface(src)
    remap = None
    if seed is not None:
        surface, remap = island(surface, seed)
    original = world_surface(dst)
    tree = BVHTree.FromPolygons(*surface)
    donor, receiver = scratch(surface), scratch(original)
    worst = 0
    for i, point in enumerate(original[0]):
        _, normal, _, gap = tree.find_nearest(point)
        require(gap is not None and gap <= distance, f"Outside rest distance at vertex {i}: {gap}")
        if not archive:
            require(normal.dot(receiver.data.vertices[i].normal) > 0,
                    f"Opposing or undefined nearest normal at {i}. Check winding and isolate a donor island")
        worst = max(worst, gap)

    # Identity-space scratch meshes isolate base geometry, group names and target masks.
    groups = {g.name: donor.vertex_groups.new(name=g.name) for g in src.vertex_groups if g.name in names}
    for i, weights in rows(src, names):
        if remap is not None:
            if i not in remap:
                continue
            i = remap[i]
        total = sum(w for w, _ in weights)
        for w, name in weights:
            groups[name].add([i], w / total, "REPLACE")
    bpy.context.view_layer.update()
    if archive:
        robust(donor, receiver, distance, archive, runtime)
    else:
        select(donor, receiver)
        status = bpy.ops.object.data_transfer(data_type="VGROUP_WEIGHTS", vert_mapping="POLYINTERP_NEAREST",
            layers_select_src="ALL", layers_select_dst="NAME", use_create=True, mix_mode="REPLACE")
        require(status == {"FINISHED"}, "Native transfer failed")

    result = dst.copy()
    result.data = dst.data.copy()
    result.name = dst.name + "_Skinned"
    bpy.context.collection.objects.link(result)
    output = {n: result.vertex_groups.new(name=n) for n in groups}
    trimmed = 0
    for i, weights in rows(receiver, groups):
        trimmed += len(weights) > 4
        keep = weights[:4]
        total = sum(w for w, _ in keep)
        for w, name in keep:
            output[name].add([i], w / total, "REPLACE")
    for i, weights in rows(result, names):
        require(len(weights) <= 4 and abs(sum(w for w, _ in weights)-1) < 1e-5, f"Bad bind at {i}")
    for item in (donor, receiver):
        bpy.data.meshes.remove(item.data, do_unlink=True)
    result.parent = arm
    result.matrix_parent_inverse = arm.matrix_world.inverted()
    result.modifiers.new("Skin", "ARMATURE").object = arm
    bpy.context.view_layer.update()
    require(all((result.matrix_world @ v.co - original[0][v.index]).length < 1e-5
                for v in result.data.vertices), "Parenting changed rest coordinates")
    select(result, arm)
    print(json.dumps(dict(mesh=result.name, vertices=len(result.data.vertices), trimmed=trimmed,
                          max_gap=worst, backend="robust" if archive else "native")))
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source")
    parser.add_argument("target")
    parser.add_argument("output", type=Path, help="New directory")
    parser.add_argument("--max-distance", type=float, required=True)
    parser.add_argument("--source-island", type=int, help="Restrict donor to faces connected to this vertex")
    parser.add_argument("--robust-zip", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:])
    require(bpy.app.background and bpy.context.mode == "OBJECT", "Use background Object mode")
    folder = args.output.resolve()
    folder.mkdir()
    objects = bpy.context.view_layer.objects
    transfer(objects.get(args.source), objects.get(args.target), args.max_distance,
             args.robust_zip, folder / "runtime", args.source_island)
    require(bpy.ops.wm.save_as_mainfile(filepath=str(folder / "review.blend"), copy=True,
            relative_remap=True) == {"FINISHED"}, "Saving review copy failed")
    require(bpy.ops.export_scene.gltf(filepath=str(folder / "skin.glb"), export_format="GLB",
            use_selection=True, export_animations=False, export_skins=True, export_morph=True,
            export_apply=False) == {"FINISHED"}, "GLB export failed")


if __name__ == "__main__":
    main()
