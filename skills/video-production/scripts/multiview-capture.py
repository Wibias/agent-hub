"""Synchronized, calibrated OpenCV captures or Blender landmark proxy."""
import argparse
import json
from pathlib import Path
import runpy
import sys
import tomllib

IDS = [0,11,12,13,14,15,16,23,24,25,26,27,28,31,32]
EDGES = [(1,2),(1,3),(3,5),(2,4),(4,6),(1,7),(2,8),(7,8),(7,9),(8,10),(9,11),(10,12),(11,13),(12,14)]


def capture(args):
    import cv2
    import numpy as np
    if not 5 <= args.count <= 1800 or args.start < 0:
        raise ValueError("Check frame range")
    if len(set(args.cameras)) != 2:
        raise ValueError("Need distinct cameras")
    cv2.setNumThreads(3)
    cameras = tomllib.loads(args.source.read_text("utf8"))
    api = runpy.run_path(str(Path(__file__).with_name("pose-capture.py")))
    detector, pose = api["models"](args.models)
    views = []
    rate = None
    for name in args.cameras:
        config = cameras[name]
        movie = config["name"]
        if not movie or any(c in movie for c in "/\\:") or movie in (".",".."):
            raise ValueError("Unsafe camera name")
        src = (args.videos / (movie + ".mp4")).resolve(strict=True)
        if not src.is_relative_to(args.videos.resolve()):
            raise ValueError("Video outside capture folder")
        stream = cv2.VideoCapture(str(src))
        try:
            fps = stream.get(cv2.CAP_PROP_FPS)
            if not 1 <= fps <= 120 or not fps.is_integer() or rate not in (None, fps):
                raise ValueError("Expected synchronized integer-rate video")
            rate = int(fps)
            points = []
            for n in range(args.start + args.count):
                ok, frame = stream.read()
                if not ok or not abs(stream.get(cv2.CAP_PROP_POS_MSEC) - n*1000/fps) <= 1:
                    raise ValueError(f"{name} frame {n}: missing or untimed")
                if n < args.start:
                    continue
                if list(frame.shape[1::-1]) != config["size"]:
                    raise ValueError("Calibration size mismatch")
                people = detector.infer(frame)
                result = pose.infer(frame, people[0].copy()) if len(people) == 1 else None
                if result is None:
                    raise ValueError(f"{name} frame {n}: require exactly one performer")
                row = result[1][IDS]
                if not (np.isfinite(row).all() and (row[:, 3:5] >= .5).all()
                        and (row[:, :2] >= 0).all() and (row[:, :2] < config["size"]).all()):
                    raise ValueError(f"{name} frame {n}: low confidence or clipping")
                points.append(row[:, :2])
        finally:
            stream.release()
        K, D, r, t = [np.array(config[k], dtype=float) for k in ("matrix","distortions","rotation","translation")]
        P = np.column_stack((cv2.Rodrigues(r)[0], t))
        uv = np.array(points, dtype=float).reshape(-1, 2)
        xy = cv2.undistortPoints(uv, K, D).reshape(-1, 2).T
        views.append((P, xy, uv, K, D, r, t, max(config["size"])))
    a, b = views
    h = cv2.triangulatePoints(a[0], b[0], a[1], b[1])
    if not np.isfinite(h).all() or (np.abs(h[3]) < 1e-10).any():
        raise ValueError("Degenerate triangulation")
    xyz = (h[:3] / h[3]).T.copy()
    errors = []
    for P, _, uv, K, D, r, t, size in views:
        if not (xyz @ P[2,:3] + P[2,3] > 0).all():
            raise ValueError("Landmark behind camera")
        pixels = cv2.projectPoints(xyz, r, t, K, D)[0].reshape(-1, 2)
        error = np.linalg.norm(pixels - uv, axis=1)
        if not (np.median(error) < size*.01 and error.max() < size*.02):
            raise ValueError("Poor reprojection. Check camera order, timing and calibration")
        errors.append(error)
    centres = [-P[:,:3].T @ P[:,3] for P in (a[0], b[0])]
    u, v = [xyz-c for c in centres]
    if not (np.linalg.norm(np.cross(u, v),axis=1) > .05*np.linalg.norm(u,axis=1)*np.linalg.norm(v,axis=1)).all():
        raise ValueError("Insufficient stereo baseline")
    frames = xyz.reshape(-1,len(IDS),3)
    for i, j in EDGES:
        lengths = np.linalg.norm(frames[:,i]-frames[:,j], axis=1)
        if not lengths.min() > 0 or lengths.std() > .2*lengths.mean():
            raise ValueError("Unstable limb length")
    error = np.maximum(*errors)
    return dict(format="stereo-15-v1", ids=IDS, cameras=args.cameras, fps=rate, start=args.start,
                median_px=float(np.median(error)), max_px=float(error.max()), points=frames.tolist())


