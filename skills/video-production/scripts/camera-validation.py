"""Calibrate synchronized pinhole cameras or score a frozen stereo track in an unused view."""
import argparse
import hashlib
import itertools
import json
from pathlib import Path
import runpy
import tomllib

import cv2
import numpy as np

stereo = runpy.run_path(str(Path(__file__).with_name("stereo-prep.py")))
local, require, probe = (stereo[key] for key in ("local", "require", "probe"))


def clips(folder):
    root = local(folder)
    paths = sorted(root.glob("*.mp4"), key=lambda p: p.stem)
    require(3 <= len(paths) <= 8, "Supply three to eight synchronized MP4s")
    require(all(local(p).parent == root for p in paths)
            and not any(a.samefile(b) for a, b in itertools.combinations(paths, 2)),
            "Need distinct local files inside the video folder")
    info = [probe(p) for p in paths]
    require(all(row[:2] == info[0][:2] for row in info), "Match frame counts and rates")
    return paths, info


def observe(args, dest):
    paths, info = clips(args.videos)
    fps, frames, _ = info[0]
    models = runpy.run_path(str(Path(__file__).with_name("pose-capture.py")))["models"]
    detector, pose = models(local(args.models))
    grid = np.full((len(paths), frames, 33, 5), np.nan, dtype=float)
    require(0 <= args.start and 5 <= args.count <= 1800 and args.start + args.count <= frames,
            "Check the frozen observation interval")
    for i, path in enumerate(paths):
        stream = cv2.VideoCapture(str(path))
        try:
            for n in range(args.start + args.count):
                ok, image = stream.read()
                require(ok and image.shape[1::-1] == info[i][2] and
                        abs(stream.get(cv2.CAP_PROP_POS_MSEC) - n*1000/fps) <= 1,
                        f"Unexpected frame {n} in {path.name}")
                if n < args.start:
                    continue
                people = detector.infer(image)
                result = pose.infer(image, people[0].copy()) if len(people) == 1 else None
                require(result is not None, f"Need one visible performer in {path.name} frame {n}")
                grid[i, n] = result[1][:33]
        finally:
            stream.release()
    np.save(dest / "probe.npy", grid, allow_pickle=False)
    return dict(order=[path.stem for path in paths], start=args.start, frames=args.count, fps=fps)


def calibrate(args, dest):
    from caliscope import api
    paths, info = clips(args.videos)
    n = len(paths)
    names = [f"cam_{i}" for i in range(n)]
    require([p.stem for p in paths] == names, "Number cameras from cam_0 without gaps")
    require(0 < args.square_cm < 100 and args.step >= 1, "Measure square in cm and check stride")
    frames = range(0, info[0][1], args.step)
    held = [i for i in frames if i >= args.holdout_start]
    require(20 <= len(frames) <= 150 and 3 <= len(held) <= len(frames)-12,
            "Sample 20 to 150 frames with at least 12 training and three reserved poses")
    board = api.Charuco.from_squares(8, 6, args.square_cm)
    df = api.extract_image_points_multicam(dict(enumerate(paths)), api.CharucoTracker(board),
                                          frame_step=args.step, progress=None).df
    require(df.frame_index.isin(frames).all() and (df.sync_index == df.frame_index).all()
            and not df.duplicated(["sync_index", "cam_id", "keypoint_id"]).any(),
            "Ambiguous sync or corners")
    common = df[df.groupby(["sync_index", "keypoint_id"]).cam_id.transform("nunique") == n]
    training = common[common.frame_index < args.holdout_start].copy()
    fit_frames = sorted(map(int, training.frame_index.unique()))
    require(len(fit_frames) >= 12, "Insufficient shared training poses")
    config, intrinsics = stereo["fit_rig"](board, info, training, dest)
    reserved = common[common.frame_index.isin(held)]
    counts = reserved.groupby("frame_index").keypoint_id.nunique()
    require(all(counts.get(i, 0) >= 10 for i in held), "Need ten shared corners on every reserved pose")
    validation = {}
    centres = {}
    for i, name in enumerate(names):
        c = config[name]
        require(c["name"] == name and c["size"] == list(info[i][2]), "Camera export mismatch")
        centres[name] = -cv2.Rodrigues(np.array(c["rotation"]))[0].T @ c["translation"]
        if i:
            pair = reserved[reserved.cam_id.isin([0, i])].copy()
            pair.loc[pair.cam_id == i, "cam_id"] = 1
            try:
                validation[name] = stereo["validate"]({"cam_0": config["cam_0"], "cam_1": c}, pair)
            except ValueError as exc:
                raise ValueError(f"{name}: {exc}") from exc
    distances = {f"{a}-{b}": float(np.linalg.norm(centres[a]-centres[b]))
                 for a, b in itertools.combinations(names, 2)}
    require(min(distances.values()) > .01, "Degenerate baseline")
    return dict(units="metres", square_cm=args.square_cm, step=args.step, fit_frames=fit_frames,
                held_frames=held, held_points_per_camera=int(counts.sum()), anchor="cam_0",
                intrinsics=intrinsics, validation=validation, baselines_m=distances)


