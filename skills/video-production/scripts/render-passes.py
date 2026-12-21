"""Render the active reviewed Cycles scene to a fresh multilayer take."""
import argparse
import sys
from pathlib import Path

import bpy


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("out", type=Path)
    parser.add_argument("start", type=int)
    parser.add_argument("end", type=int)
    parser.add_argument("--samples", type=int, required=True)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    scene = bpy.context.scene
    layer = bpy.context.view_layer
    render = scene.render
    if not bpy.data.filepath or not scene.camera or render.engine != "CYCLES":
        parser.error("Load a trusted Cycles scene with a camera first")
    if len(layer.lightgroups) < 2 or len(scene.view_layers) != 1:
        parser.error("Use a single view layer with at least two assigned light groups")
    if not 1 <= args.start <= args.end <= 1048574 or args.samples < 1:
        parser.error("Expected positive ordered frame range and samples")
    if render.use_multiview or render.use_border or not layer.use:
        parser.error("Use one enabled full-frame view")
    render.use_sequencer = False
    render.use_compositing = False
    render.use_persistent_data = True
    scene.cycles.device = "CPU"
    scene.cycles.samples = args.samples
    scene.cycles.use_denoising = False
    layer.use_pass_z = True
    layer.use_pass_combined = True
    layer.use_pass_cryptomatte_object = True
    layer.pass_cryptomatte_depth = 6
    render.image_settings.media_type = "MULTI_LAYER_IMAGE"
    render.image_settings.color_depth = "32"
    render.image_settings.exr_codec = "ZIPS"
    render.use_file_extension = True
    out = args.out.resolve()
    out.mkdir()
    for number in range(args.start, args.end + 1):
        scene.frame_set(number)
        file = out / f"{number:06}.exr"
        render.filepath = str(file)
        if bpy.ops.render.render(write_still=True) != {"FINISHED"} or not file.is_file():
            raise RuntimeError(f"Missing pass file {file}")


if __name__ == "__main__":
    main()
