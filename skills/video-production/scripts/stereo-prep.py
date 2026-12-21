"""Prepare a short, fixed, two-camera pinhole capture for multiview-capture.py."""
import argparse
from fractions import Fraction
import hashlib
import json
import math
from pathlib import Path
import subprocess
import tempfile
import tomllib

import cv2
import numpy as np


def require(condition, message):
    if not condition:
        raise ValueError(message)


def local(path):
    require(not str(path).startswith(("\\", "//")), "Use local files")
    path = path.resolve()
    require(not str(path).startswith(("\\", "//")), "Use local files")
    return path


def read(*cmd):
    return subprocess.run(cmd, check=True, stdout=subprocess.PIPE,
                          creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0)).stdout


def probe(path, audio=False):
    require(path.is_file() and path.suffix.lower() == ".mp4", "Need local MP4")
    streams = json.loads(read("ffprobe", "-v", "error", "-protocol_whitelist", "file",
                              "-show_streams", "-of", "json", path))["streams"]
    v, = [s for s in streams if s["codec_type"] == "video"]
    fps = Fraction(v["avg_frame_rate"])
    n = int(v["nb_frames"])
    require(fps.denominator == 1 and 1 <= fps <= 120 and 5 <= n <= fps*300
            and not any(s.get("rotation") for s in v.get("side_data_list", [])),
            "Need unrotated integer fps, at most five minutes")
    if audio:
        a, = [s for s in streams if s["codec_type"] == "audio"]
        require(abs(float(a["duration"])-n/fps) <= .08, "Audio length mismatch")
    for kind in (["v", "a"] if audio else ["v"]):
        frames = json.loads(read("ffprobe", "-v", "error", "-protocol_whitelist", "file",
                                 "-select_streams", kind, "-show_entries",
                                 "frame=best_effort_timestamp_time,nb_samples", "-of", "json", path))["frames"]
        pts = np.array([float(f["best_effort_timestamp_time"]) for f in frames])
        expected = (np.arange(n)/float(fps) if kind == "v" else
                    np.cumsum([0]+[int(f["nb_samples"]) for f in frames[:-1]])/int(a["sample_rate"]))
        require(len(pts) == len(expected) and np.allclose(pts, expected, rtol=0, atol=.0005),
                "Need zero-based continuous audio and CFR video")
    return int(fps), n, (v["width"], v["height"])


def relative(config):
    a, b = [config[f"cam_{i}"] for i in range(2)]
    r, s = [cv2.Rodrigues(np.array(c["rotation"]))[0] for c in (a, b)]
    rot = s @ r.T
    return rot, np.array(b["translation"]) - rot @ a["translation"]


def validate(config, holdout):
    rot, trans = relative(config)
    (k, d), (k1, d1) = [(np.array(c["matrix"]), np.array(c["distortions"]))
                        for c in (config["cam_0"], config["cam_1"])]
    errors = []
    for _, df in holdout.groupby("sync_index"):
        views = [df[df.cam_id == i].set_index("keypoint_id") for i in range(2)]
        common = views[0].index.intersection(views[1].index)
        if len(common) < 10:
            continue
        uv, target = [view.loc[common, ["img_loc_x", "img_loc_y"]].to_numpy(float) for view in views]
        xyz = views[0].loc[common, ["obj_loc_x", "obj_loc_y", "obj_loc_z"]].to_numpy(float)
        ok, rv, t = cv2.solvePnP(xyz, uv, k, d)
        require(ok and t[2, 0] > 0, "Invalid board pose")
        points = (xyz @ cv2.Rodrigues(rv)[0].T + t.ravel()) @ rot.T + trans
        require(points[:, 2].min() > 0, "Board behind camera")
        pixels = cv2.projectPoints(points, np.zeros(3), np.zeros(3), k1, d1)[0][:, 0]
        errors.append(np.linalg.norm(pixels-target, axis=1))
    require(len(errors) >= 3, "Need three held-out board poses")
    p95 = float(np.percentile(np.concatenate(errors), 95))
    require(p95 < 3, f"Held-out view error {p95:.2f} px. Check timing, board and lenses")
    return dict(held_out_frames=len(errors), p95_px=p95, baseline_m=float(np.linalg.norm(trans)))


