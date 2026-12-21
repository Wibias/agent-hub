"""Audit one opaque Blender take and make reference, selective and relit RGB frames."""
import argparse
import json
import tempfile
from pathlib import Path

import numpy as np
import OpenEXR
import OpenImageIO as oiio


def load_passes(file, layer, groups, subject):
    src = OpenEXR.File(str(file), separate_channels=True)
    metadata = src.header()
    if metadata.get("colorInteropID") != "lin_rec709_scene":
        raise ValueError("Expected scene-linear Rec.709")
    channels = {}
    for part in src.parts:
        for name, channel in part.channels.items():
            if name in channels:
                raise ValueError(f"Duplicate channel {name}")
            channels[name] = channel.pixels

    def get(name):
        key = f"{layer}.{name}"
        if key not in channels:
            raise ValueError(f"Missing channel {key}")
        plane = channels[key]
        if plane.dtype != np.float32 or not np.isfinite(plane).all():
            raise ValueError(f"Expected finite float32 {key}")
        return plane

    def rgb(name):
        return np.stack([get(f"{name}.{c}") for c in "RGB"], axis=-1)

    base = rgb("Combined")
    z = get("Depth.Z")
    if (get("Combined.A") != 1).any() or (z <= 0).any():
        raise ValueError("Need opaque frames with positive depth")
    lights = [rgb("Combined_" + group) for group in groups]
    if any(not light.any() for light in lights):
        raise ValueError("Empty light group")
    prefix = next((k[:-4] for k, v in metadata.items()
                   if k.startswith("cryptomatte/") and k.endswith("/name")
                   and v == layer + ".CryptoObject"), None)
    if not prefix or metadata.get(prefix + "conversion") != "uint32_to_float32":
        raise ValueError("Missing or unsupported Cryptomatte metadata")
    manifest = json.loads(metadata[prefix + "manifest"])
    if subject not in manifest:
        raise ValueError(f"Missing object {subject}")
    identifier = int(manifest[subject], 16)
    # Cryptomatte remaps reserved IEEE exponents before storing the ID.
    if (identifier >> 23) & 255 in (0, 255):
        identifier ^= 1 << 23
    coverage = np.zeros_like(z)
    for rank in range(3):
        for id_channel, weight_channel in ("rg", "ba"):
            stem = f"CryptoObject{rank:02}."
            hit = get(stem + id_channel).view(np.uint32) == identifier
            weight = get(stem + weight_channel)
            if (weight < 0).any() or (weight > 1).any():
                raise ValueError("Invalid coverage")
            coverage += weight * hit
    if not coverage.any() or coverage.min() > 0 or coverage.max() > 1.00001:
        raise ValueError("Need visible subject and background")
    return base, z, lights, coverage


def compare_matte(path, coverage):
    image = oiio.ImageInput.open(str(path))
    if not image:
        raise ValueError(f"Cannot read {path}")
    try:
        pixels = image.read_image(format=oiio.FLOAT)
    finally:
        image.close()
    if pixels is None or pixels.shape != (*coverage.shape, 1):
        raise ValueError(f"Wrong matte size or channels {path}")
    mask = pixels[:, :, 0]
    error = float(np.max(np.abs(mask - coverage)))
    if not error <= 1 / 65535 + 1e-6:
        raise ValueError(f"Blender matte differs from EXR coverage by {error}")
    return mask, error


def selective(base, mask):
    changed = base.copy()
    inside = mask > 0
    original = base[inside]
    red, green, blue = original.T
    # A soft red key keeps orange skin and gold trim out of the costume grade.
    key = np.clip((red - 3 * np.maximum(green, blue)) / np.maximum(red, 1e-6) * 2, 0, 1)
    amount = mask[inside] * key
    changed[inside] += (original[:, ::-1] - original) * amount[:, None]
    return changed


def audit_selective(base, changed, coverage):
    delta = np.max(np.abs(changed - base), axis=2)
    outside = float(delta[coverage == 0].max())
    if outside != 0 or not np.isfinite(delta).all() or delta.max() == 0:
        raise ValueError("Selective change leaked or had no effect")
    return outside, int(np.count_nonzero(delta))


def relight(base, z, key, practical, near, far):
    # Preserve the residual (including ungrouped emission and world).
    result = base - key * np.float32(0.82) + practical * np.array(
        [0.35, -0.37, -0.62], dtype=np.float32)
    haze = np.clip((z - near) / (far - near), 0, 1) * np.float32(0.32)
    result += (np.array([0.08, 0.14, 0.4], dtype=np.float32) - result) * haze[..., None]
    return result


def write_rgb(path, linear):
    # BT.709 preview transfer, clipped to SDR. No Blender display look baked in.
    x = np.clip(linear, 0, 1)
    y = np.where(x < 0.018, 4.5 * x, 1.099 * np.power(x, 0.45) - 0.099)
    pixels = np.rint(y * 255).astype(np.uint8)
    h, w, _ = pixels.shape
    out = oiio.ImageOutput.create(str(path))
    spec = oiio.ImageSpec(w, h, 3, oiio.UINT8)
    spec.attribute("png:compressionLevel", 1)
    if not out.open(str(path), spec):
        raise OSError(out.geterror())
    try:
        if not out.write_image(pixels):
            raise OSError(out.geterror())
    finally:
        if not out.close():
            raise OSError(out.geterror())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("take", type=Path)
    parser.add_argument("masks", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("start", type=int)
    parser.add_argument("end", type=int)
    parser.add_argument("--object", required=True)
    parser.add_argument("--layer", required=True)
    parser.add_argument("--groups", nargs=2, required=True)
    parser.add_argument("--depth", nargs=2, type=float, required=True)
    args = parser.parse_args()
    near, far = args.depth
    if not (0 <= near < far < float("inf") and 1 <= args.start <= args.end
            and len(set(args.groups)) == 2):
        parser.error("Use ordered frames, increasing depth, and two distinct groups")
    if args.out.exists():
        parser.error("Use a fresh output directory")
    with tempfile.TemporaryDirectory(dir=args.out.parent) as tmp:
        frames = Path(tmp) / "frames"
        frames.mkdir()
        recompose(args, frames)
        frames.rename(args.out)


def recompose(args, frames):
    near, far = args.depth
    size = None
    with (frames / "audit.jsonl").open("x", encoding="utf-8") as log:
        for number in range(args.start, args.end + 1):
            stem = f"{number:06}"
            base, z, lights, coverage = load_passes(
                args.take / (stem + ".exr"), args.layer, args.groups, args.object)
            if size is not None and base.shape != size:
                raise ValueError("Frame dimensions changed")
            size = base.shape
            mask, error = compare_matte(args.masks / (stem + ".png"), coverage)
            changed = selective(base, mask)
            outside, count = audit_selective(base, changed, coverage)
            lit = relight(base, z, *lights, near, far)
            if not np.isfinite(lit).all() or np.array_equal(lit, base):
                raise ValueError("Invalid or unchanged relight")
            for label, frame in (("base", base), ("actor", changed), ("dusk", lit)):
                write_rgb(frames / f"{label}-{stem}.png", frame)
            record = dict(frame=number, width=size[1], height=size[0],
                          depth=[float(z.min()), float(z.max())], mask_error=error,
                          light_max=[float(a.max()) for a in lights],
                          outside_max=outside, changed_pixels=count)
            print(json.dumps(record), file=log, flush=True)


if __name__ == "__main__":
    main()
