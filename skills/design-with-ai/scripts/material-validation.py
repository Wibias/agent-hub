"""Decode GLTF/Plane maps and report the five material channels."""
import argparse
import hashlib
import json
from pathlib import Path

from PIL import Image, ImageStat


def validate(folder, size, vary=()):
    if size < 1 or size > 4096:
        raise ValueError("Invalid export size")
    maps, channels = {}, {}
    for kind in ("albedo", "normal", "orm"):
        name = f"material_{kind}.png"
        path = folder / name
        if path.is_symlink() or not path.is_file():
            raise ValueError(f"Missing regular file {name}")
        with Image.open(path, formats=["PNG"]) as image:
            if image.size != (size, size) or image.mode not in ("RGB", "RGBA") or image.is_animated:
                raise ValueError(f"Unexpected dimensions or encoding for {name}")
            image.verify()
        with Image.open(path, formats=["PNG"]) as image:
            rgb = image.convert("RGB")
            stats = ImageStat.Stat(rgb)
            maps[kind] = hashlib.sha256(rgb.tobytes()).hexdigest()
            if kind == "orm":
                for i, key in enumerate(("ao", "roughness", "metallic")):
                    channels[key] = dict(range=stats.extrema[i], stddev=stats.stddev[i])
            else:
                channels[kind] = dict(range=stats.extrema, stddev=max(stats.stddev))
            if kind == "normal" and stats.mean[2] <= 127:
                raise ValueError("Inspect tangent normal orientation or missing data")
    if len(set(maps.values())) != 3:
        raise ValueError("Duplicate map content. Inspect channel wiring")
    for key in vary:
        if key not in channels or channels[key]["stddev"] < 0.01:
            raise ValueError(f"Expected variation in {key}")
    return dict(size=size, rgb_sha256=maps, channels=channels)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("--size", type=int, required=True)
    parser.add_argument("--vary", nargs="+", default=[])
    args = parser.parse_args()
    print(json.dumps(validate(args.folder, args.size, args.vary), indent=2))
