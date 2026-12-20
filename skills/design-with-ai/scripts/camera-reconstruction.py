"""Recover a single fixed camera's poses from overlapping stills. CPU PyCOLMAP 4.2.1."""
import argparse
import json
import math
from pathlib import Path

import pycolmap as pc


def reconstruct(images, out, intrinsics):
    names = sorted(p.name for p in images.iterdir()
                   if p.is_file() and p.suffix.lower() in {".jpg", ".jpeg", ".png"})
    if not 6 <= len(names) <= 100:
        raise ValueError("Select 6–100 overlapping frames in a dedicated directory")
    reader = pc.ImageReaderOptions()
    if intrinsics:
        if not all(math.isfinite(x) and x > 0 for x in intrinsics):
            raise ValueError("Expected positive fx fy cx cy in pixels")
        reader.camera_model = "PINHOLE"
        reader.camera_params = ",".join(map(str, intrinsics))
    out.mkdir(parents=True, exist_ok=False)
    db = out / "matches.db"
    opts = pc.FeatureExtractionOptions()
    opts.num_threads = 6
    pc.extract_features(db, images, image_names=names, camera_mode=pc.CameraMode.SINGLE,
                        reader_options=reader, extraction_options=opts, device=pc.Device.cpu)
    matcher = pc.FeatureMatchingOptions()
    matcher.num_threads = 6
    pc.match_exhaustive(db, matching_options=matcher, device=pc.Device.cpu)
    sparse = out / "models"
    sparse.mkdir()
    models = pc.incremental_mapping(db, images, sparse)
    if not models:
        raise RuntimeError("No consistent camera model")
    key = max(models, key=lambda k: models[k].num_reg_images())
    rec = models[key]
    centers = {im.name: im.projection_center().tolist() for im in rec.images.values() if im.has_pose}
    report = dict(centers=centers, missing=sorted(set(names)-set(centers)),
                  points=rec.num_points3D(), error_px=rec.compute_mean_reprojection_error())
    (out / "poses.json").write_text(json.dumps(report, allow_nan=False, indent=2))
    if report["missing"] or not report["points"]:
        raise RuntimeError("Incomplete reconstruction, inspect poses.json and reshoot")
    target = out / "brush"
    pc.undistort_images(target, sparse / str(key), images, num_threads=6)
    result = pc.Reconstruction(target / "sparse")
    if result.num_reg_images() != len(names) or any(
            c.model_name != "PINHOLE" for c in result.cameras.values()):
        raise RuntimeError("Check undistorted cameras before training")
    print(target, len(names), report["points"], report["error_px"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("images", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--pinhole", type=float, nargs=4, metavar=("FX", "FY", "CX", "CY"))
    args = parser.parse_args()
    reconstruct(args.images.resolve(), args.out.resolve(), args.pinhole)