def proxy(args):
    import bpy
    import math
    if not bpy.app.background or bpy.data.filepath or "--factory-startup" not in sys.argv:
        raise ValueError("Start a disposable Blender process")
    take = json.loads(args.source.read_text("utf8"))
    frames, fps = take["points"], take["fps"]
    if (take["format"] != "stereo-15-v1" or take["ids"] != IDS or type(fps) is not int
            or not 1 <= fps <= 120 or not 5 <= len(frames) <= 1800
            or not math.isfinite(args.scale) or args.scale <= 0):
        raise ValueError("Invalid track or calibration scale")
    if args.output.suffix != '.blend':
        raise ValueError("Choose a new blend file")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = fps
    scene.frame_start, scene.frame_end = 1, len(frames)
    nodes = []
    for j in IDS:
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=.035)
        node = bpy.context.object
        node.name = f"Joint.{j:02}"
        nodes.append(node)
    for frame, row in enumerate(frames, 1):
        for obj, (x,y,z) in zip(nodes, row, strict=True):
            obj.location = [a * args.scale for a in (x,z,-y)]
            if not all(math.isfinite(a) for a in obj.location):
                raise ValueError("Invalid joint")
            obj.keyframe_insert("location", frame=frame)
    for i, j in EDGES:
        bpy.ops.mesh.primitive_cylinder_add(radius=.016, depth=1)
        link = bpy.context.object
        for vertex in link.data.vertices:
            vertex.co = (vertex.co.x, vertex.co.z + .5, -vertex.co.y)
        link.constraints.new("COPY_LOCATION").target = nodes[i]
        stretch = link.constraints.new("STRETCH_TO")
        stretch.target, stretch.rest_length, stretch.volume = nodes[j], 1, "NO_VOLUME"
    scene.frame_set(1)
    if bpy.ops.wm.save_as_mainfile(filepath=str(args.output.resolve())) != {"FINISHED"}:
        raise RuntimeError("Proxy save failed")


if __name__ == "__main__":
    blender = "bpy" in sys.modules
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("source", type=Path)
    cli.add_argument("output", type=Path)
    if blender:
        cli.add_argument("--scale", type=float, required=True)
    else:
        cli.add_argument("--models", type=Path, required=True)
        cli.add_argument("--videos", type=Path, required=True)
        cli.add_argument("--cameras", nargs=2, required=True)
        cli.add_argument("--start", type=int, default=0)
        cli.add_argument("--count", type=int, required=True)
    args = cli.parse_args(sys.argv[sys.argv.index("--")+1:] if blender else None)
    if any(str(p).startswith(("\\", "//")) for p in vars(args).values() if isinstance(p, Path)):
        cli.error("Use local inputs and outputs")
    if args.output.exists():
        cli.error("Use a fresh destination")
    if blender:
        proxy(args)
    else:
        data = capture(args)
        with args.output.open("x", encoding="utf8") as file:
            json.dump(data, file, allow_nan=False)
        print(data["median_px"], data["max_px"])
