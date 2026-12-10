from pathlib import Path
import struct
import subprocess
from types import SimpleNamespace
import sys
import tempfile
import zlib

import bpy

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).parent))
from compression import BASIS, EncodingCache, _run_cli, _ktx_effort, _check_ktx, _glb, _glb_bytes, blender_geometry_options, compress_glb, inspect_glb_compression


def png(rgb=(128, 64, 192, 255), size=64):
    def part(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    return (b"\x89PNG\r\n\x1a\n" + part(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
            + part(b"IDAT", zlib.compress((b"\0" + bytes(rgb) * size) * size)) + part(b"IEND", b""))


def fixture(file):
    doc = dict(asset={"version": "2.0"}, buffers=[{"byteLength": 0}],
               bufferViews=[], images=[], textures=[], materials=[])
    blob = bytearray()

    def embed(name, color):
        src = png(color)
        i = len(doc["bufferViews"])
        doc["bufferViews"].append(dict(buffer=0, byteLength=len(src), byteOffset=len(blob)))
        doc["images"].append(dict(bufferView=i, mimeType="image/png", name=name))
        doc["textures"].append(dict(source=len(doc["images"]) - 1))
        blob.extend(src)
        blob.extend(b"\0" * (-len(blob) % 4))
        return len(doc["textures"]) - 1

    wood = embed("grain", (128, 64, 192, 255))
    sign = embed("signage", (249, 249, 249, 255))
    glass = embed("tint", (55, 75, 120, 110))
    part = embed("panel", (115, 160, 200, 255))
    doc["materials"] = [
        dict(name=name, pbrMetallicRoughness={"baseColorTexture": {"index": i}})
        for name, i in [("Oak", wood), ("Signage", sign), ("Glass", glass), ("Rim", part), ("Unselected", part)]
    ]
    doc["materials"][0]["normalTexture"] = {"index": sign}
    doc["accessors"]=[dict(bufferView=len(doc["bufferViews"]),count=4,componentType=5126,type="SCALAR")]
    doc["bufferViews"].append(dict(buffer=0,byteOffset=len(blob),byteLength=16))
    blob.extend(b"preserved-binary")
    doc["buffers"][0]["byteLength"] = len(blob)
    file.write_bytes(_glb_bytes(doc, blob))


def embedded(doc, blob, i):
    view = doc["bufferViews"][doc["images"][i]["bufferView"]]
    return blob[view["byteOffset"]:view["byteOffset"] + view["byteLength"]]


def main():
    with tempfile.TemporaryDirectory(prefix="dwa-native-compression-test-") as work:
        file = Path(work) / "fixture.glb"
        fixture(file)
        before = file.read_bytes()
        assert _ktx_effort(94, (2048, 2048)) == 2 and _ktx_effort(94, (128, 128)) == 4
        calls = []
        dst = Path(work) / "attempt.ktx2"
        def timeout_first(command, **_):
            assert not dst.exists()
            calls.append(command[command.index("--uastc-quality") + 1])
            if len(calls) == 1:
                dst.write_bytes(b"unfinished")
                raise subprocess.TimeoutExpired(command, 180)
            return SimpleNamespace(returncode=0)
        assert _run_cli(["ktx", "--uastc-quality", "4"], 4, Path(work), dst, timeout_first) == 2
        assert calls == ["4", "2"]
        cache = EncodingCache()
        compress_glb(file, texture_profile="uastc", only_materials=["Oak"], encode_cache=cache)
        result = file.read_bytes()
        file.write_bytes(before)
        compress_glb(file, texture_profile="uastc", only_materials=["Oak"], encode_cache=cache)
        assert cache.hits == 1 and file.read_bytes() == result
        file.write_bytes(before)
        assert compress_glb(file)["usesKtx2"] is False
        assert before == file.read_bytes()

        try:
            compress_glb(file, texture_profile="etc1s")
            raise AssertionError("Missing allowlist")
        except ValueError:
            pass
        try:
            compress_glb(file, texture_profile="etc1s", only_materials=["missing"])
            raise AssertionError("Unknown allowed material name")
        except ValueError:
            pass

        for profile in ["etc1s", "uastc"]:
            file.write_bytes(before)
            report = compress_glb(file, texture_profile=profile, quality=80,
                                  only_materials=["Oak", "Signage", "Glass", "Rim"],
                                  materials={"Oak": {"max_size": 32, "quality": 91}})
            assert report["usesKtx2"], report
            assert len(report["textures"]) == 1, report
            row = report["textures"][0]
            assert (row["width"], row["height"], row["mipCount"], row["quality"], row["srgb"]) == (32, 32, 1, 91, True), row
            assert row["meanAbsoluteRgbError"] < 0.02 and row["p95AbsoluteRgbError"] < 0.04, row
            old_doc, old_blob = _glb(before)
            doc, blob = _glb(file.read_bytes())
            assert BASIS in doc["extensionsUsed"] and BASIS in doc["extensionsRequired"]
            assert doc["textures"][0]["extensions"][BASIS]["source"] == 0
            assert doc["samplers"][doc["textures"][0]["sampler"]]["minFilter"] == 9729
            assert doc["images"][0]["mimeType"] == "image/ktx2" and _check_ktx(embedded(doc, blob, 0)) == (32, 32, 1)
            assert all(embedded(doc, blob, i) == embedded(old_doc, old_blob, i) for i in [1, 2, 3])
            view=doc["bufferViews"][doc["accessors"][0]["bufferView"]]
            assert blob[view["byteOffset"]:view["byteOffset"]+view["byteLength"]]==b"preserved-binary"
            assert {r["reason"] for r in report["skipped"]} >= {"non-opaque-or-invalid-pixels", "protected-or-shared-image"}
            print(profile, report)

        doc, blob = _glb(before)
        doc["extensionsUsed"] = ["EXT_texture_webp"]
        doc["textures"][0]["extensions"] = {"EXT_texture_webp": {"source": 1}}
        dual_source = _glb_bytes(doc, blob)
        file.write_bytes(dual_source)
        report = compress_glb(file, texture_profile="etc1s", only_materials=["Oak"])
        assert not report["usesKtx2"] and file.read_bytes() == dual_source
        assert report["skipped"][0]["reason"] == "protected-or-shared-image"

        mesh = Path(work) / "geometry.glb"
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.mesh.primitive_uv_sphere_add()
        result = bpy.ops.export_scene.gltf(filepath=str(mesh), export_format="GLB",
                                          **blender_geometry_options(bpy, "draco"))
        assert "FINISHED" in result
        assert inspect_glb_compression(mesh) == dict(texture=False, geometry=True, dracoPrimitives=1)
        print("PASS: real Blender native ETC1S/UASTC + Draco geometry export")


if __name__ == "__main__":
    main()