def score(camera, xyz, observations):
    k, d, r, t = [np.array(camera[key], float) for key in
                  ("matrix", "distortions", "rotation", "translation")]
    require(k.shape == (3, 3) and k[0, 0] > 0 and k[1, 1] > 0
            and k[0, 1] == k[1, 0] == 0 and np.array_equal(k[2], [0, 0, 1])
            and d.shape in ((4,), (5,), (8,)) and r.shape == t.shape == (3,)
            and not camera.get("fisheye") and all(np.isfinite(a).all() for a in (k, d, r, t)),
            "Expected finite OpenCV pinhole parameters")
    require((xyz @ cv2.Rodrigues(r)[0][2] + t[2] > 0).all(), "Points behind camera")
    target, quality = observations[:, :2], observations[:, 3:5]
    require(np.isfinite(observations).all() and (target >= 0).all()
            and (target < camera["size"]).all() and (quality > 0).all() and (quality <= 1).all(),
            "Missing, clipped or invalid observation")
    predicted = cv2.projectPoints(xyz, r, t, k, d)[0][:, 0]
    require(np.isfinite(predicted).all(), "Invalid projection")
    delta = predicted - target
    error = np.linalg.norm(delta, axis=1)
    return dict(points=len(error), median_px=float(np.median(error)),
                p95_px=float(np.percentile(error, 95)), max_px=float(error.max()),
                median_dx_dy_px=np.median(delta, axis=0).tolist(),
                predicted_right=int((delta[:, 0] > 0).sum()),
                low_confidence=int((quality.min(axis=1) < .5).sum()),
                projected_outside=int(((predicted < 0) | (predicted >= camera["size"])).any(axis=1).sum()))


def audit(args, dest):
    files = {key: local(getattr(args, key)) for key in ("rig", "take", "probe")}
    require(np.isfinite(args.p95_limit_px) and args.p95_limit_px > 0, "Set a positive pixel limit")
    config = tomllib.loads(files["rig"].read_text("utf8"))
    take = json.loads(files["take"].read_text("utf8"))
    ids = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 31, 32]
    sources = take["cameras"]
    require(take["format"] == "stereo-15-v1" and take["ids"] == ids
            and isinstance(sources, list) and len(sources) == len(set(sources)) == 2
            and args.holdout not in sources, "Need a stereo-15-v1 track and an unused camera")
    start = take["start"]
    points = np.array(take["points"], float)
    require(type(start) is int and start >= 0 and type(take["fps"]) is int
            and points.shape[1:] == (15, 3) and 5 <= len(points) <= 1800 and np.isfinite(points).all(),
            "Invalid frozen track")
    stop = start + len(points)
    paths, info = clips(args.videos)
    names = [f"cam_{i}" for i in range(len(paths))]
    require(set(sources + [args.holdout]) <= set(names)
            and [config[n]["name"] for n in names] == [p.stem for p in paths]
            and [config[n]["size"] for n in names] == [list(row[2]) for row in info]
            and take["fps"] == info[0][0] and stop <= info[0][1],
            "Check sorted movie order, size, rate and frame range")
    probe_data = np.load(files["probe"], mmap_mode="r", allow_pickle=False)
    require(isinstance(probe_data, np.ndarray) and probe_data.dtype.kind == "f"
            and probe_data.shape == (len(names), info[0][1], 33, 5), "Wrong probe grid")
    xyz = points.reshape(-1, 3)

    def measure(name):
        rows = probe_data[names.index(name), start:stop][:, ids].reshape(-1, 5)
        return score(config[name], xyz, rows)

    reference = {name: measure(name) for name in sources}
    held = measure(args.holdout)
    reasons = []
    for name, result in {**reference, args.holdout: held}.items():
        if result["low_confidence"] or result["projected_outside"]:
            reasons.append(f"{name}: low confidence or clipping")
        if result["p95_px"] >= args.p95_limit_px:
            reasons.append(f"{name}: p95 at or above limit")
    hashes = {}
    for key, path in files.items():
        with path.open("rb") as stream:
            hashes[key] = hashlib.file_digest(stream, "sha256").hexdigest()
    return dict(status="stop" if reasons else "review", reasons=reasons,
                p95_limit_px=args.p95_limit_px, start=start, frames=len(points), fps=take["fps"],
                sources=reference, holdout=args.holdout, independent=held, sha256=hashes)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_subparsers(required=True)
    track = modes.add_parser("observe", help="extract independent local detector observations")
    for key in ("videos", "models", "out"):
        track.add_argument(key, type=Path)
    track.add_argument("--start", type=int, required=True)
    track.add_argument("--count", type=int, required=True)
    track.set_defaults(action=observe)
    cal = modes.add_parser("calibrate")
    cal.add_argument("videos", type=Path)
    cal.add_argument("out", type=Path)
    cal.add_argument("--square-cm", type=float, required=True)
    cal.add_argument("--step", type=int, default=1)
    cal.add_argument("--holdout-start", type=int, required=True, help="first reserved raw frame (zero based)")
    cal.set_defaults(action=calibrate)
    check = modes.add_parser("audit", help="project archived stereo points without refitting")
    for key in ("rig", "take", "probe", "videos", "out"):
        check.add_argument(key, type=Path)
    check.add_argument("--holdout", required=True)
    check.add_argument("--p95-limit-px", type=float, required=True)
    check.set_defaults(action=audit)
    report = stereo["publish"](parser.parse_args())
    if report.get("status") == "stop":
        raise SystemExit(3)


if __name__ == "__main__":
    main()
