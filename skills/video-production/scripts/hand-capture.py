"""Capture one hand from local MP4, or build a new Blender timing proxy."""
import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import sys

PINS = {
    "mp_palmdet.py": "f06ce44a9b77e12b49d72416388829fd1a481ffe7a516d914e5a8c6ca50710be",
    "mp_handpose.py": "7d67bfc645f8807496af26b8f393e084d72113cf5293a520b0e9905e9a331aa5",
    "palm_detection_mediapipe_2023feb.onnx": "78ff51c38496b7fc8b8ebdb6cc8c1abb02fa6c38427c6848254cdaba57fcce7c",
    "handpose_estimation_mediapipe_2023feb.onnx": "db0898ae717b76b075d9bf563af315b29562e11f8df5027a1ef07b02bef6d81c",
}


def models(folder):
    import cv2
    if cv2.__version__ != "4.13.0":
        raise ValueError("Use the tested OpenCV 4.13.0")
    cv2.ocl.setUseOpenCL(False)
    sources = {}
    for name, digest in PINS.items():
        raw = (folder / name).read_bytes()
        if hashlib.sha256(raw).hexdigest() != digest:
            raise ValueError(f"Unexpected SHA256 for {name}")
        if name.endswith(".py"):
            sources[name] = raw
    # Execute only the verified bytes, without importing from the model directory.
    zoo = {}
    for name, source in sources.items():
        exec(compile(source, name, "exec"), zoo)
    return (zoo["MPPalmDet"](str(folder / "palm_detection_mediapipe_2023feb.onnx")),
            zoo["MPHandPose"](str(folder / "handpose_estimation_mediapipe_2023feb.onnx")))


def number(x):
    return type(x) in (float, int) and math.isfinite(x)


def validate(take):
    w, h, fps, frames = (take[k] for k in ("width", "height", "fps", "frames"))
    if (take["format"] != "hand-21-v1" or type(fps) is not int or not 1 <= fps <= 120
            or not all(type(d) is int and 1 <= d <= 4096 for d in (w, h))
            or not isinstance(frames, list) or not 2 <= len(frames) <= 1800):
        raise ValueError("Invalid hand track header or length")
    last = None
    for i, f in enumerate(frames, 1):
        for key, low in (("palm", .5), ("hand", .8), ("handedness", 0)):
            if not number(f[key]) or not low <= f[key] <= 1:
                raise ValueError(f"frame {i}: invalid {key} score")
        points = f["points"]
        if not isinstance(points, list) or len(points) != 21:
            raise ValueError(f"frame {i}: expected 21 landmarks")
        for p in points:
            if not (isinstance(p, list) and len(p) == 3 and all(map(number, p))
                    and 0 <= p[0] < w and 0 <= p[1] < h and abs(p[2]) <= max(w, h)):
                raise ValueError(f"frame {i}: invalid or cropped landmark")
        if any(math.dist(points[j], points[0 if j % 4 == 1 else j-1]) < .5 for j in range(1, 21)):
            raise ValueError(f"frame {i}: collapsed finger segment")
        if last and math.dist(points[0][:2], last) > .25 * max(w, h):
            raise ValueError(f"frame {i}: wrist jump")
        last = points[0][:2]


def capture(video, output, folder):
    import cv2
    if video.suffix.lower() != ".mp4" or not video.is_file() or output.suffix.lower() != ".json":
        raise ValueError("Expected local MP4 input and new JSON output")
    with video.open("rb") as src:
        if src.read(8)[4:] != b"ftyp":
            raise ValueError("Missing MP4 header")
    detector, pose = models(folder)
    os.environ["OPENCV_FFMPEG_CAPTURE_OPTIONS"] = "protocol_whitelist;file"
    stream = cv2.VideoCapture(str(video.resolve()), cv2.CAP_FFMPEG)
    try:
        fps = stream.get(cv2.CAP_PROP_FPS)
        n = int(stream.get(cv2.CAP_PROP_FRAME_COUNT))
        if not fps.is_integer() or not 1 <= fps <= 120 or not 2 <= n <= 1800:
            raise ValueError("Expected integer fps 1-120 and 2-1800 frames")
        frames = []
        for i in range(1, n + 1):
            ok, image = stream.read()
            if not ok:
                raise ValueError(f"frame {i}: decode failed")
            ms = stream.get(cv2.CAP_PROP_POS_MSEC)
            if not math.isclose(ms, (i-1)*1000/fps, abs_tol=.5):
                raise ValueError(f"frame {i}: expected constant-rate timestamps")
            if i == 1:
                h, w = image.shape[:2]
            if image.shape[:2] != (h, w) or max(h, w) > 4096:
                raise ValueError("Use constant dimensions up to 4096")
            palms = detector.infer(image)
            if len(palms) != 1:
                raise ValueError(f"frame {i}: expected one palm, got {len(palms)}")
            hand = pose.infer(image, palms[0])
            if hand is None or hand.shape != (132,):
                raise ValueError(f"frame {i}: missing or weak hand pose")
            frames.append(dict(palm=float(palms[0][-1]), hand=float(hand[-1]),
                               handedness=float(hand[-2]), points=hand[4:67].reshape(21, 3).tolist()))
        if stream.read()[0]:
            raise ValueError("Unexpected extra frame")
    finally:
        stream.release()
    take = dict(format="hand-21-v1", fps=int(fps), width=w, height=h, frames=frames)
    validate(take)
    with output.open("x", encoding="utf-8") as dst:
        json.dump(take, dst, allow_nan=False)