def calibrate(args, dest):
    from caliscope import api
    require(0 < args.square_cm < 100 and args.step >= 1, "Measure one square in cm")
    board = api.Charuco.from_squares(8, 6, args.square_cm)
    videos = {i: local(args.pair / f"cam_{i}.mp4") for i in range(2)}
    info = [probe(p) for p in videos.values()]
    require(info[0][:2] == info[1][:2] and 20 <= math.ceil(info[0][1]/args.step) <= 150,
            "Match counts and rates. Sample 20 to 150 synchronized frames with --step")
    df = api.extract_image_points_multicam(videos, api.CharucoTracker(board),
                                          frame_step=args.step, progress=None).df
    df = df[df.groupby(["sync_index", "keypoint_id"]).cam_id.transform("nunique") == 2]
    indices = sorted(df.sync_index.unique())
    held = df.sync_index.isin(indices[::5])
    config, report = fit_rig(board, info, df[~held].copy(), dest)
    report.update(validate(config, df[held]))
    require(report["baseline_m"] > .01, "Degenerate baseline")
    return dict(report, square_cm=args.square_cm, units="metres", step=args.step)


def fit_rig(board, info, training, dest):
    from caliscope import api
    fit = api.ImagePoints(training)
    cameras = {}
    report = {}
    for i in range(len(info)):
        result = api.calibrate_intrinsics(fit, api.CameraData(i, info[i][2]))
        m = result.report
        require(m.frames_used >= 12 and m.orientation_sufficient and m.rmse < 1
                and m.coverage_fraction >= .5, f"Insufficient calibration diversity or accuracy {m}")
        report[f"cam_{i}"] = dict(frames=m.frames_used, rmse_px=float(m.rmse))
        cameras[i] = result.camera
    volume = api.CaptureVolume.bootstrap(fit, api.CameraArray(cameras),
                                         api.ConstraintSet.from_charuco(board)).optimize(max_nfev=60)
    path = dest / "calibration.toml"
    volume.camera_array.to_aniposelib_toml(path)
    config = tomllib.loads(path.read_text("utf8"))
    return config, report


RATE = 4000
ALIGN_SHA = "7e48bae40332703305e18d6b01eb01479085ad934ebcb2b64c99a2a6097b2877"


def samples(path):
    raw = read("ffmpeg", "-v", "error", "-nostdin", "-protocol_whitelist", "file",
               "-i", path, "-map", "0:a:0", "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-")
    x = np.frombuffer(raw, "<f4").astype(float)
    return x - x.mean()


