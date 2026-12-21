"""Convert RGB working buffers using a fixed built-in OCIO config, without a display look."""
import argparse
from pathlib import Path

import numpy as np
import PyOpenColorIO as ocio

CONFIG = "cg-config-v2.2.0_aces-v1.3_ocio-v2.4"
SPACES = {"linear709": "Linear Rec.709 (sRGB)", "srgb": "sRGB Encoded Rec.709 (sRGB)",
          "acescg": "ACEScg", "linear2020": "Linear Rec.2020"}


def convert(rgb, source, target):
    if (rgb.ndim != 3 or rgb.shape[-1] != 3 or not rgb.size or rgb.dtype.kind != "f"
            or not np.isfinite(rgb).all()):
        raise ValueError("Expected finite H x W x 3 floating-point RGB")
    pixels = np.array(rgb, dtype=np.float32, order="C", copy=True)
    config = ocio.Config.CreateFromBuiltinConfig(CONFIG)
    processor = config.getProcessor(SPACES[source], SPACES[target]).getDefaultCPUProcessor()
    processor.applyRGB(pixels)
    if not np.isfinite(pixels).all():
        raise ValueError("Non-finite transformed pixels")
    return pixels


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--source", required=True, choices=SPACES)
    parser.add_argument("--target", required=True, choices=SPACES)
    args = parser.parse_args()
    if args.input.suffix != ".npy" or args.output.suffix != ".npy":
        parser.error("Use .npy files for RGB arrays")
    result = convert(np.load(args.input, allow_pickle=False), args.source, args.target)
    with args.output.open("xb") as f:
        np.save(f, result, allow_pickle=False)