def proxy(track, folder):
    import bpy
    if not bpy.app.background or bpy.data.filepath or "--factory-startup" not in sys.argv:
        raise ValueError("Use a fresh Blender background process")
    if track.suffix.lower() != ".json" or track.stat().st_size > 8_000_000:
        raise ValueError("Expected a small local JSON track")
    take = json.loads(track.read_text(encoding="utf-8"))
    validate(take)
    w, h, frames = take["width"], take["height"], take["frames"]
    scale = max(w, h)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.frame_start, scene.frame_end = 1, len(frames)
    scene.render.fps = take["fps"]
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 12
    scene.cycles.use_denoising = False
    scene.world = bpy.data.worlds.new("Studio")
    scene.world.node_tree.nodes["Background"].inputs["Color"].default_value = (.012, .02, .04, 1)
    scene.render.resolution_x = scene.render.resolution_y = 600
    scene.render.resolution_percentage = 100
    scene.render.filepath = "//frame-####"
    scene.render.use_overwrite = False
    bpy.ops.object.camera_add(location=(0, -3, 0), rotation=(math.pi / 2, 0, 0))
    scene.camera = bpy.context.object
    scene.camera.data.type = "ORTHO"
    scene.camera.data.ortho_scale = 1.06
    bpy.ops.object.light_add(type="AREA", location=(-.4, -1.5, 1), rotation=(1, 0, 0))
    bpy.context.object.data.energy = 80
    bpy.context.object.data.size = 2
    nodes = []
    for j in range(21):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=.014)
        node = bpy.context.object
        node.name = f"Joint.{j:02}"
        nodes.append(node)
        for i, frame in enumerate(frames, 1):
            x, y, z = frame["points"][j]
            node.location = ((x - w/2)/scale, z/scale, (h/2 - y)/scale)
            node.keyframe_insert("location", frame=i)
    # Cylinders extend along local +Y. Constraints keep endpoints attached after edits.
    colors = [(.95, .25, .08), (.04, .6, .95), (.07, .8, .52), (.95, .6, .07), (.65, .25, .9)]
    materials = []
    for finger, color in zip(("Thumb", "Index", "Middle", "Ring", "Little"), colors):
        mat = bpy.data.materials.new(finger)
        mat.diffuse_color = (*color, 1)
        mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*color, 1)
        materials.append(mat)
    for j in range(1, 21):
        bpy.ops.mesh.primitive_cylinder_add(radius=.009, depth=1)
        link = bpy.context.object
        link.name = f"Link.{j:02}"
        for v in link.data.vertices:
            v.co = (v.co.x, v.co.z + .5, -v.co.y)
        link.data.materials.append(materials[(j-1)//4])
        link.constraints.new("COPY_LOCATION").target = nodes[0 if j % 4 == 1 else j-1]
        stretch = link.constraints.new("STRETCH_TO")
        stretch.target, stretch.rest_length, stretch.volume = nodes[j], 1, "NO_VOLUME"
    scene.frame_set(1)
    folder.mkdir()
    bpy.ops.wm.save_as_mainfile(filepath=str(folder.resolve() / "hand.blend"))


if __name__ == "__main__":
    blender = "bpy" in sys.modules
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("source", type=Path)
    cli.add_argument("output", type=Path)
    if not blender:
        cli.add_argument("--models", required=True, type=Path)
    args = cli.parse_args(sys.argv[sys.argv.index("--")+1:] if blender else None)
    if any(str(p).startswith(("\\", "//")) for p in vars(args).values()) or args.output.exists():
        cli.error("Use local paths and a fresh destination")
    if blender:
        proxy(args.source, args.output)
    else:
        capture(args.source, args.output, args.models)
