"""Extract a named object matte from cached Blender multipart frames."""
import argparse
import sys
from pathlib import Path

import bpy


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("take", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("object")
    parser.add_argument("start", type=int)
    parser.add_argument("end", type=int)
    parser.add_argument("--size", type=int, nargs=2, required=True)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    if args.start < 1 or args.end < args.start or "," in args.object:
        parser.error("Use positive ordered frames and one unambiguous object name")
    # Use only a cached image and an output in a fresh process. No Render Layers.
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    graph = bpy.data.node_groups.new("Object matte", "CompositorNodeTree")
    s.compositing_node_group = graph
    graph.interface.new_socket(name="Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    output = graph.nodes.new("NodeGroupOutput")
    matte = graph.nodes.new("CompositorNodeCryptomatteV2")
    matte.source = "IMAGE"
    graph.links.new(matte.outputs["Matte"], output.inputs["Image"])
    s.view_settings.view_transform = "Raw"
    r = s.render
    r.resolution_x, r.resolution_y = args.size
    r.resolution_percentage = 100
    r.engine = "CYCLES"
    r.compositor_device = "CPU"
    r.compositor_precision = "FULL"
    r.use_compositing = True
    r.dither_intensity = 0
    r.image_settings.file_format = "PNG"
    r.image_settings.color_mode = "BW"
    r.image_settings.color_depth = "16"
    r.image_settings.compression = 10
    out = args.out.resolve()
    out.mkdir()
    for number in range(args.start, args.end + 1):
        path = args.take.resolve() / f"{number:06}.exr"
        img = bpy.data.images.load(str(path))
        matte.image = img
        if not matte.layer_name.endswith(".CryptoObject"):
            raise ValueError(f"No object Cryptomatte in {path}")
        matte.matte_id = args.object
        dest = out / f"{number:06}.png"
        r.filepath = str(dest)
        if bpy.ops.render.render(write_still=True) != {"FINISHED"} or not dest.is_file():
            raise RuntimeError(f"No matte at {dest}")
        bpy.data.images.remove(img)


if __name__ == "__main__":
    main()
