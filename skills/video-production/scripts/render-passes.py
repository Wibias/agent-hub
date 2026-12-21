"""Render the active reviewed Cycles scene to a fresh multilayer take."""
import argparse
import json
import sys
from pathlib import Path

import bpy


def select_device(scene, backend):
    if backend == "CPU":
        scene.cycles.device = "CPU"
        return "CPU"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = backend
    devices = prefs.get_devices_for_type(backend)
    cards = [dev for dev in devices if dev.type == backend]
    if len(cards) != 1:
        raise RuntimeError(f"Expected one {backend} device, found {len(cards)}")
    for dev in devices:
        dev.use = dev.type == backend
    scene.cycles.device = "GPU"
    return cards[0].name


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("out", type=Path)
    parser.add_argument("start", type=int)
    parser.add_argument("end", type=int)
    parser.add_argument("--samples", type=int, required=True)
    parser.add_argument("--device", choices=["CPU", "CUDA", "OPTIX"], default="CPU")
    parser.add_argument("--adaptive", type=float)
    parser.add_argument("--size", type=int, nargs=2)
    parser.add_argument("--self-contained", action="store_true")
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
    if args.self_contained and (bpy.data.libraries or bpy.utils.blend_paths(packed=False)):
        parser.error("Use a self-contained take without external paths")
    if args.size:
        render.resolution_x, render.resolution_y = args.size
        render.resolution_percentage = 100
    if args.adaptive is not None:
        if not 0 <= args.adaptive <= 1:
            parser.error("Expected an adaptive threshold from zero to one")
        scene.cycles.use_adaptive_sampling = args.adaptive > 0
        scene.cycles.adaptive_threshold = args.adaptive
    card = select_device(scene, args.device)
    print("CYCLES_TARGET", json.dumps(dict(backend=args.device, device=card,
                                           version=bpy.app.version_string)), flush=True)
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
        print("PASS_READY", number, flush=True)


if __name__ == "__main__":
    main()
