"""Blender background driver for a fresh, resting MPFB Mixamo rig."""

import argparse
import hashlib
import types
import json
import math
import sys
from pathlib import Path

import bpy


def solver(repo):
    path = repo / "Tools/Blender/Mocap/rtm_mocap/retarget.py"
    raw = path.read_bytes()
    if (
        hashlib.sha256(raw).hexdigest()
        != "55ed7064cb5a08ecdbaa96747d87c6e5abf60eb09c93c0de6ff16bd3cd6fa0da"
    ):
        raise ValueError("Expected unmodified RTM efed828f retarget.py")
    rt = types.ModuleType("rtm_solver")
    exec(compile(raw, str(path), "exec"), rt.__dict__)
    return rt


def interval(data, start, count):
    fps = data["fps"]
    if type(fps) is not int or not 1 <= fps <= 120 or start < 0 or not 2 <= count <= 1800:
        raise ValueError("Invalid fps or interval")
    rows = data["frames"][start : start + count]
    if len(rows) != count:
        raise ValueError("Incomplete interval")
    for i, row in enumerate(rows, start):
        if (
            row["seq"] != i
            or not math.isclose(row["t"], i / fps, abs_tol=1e-5)
            or row.get("swapped") is not False
        ):
            raise ValueError(f"Timing or handedness at {i}")
        for key, n, dim in (("pose", 33, 4), ("lh", 21, 3), ("rh", 21, 3)):
            if len(row[key] or []) != n or any(
                len(p) != dim or not all(map(math.isfinite, p)) for p in row[key]
            ):
                raise ValueError(f"Missing or invalid {key} at {i}")
        if min(row["pose"][j][3] for j in range(11, 17)) < 0.3:
            raise ValueError(f"Arm occlusion at {i}")
    return rows


def rig(rt, mesh):
    arm = mesh.find_armature()
    if (
        not rt.is_crew_rig(arm)
        or arm.animation_data
        or arm.data.pose_position != "POSE"
    ):
        raise ValueError("Need unanimated Mixamo armature in pose mode evaluation")
    weights = {g.group for v in mesh.data.vertices for g in v.groups if g.weight > 0.1}
    for _, name, parent in rt.bone_names():
        bone = arm.pose.bones[rt.PREFIX + name]
        group = mesh.vertex_groups.get(bone.name)
        if (
            not bone.parent
            or bone.parent.name != rt.PREFIX + parent
            or bone.constraints
            or not bone.bone.use_deform
            or not group
            or group.index not in weights
            or not bone.matrix_basis.is_identity
        ):
            raise ValueError(f"Check rest, chain and weights on {name}")
        bone.rotation_mode = "QUATERNION"
    return arm


def bake(rt, mesh, data, start, count):
    rows = interval(data, start, count)
    arm = rig(rt, mesh)
    if bpy.app.version[:2] != (5, 3):
        raise ValueError("This study targets Blender 5.3")
    scene = bpy.context.scene
    scene.render.fps, scene.render.fps_base = data["fps"], 1.0
    scene.frame_start, scene.frame_end = 1, count
    scene.frame_set(1)
    fig, last, memo = rt.Figure(arm), {}, {}
    drive = {
        (side, part): True for side in rt.SIDES for part in ("arm", "hand", "fingers")
    }
    previous = {}
    for frame, row in enumerate(rows, 1):
        person = rt.His(row)
        if (
            abs(person.chest.determinant() - 1) > 0.001
            or len(person.finger) != 30
            or not all(person.upper.values())
            or not all(person.fore.values())
            or not all(person.finger.values())
        ):
            raise ValueError(f"Degenerate landmarks at {row['seq']}")
        last = rt.solve(fig, person, drive, last, memo)
        if set(last) != {name for _, name, _ in rt.bone_names()}:
            raise ValueError("Incomplete solve")
        for name, turn in last.items():
            if name in previous:
                turn.make_compatible(previous[name])
                if previous[name].rotation_difference(turn).angle >= math.radians(45):
                    raise ValueError(f"Inspect abrupt rotation on {name} at sample {row['seq']}")
            previous[name] = turn.copy()
        rt.apply(arm, last)
        for name, turn in last.items():
            bone = arm.pose.bones[rt.PREFIX + name]
            if not math.isclose(turn.magnitude, 1, abs_tol=1e-4):
                raise ValueError(f"Invalid rotation on {name}")
            if not bone.keyframe_insert("rotation_quaternion", frame=frame, group=name):
                raise RuntimeError(f"Key failed on {name}")
    arm["rtm_first_seq"] = start
    arm["rtm_source"] = data["source"]
    scene.frame_set(1)
    return arm


def save(path):
    if path.suffix != ".blend" or path.exists():
        raise ValueError("Choose a fresh .blend path")
    if "FINISHED" not in bpy.ops.wm.save_as_mainfile(
        filepath=str(path.resolve()), copy=True
    ):
        raise RuntimeError("Save failed")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("repo", type=Path)
    p.add_argument("track", type=Path)
    p.add_argument("output", type=Path)
    p.add_argument("--correct-skin", action="store_true")
    p.add_argument("--mesh", default="Human")
    p.add_argument("--start", type=int, required=True)
    p.add_argument("--count", type=int, required=True)
    a = p.parse_args(sys.argv[sys.argv.index("--") + 1 :])
    if any(p.as_posix().startswith("//") for p in (a.repo, a.track, a.output)) or a.output.exists():
        raise ValueError("Use local paths and a fresh output")
    mesh = bpy.data.objects[a.mesh]
    if a.correct_skin:
        # Only on a disposable study. Never bake away an authored facial performance.
        if (mesh.data.users != 1 or mesh.data.shape_keys and mesh.data.shape_keys.animation_data
                or [m.type for m in mesh.modifiers] != ['ARMATURE', 'MASK']
                or mesh.modifiers[1].name != "Hide helpers"):
            raise ValueError("Check shape animation, mesh ownership and armature stack")
        bpy.context.view_layer.objects.active = mesh
        mesh.select_set(True)
        if mesh.data.shape_keys:
            bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
        fix = mesh.modifiers.new("Hand correction", "CORRECTIVE_SMOOTH")
        fix.factor = 0.75
        fix.iterations = 5
        fix.smooth_type = "LENGTH_WEIGHTED"
        fix.use_pin_boundary = True
        mesh.modifiers.move(2, 1)
        bpy.context.view_layer.update()
    bake(
        solver(a.repo),
        mesh,
        json.loads(a.track.read_text(encoding="utf-8")),
        a.start,
        a.count,
    )
    save(a.output)
