"""Local planted performance study. Run with Python for capture or Blender for the proxy rig."""
import argparse
import hashlib
import json
import sys
from pathlib import Path

PINS = {
    "person_detection_mediapipe_2023mar.onnx": "47fd5599d6fa17608f03e0eb0ae230baa6e597d7e8a2c8199fe00abea55a701f",
    "pose_estimation_mediapipe_2023mar.onnx": "9d89c599319a18fb7d2e28451a883476164543182bafca5f09eb2cf767ed2f3f",
    "mp_persondet.py": "e530a8ebc3c218376d5dd1c13aa8ed39a850fac4dbcd6928144746b33477b9c7",
    "mp_pose.py": "7e1953d1fb848c64fd3b44277e615e273e7fb2f325f7633eb9c1e32948d45e67",
}


def checked_paths(folder):
    paths = {}
    for name, digest in PINS.items():
        path = folder / name
        if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
            raise ValueError(f"Unexpected SHA256 for {name}")
        paths[name] = str(path)
    return paths


def models(folder):
    paths = checked_paths(folder)
    import cv2
    import runpy
    if not cv2.__version__.startswith("4."):
        raise ValueError("Use OpenCV 4.x with these Zoo wrappers")
    cv2.ocl.setUseOpenCL(False)
    detector, pose, det_py, pose_py = paths.values()
    return (runpy.run_path(det_py)["MPPersonDet"](detector, targetId=cv2.dnn.DNN_TARGET_CPU),
            runpy.run_path(pose_py)["MPPose"](pose, targetId=cv2.dnn.DNN_TARGET_CPU))


def smooth(points):
    import numpy as np
    # Symmetric offline binomial filter, preserving the original frame count.
    padded = np.pad(points, ((2, 2), (0, 0), (0, 0)), mode="edge")
    return sum(w * padded[i:i+len(points)] for i, w in enumerate((1, 4, 6, 4, 1))) / 16


def capture(video, folder, output):
    import cv2
    import numpy as np
    if not video.is_file() or video.suffix.lower() != ".mp4":
        raise ValueError("Expected a local MP4")
    detector, pose = models(folder)
    stream = cv2.VideoCapture(str(video), cv2.CAP_FFMPEG)
    try:
        fps = stream.get(cv2.CAP_PROP_FPS)
        count = int(stream.get(cv2.CAP_PROP_FRAME_COUNT))
        if not 1 <= fps <= 120 or not fps.is_integer() or count < 5:
            raise ValueError("Expected integer fps and at least five frames")
        points, scores = [], []
        for i in range(count):
            ok, image = stream.read()
            if not ok:
                raise ValueError(f"Decode failed at frame {i+1}")
            h, w = image.shape[:2]
            if h != w or w % 2:
                raise ValueError("Use an even square full-body crop")
            people = detector.infer(image)
            if len(people) != 1:
                raise ValueError(f"Expected one detection at frame {i+1}")
            # Use detection as a gate. Keep the whole locked shot for pose inference.
            roi = people[0].copy()
            roi[4:8] = (w/2, h/2, w/2, 0)
            result = pose.infer(image, roi)
            if result is None:
                raise ValueError(f"Pose lost at frame {i+1}")
            joints = result[1][:33]
            used = joints[[11, 12, 13, 14, 15, 16, 23, 24, 27, 28]]
            confidence = float(used[:, 3:5].min())
            if not np.isfinite(joints).all() or confidence < .5 or np.any((used[:, :2] < 0) | (used[:, :2] >= w)):
                raise ValueError(f"Unreliable landmarks at frame {i+1}: {confidence}")
            points.append(joints[:, :2])
            scores.append([float(roi[-1]), float(result[-1]), confidence])
        if stream.read()[0]:
            raise ValueError("Frame count mismatch")
    finally:
        stream.release()
    raw = np.array(points)
    filtered = smooth(raw)
    ankles = filtered[:, 27:29]
    anchors = np.median(ankles, axis=0)
    hips = filtered[:, 23:25].mean(axis=1)
    height = float(np.median(ankles[:, :, 1].mean(axis=1) - hips[:, 1]))
    if height < w*.2 or np.max(np.linalg.norm(ankles-anchors, axis=2)) > .08*height:
        raise ValueError("Expected full-size upright performer with both feet planted")
    if np.any(filtered[:, 23, 0] <= filtered[:, 24, 0]):
        raise ValueError("Expected frontal orientation")
    data = dict(fps=int(fps), size=w, raw=raw.tolist(), xy=filtered.tolist(),
                scores=scores, anchors=anchors.tolist(), leg_pixels=height)
    with output.open("x", encoding="utf8") as file:
        json.dump(data, file, allow_nan=False)