def estimate(x, y, coarse=True):
    """Fit t1 = offset + slope * t0 from unique, separated waveform matches."""
    from scipy.signal import correlate, resample_poly
    rate = RATE if coarse else RATE*2
    if not coarse:
        x, y = resample_poly(x, 2, 1), resample_poly(y, 2, 1)
    n = rate // 2 if coarse else 2*rate
    require(min(len(x), len(y)) >= 10*rate, "Need at least ten seconds")
    energy = np.cumsum(np.r_[0., y*y])
    norm = np.sqrt(np.maximum(energy[n:]-energy[:-n], 1e-12))
    matches = []
    for i in np.linspace(0, len(x)-n, 19, dtype=int):
        w = x[i:i+n]
        w = w - w.mean()
        power = np.linalg.norm(w)
        if power < .001*np.sqrt(n):
            continue
        scores = correlate(y, w, mode="valid", method="fft") / (power*norm)
        j = int(scores.argmax())
        peak = scores[j]
        scores[max(0, j-rate//100):j+rate//100+1] = 0
        if peak >= .45 and peak-scores.max() > .10:
            matches.append([(i+n/2)/rate, (j-i)/rate, float(peak)])
    require(len(matches) >= 8, "Insufficient unique audio. Check silence, loops and overlap")
    t, lags, _ = np.array(matches).T
    require(np.ptp(t) >= .7*len(x)/rate, "Insufficient time coverage")
    drift, offset = np.polyfit(t, lags, 1)
    residual = float(np.max(np.abs(lags-(offset+drift*t))))
    if coarse:
        # Short chirps can correlate one cycle away. Use consensus only for
        # initialization. Every accepted long window must pass the final fit.
        from scipy.stats import theilslopes
        drift, offset, *_ = theilslopes(lags, t, method="joint")
        support = np.abs(lags-(offset+drift*t)) <= .006
        require(support.sum() >= max(8, .75*len(t)) and np.ptp(t[support]) >= .7*len(x)/rate
                and abs(drift) <= .0016, "Unstable audio clock or discontinuity")
        # Undo coarse drift before correlating longer windows to resolve nearby cycle peaks.
        grid = np.arange(len(y))
        fine = estimate(x, np.interp(grid*(1+drift), grid, y, right=0), False)
        initial = drift
        offset = fine["offset_s"]*(1+drift)
        drift = (1+fine["ppm"]/1e6)*(1+drift)-1
        residual = fine["max_residual_s"]
        matches = [[t, (t+lag)*(1+initial)-t, peak]
                   for t, lag, peak in fine["windows"]]
    require(residual <= .002 and abs(drift) <= .0015, f"Unstable audio clock {drift}, residual {residual}")
    return dict(offset_s=float(offset), ppm=float(drift*1e6), max_residual_s=residual,
                windows=matches)


def align_clock(exe, paths, dest):
    require(hashlib.sha256(exe.read_bytes()).hexdigest() == ALIGN_SHA,
            "Expected verified Windows Align CLI 0.4.1")
    path = dest / "align.json"
    read(exe, "sync", "--output-json", path, *paths)
    result = json.loads(path.read_text("utf8"))
    require(not result["unmatched"] and len(result["islands"]) == 1, "Align found no pair")
    match, = result["matches"]
    require(match["evidence"] == "waveform" and match["anchors"] >= 3
            and match["confidence"] >= .5, "Weak Align waveform evidence")
    clips = {c["id"]: Path(c["url"]) for c in result["project"]["clips"]}
    order = [clips[match[key]] for key in ("left", "right")]
    offset = match["offset"]["value"] / match["offset"]["timescale"]
    speed = 1 + match["driftPPM"]/1e6
    if order == paths[::-1]:
        offset, speed = -offset/speed, 1/speed
    else:
        require(order == paths, "Align clip mismatch")
    return dict(offset_s=offset, ppm=(speed-1)*1e6)


def render(src, dst, start, speed, fps, count):
    vf = (f"settb=AVTB,setpts=(PTS-{start:.10f}/TB)/{speed:.12f},"
          f"fps={fps}:start_time=0:round=near,trim=end_frame={count}")
    af = (f"aresample=96000,atrim=start_sample={round(start*96000)},asetpts=N/SR/TB,"
          f"asetrate={round(96000*speed)},aresample=48000,atrim=end_sample={round(count*48000/fps)}")
    read("ffmpeg", "-v", "error", "-nostdin", "-n", "-protocol_whitelist", "file",
         "-i", src, "-map", "0:v:0", "-map", "0:a:0", "-vf", vf, "-af", af,
         "-c:v", "libx264", "-preset", "veryfast", "-crf", "14", "-pix_fmt", "yuv420p",
         "-c:a", "aac", "-b:a", "192k", "-map_metadata", "-1", dst)


def sync(args, dest):
    paths = [local(p) for p in args.inputs]
    require(not paths[0].samefile(paths[1]), "Use two cameras")
    info = [probe(p, True) for p in paths]
    fps = info[0][0]
    require(fps == info[1][0], "Match native fps")
    clock = estimate(*(samples(p) for p in paths))
    other = align_clock(local(args.align), paths, dest)
    offset = clock["offset_s"]
    speed = 1 + clock["ppm"]/1e6
    duration = info[0][1]/fps
    for t in (0, duration):
        delta = offset-other["offset_s"] + (clock["ppm"]-other["ppm"])*t/1e6
        require(abs(delta) <= min(.005, .35/fps), "Align and SciPy disagree")
    first = max(0, math.ceil(-offset*fps/speed))
    last = min(info[0][1], math.floor((info[1][1]-offset*fps)/speed))
    count = last-first
    starts = [first/fps, offset+speed*first/fps]
    require(count >= 11*fps, "Too little common footage")
    outputs = [dest / f"cam_{i}.mp4" for i in range(2)]
    for i, src in enumerate(paths):
        render(src, outputs[i], starts[i], (1, speed)[i], fps, count)
        require(probe(outputs[i], True) == (fps, count, info[i][2]), "Check rendered pair")
    after = estimate(*(samples(p) for p in outputs))
    require(max(abs(lag) for _, lag, _ in after["windows"]) <= min(.003, .35/fps),
            "Residual sync error")
    return dict(scipy=clock, align=other, decoded=after, starts_s=starts, fps=fps, frames=count)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_subparsers(required=True)
    cal = modes.add_parser("calibrate")
    cal.add_argument("pair", type=Path)
    cal.add_argument("--square-cm", type=float, required=True)
    cal.add_argument("--step", type=int, default=1)
    cal.set_defaults(action=calibrate)
    cal.add_argument("out", type=Path)
    clips = modes.add_parser("sync")
    clips.add_argument("inputs", nargs=2, type=Path)
    clips.add_argument("out", type=Path)
    clips.add_argument("--align", type=Path, required=True)
    clips.set_defaults(action=sync)
    publish(parser.parse_args())


def publish(args):
    cv2.setNumThreads(3)
    out = local(args.out)
    require(not out.exists(), "Use a fresh destination")
    with tempfile.TemporaryDirectory(dir=out.parent) as tmp:
        folder = Path(tmp) / "checked"
        folder.mkdir()
        report = args.action(args, folder)
        data = json.dumps(report, indent=2, allow_nan=False)
        (folder / "report.json").write_text(data, "utf8")
        folder.rename(out)
        print(data)
        return report


if __name__ == "__main__":
    main()