def rig(track, out):
    import bpy
    from mathutils import Vector, Matrix
    import math
    data = json.loads(track.read_text(encoding="utf8"))
    out = out.resolve()
    out.mkdir()
    bpy.ops.wm.read_factory_settings(use_empty=True)

    scene = bpy.context.scene
    scene.frame_end = len(data["xy"])
    scene.render.fps = data["fps"]
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 4
    scene.cycles.use_denoising = False
    scene.render.resolution_x = scene.render.resolution_y = 512
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = str(out / "frame-")
    scene.world = bpy.data.worlds.new("Softbox")
    scene.world.color = (.65, .71, .8)
    bpy.ops.object.camera_add(location=(0, -6, 1.1), rotation=(1.57079633, 0, 0))
    scene.camera = bpy.context.object
    scene.camera.data.type = "ORTHO"
    scene.camera.data.ortho_scale = 2.85
    bpy.ops.object.light_add(type="AREA", location=(-2, -3, 4))
    light = bpy.context.object
    light.rotation_euler = (Vector((0, 0, 1))-light.location).to_track_quat("-Z", "Y").to_euler()
    light.data.energy = 320
    light.data.size = 4

    bpy.ops.object.armature_add(enter_editmode=True)
    arm = bpy.context.object
    bones = arm.data.edit_bones
    root = bones[0]
    root.name = "Pelvis"
    root.head, root.tail = (0, 0, 1), (0, 0, 1.55)
    sides = [("L", 1), ("R", -1)]
    for side, sign in sides:
        for name, head, tail, parent in [
            ("Thigh", (.13*sign, 0, 1), (.13*sign, -.15, .55), root.name),
            ("Shin", (.13*sign, -.15, .55), (.13*sign, 0, .1), "Thigh"+side),
            ("Arm", (.22*sign, 0, 1.55), (.22*sign, 0, 1.19), root.name),
            ("Forearm", (.22*sign, 0, 1.19), (.22*sign, 0, .83), "Arm"+side),
        ]:
            bone = bones.new(name+side)
            bone.head, bone.tail = head, tail
            bone.parent = bones[parent]
            bone.use_connect = parent != root.name
    bpy.ops.object.mode_set(mode="OBJECT")
    pose = arm.pose.bones
    navy, teal, amber = (.024, .044, .09), (.02, .38, .36), (1, .41, .07)

    def form(parent, loc, scale, color):
        bpy.ops.mesh.primitive_uv_sphere_add(location=loc)
        obj = bpy.context.object
        obj.scale = scale
        mat = bpy.data.materials.new("Finish")
        mat.use_nodes = True
        mat.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (*color, 1)
        obj.data.materials.append(mat)
        if isinstance(parent, str):
            obj.parent = arm
            obj.parent_type = "BONE"
            obj.parent_bone = parent
            obj.matrix_parent_inverse = (arm.matrix_world @ arm.data.bones[parent].matrix_local
                                         @ Matrix.Translation((0, arm.data.bones[parent].length, 0))).inverted()
        elif parent:
            obj.parent = parent
        return obj

    form("Pelvis", (0, 0, 1.28), (.26, .15, .39), teal)
    form("Pelvis", (0, 0, 1.8), (.16, .15, .18), amber)
    form("Pelvis", (0, -.11, 1.8), (.14, .06, .07), navy)
    scale = .87 / data["leg_pixels"]
    center = sum(a[0] for a in data["anchors"])/2
    floor = sum(a[1] for a in data["anchors"])/2
    feet = {}
    for j, (side, sign) in enumerate(sides):
        for name, color, size in [("Thigh", navy, .096), ("Shin", navy, .078),
                                  ("Arm", teal, .082), ("Forearm", amber, .066)]:
            bone = arm.data.bones[name+side]
            obj = form(bone.name, (bone.head_local+bone.tail_local)/2,
                       (size, size, bone.length*.61), color)
            obj.rotation_euler = (bone.tail_local-bone.head_local).to_track_quat("Z", "Y").to_euler()
        form("Forearm"+side, (.22*sign, 0, .83), (.075, .075, .09), navy)
        bpy.ops.object.empty_add()
        foot = feet[side] = bpy.context.object
        foot.name = "Plant"+side
        foot.location = ((data["anchors"][j][0]-center)*scale, 0, .1)
        form(foot, (.03*sign, -.055, -.038), (.117, .16, .062), amber)
        ik = pose["Shin"+side].constraints.new("IK")
        ik.target, ik.chain_count, ik.use_stretch = foot, 2, False

    for frame, points in enumerate(data["xy"], 1):
        x, y = [(a+b)/2 for a, b in zip(points[23], points[24])]
        arm.location = ((x-center)*scale, 0, (floor-y)*scale-.9)
        arm.keyframe_insert("location", frame=frame)
        for j, (side, _) in enumerate(sides):
            for name, idx in [("Arm", 11+j), ("Forearm", 13+j)]:
                dx, dy = [b-a for a, b in zip(points[idx], points[idx+2])]
                # Absolute image angle minus the parent's angle for the connected elbow.

                angle = math.atan2(dx, dy)
                bone = pose[name+side]
                bone.rotation_mode = "XYZ"
                bone.rotation_euler = (0, 0, (upper if name == "Forearm" else 0) - angle)
                bone.keyframe_insert("rotation_euler", frame=frame)
                upper = angle

    errors = []
    for frame in range(1, scene.frame_end+1):
        scene.frame_set(frame)
        evaluated = arm.evaluated_get(bpy.context.evaluated_depsgraph_get())
        for side, _ in sides:
            ankle = evaluated.matrix_world @ evaluated.pose.bones["Shin"+side].tail
            errors.append((ankle-feet[side].location).length)
    (out/"ankle-errors.json").write_text(json.dumps(errors))
    if max(errors) > .003:
        raise ValueError(f"Unreachable plant, maximum ankle error {max(errors)}")
    scene.frame_set(1)
    bpy.ops.wm.save_as_mainfile(filepath=str(out/"proxy.blend"))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    if "bpy" in sys.modules:
        args = parser.parse_args(sys.argv[sys.argv.index("--")+1:])
        rig(args.source, args.output)
    else:
        parser.add_argument("--models", type=Path, required=True)
        args = parser.parse_args()
        capture(args.source, args.models, args.output)
