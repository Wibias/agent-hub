"""Opt-in native Basis Universal for explicitly approved opaque glTF color textures."""
from collections import OrderedDict, defaultdict
import hashlib
import json
import os
from pathlib import Path
import re
import struct
import subprocess
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import zlib

MAGIC = b"glTF"
KTX_MAGIC = b"\xabKTX 20\xbb\r\n\x1a\n"
BASIS = "KHR_texture_basisu"
DRACO = "KHR_draco_mesh_compression"
PROFILES = {"off", "etc1s", "uastc"}
IMAGE_SUFFIX = {"image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp"}
ALLOWED_EXTENSIONS = {
    DRACO, "KHR_texture_transform", "KHR_materials_unlit", "KHR_lights_punctual",
    "KHR_materials_clearcoat", "KHR_materials_specular", "KHR_materials_sheen",
    "KHR_materials_transmission", "KHR_materials_ior", "KHR_materials_emissive_strength",
    "KHR_materials_anisotropy", "KHR_materials_volume", "KHR_materials_iridescence",
    "KHR_materials_variants", "KHR_animation_pointer", "KHR_mesh_quantization",
    "EXT_texture_webp",
}
TEXTURE_SAFETY_NAMES = re.compile(
    r"(?<![a-z])(?:text|labels?|signage|glyphs?|alpha|masks?|normals?|decals?|fonts?)(?![a-z])"
)


def blender_geometry_options(bpy, mode="off"):
    if mode == "off":
        return {}
    if mode != "draco":
        raise ValueError("Geometry compression must be off or draco")
    from io_scene_gltf2 import is_draco_available

    props = bpy.ops.export_scene.gltf.get_rna_type().properties.keys()
    if "export_draco_mesh_compression_enable" not in props or not is_draco_available():
        raise RuntimeError("Blender native Draco encoder unavailable")
    return dict(export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6,
                export_draco_position_quantization=16, export_draco_normal_quantization=12,
                export_draco_texcoord_quantization=16)


def _glb(data):
    if len(data) < 28 or struct.unpack_from("<4sII", data) != (MAGIC, 2, len(data)):
        raise ValueError("Expected a complete glTF 2.0 binary")
    json_length, json_type = struct.unpack_from("<I4s", data, 12)
    start_bin = 20 + json_length
    if json_type != b"JSON" or start_bin + 8 > len(data):
        raise ValueError("Expected one JSON and one BIN chunk")
    bin_length, bin_type = struct.unpack_from("<I4s", data, start_bin)
    if bin_type != b"BIN\0" or start_bin + 8 + bin_length != len(data):
        raise ValueError("Unexpected GLB chunks")
    doc = json.loads(data[20:start_bin])
    buffers = doc.get("buffers", [])
    if (len(buffers) != 1 or "uri" in buffers[0] or
            not 0 <= bin_length - buffers[0]["byteLength"] <= 3):
        raise ValueError("Expected one embedded buffer")
    return doc, data[start_bin + 8:start_bin + 8 + buffers[0]["byteLength"]]


def _padded(data, byte=b"\0"):
    return data + byte * (-len(data) % 4)


def _glb_bytes(doc, binary):
    payload = _padded(json.dumps(doc, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode(), b" ")
    binary = _padded(binary)
    return (struct.pack("<4sII", MAGIC, 2, 28 + len(payload) + len(binary))
            + struct.pack("<I4s", len(payload), b"JSON") + payload
            + struct.pack("<I4s", len(binary), b"BIN\0") + binary)


def _texture_uses(node, path=()):
    if not isinstance(node, dict):
        return
    for key, value in node.items():
        next_path = path + (key,)
        if key.lower().endswith("texture") and isinstance(value, dict) and type(value.get("index")) is int:
            yield value["index"], next_path
        elif key != "extras":
            if isinstance(value, list):
                for item in value:
                    yield from _texture_uses(item, next_path)
            else:
                yield from _texture_uses(value, next_path)


def _size(width, height, max_size):
    if min(width, height) < 4:
        return None
    scale = min(1, max_size / max(width, height)) if max_size else 1
    if scale == 1:
        return (width, height) if width % 4 == 0 and height % 4 == 0 else None
    return max(4, int(width * scale) // 4 * 4), max(4, int(height * scale) // 4 * 4)


def _pinned_ktx_cli(profile, path, sha256, library_sha256):
    if all(value is None for value in (path, sha256, library_sha256)):
        return None
    if profile != "uastc" or path is None:
        raise ValueError("A pinned KTX CLI is only supported with the uastc profile")
    binary = Path(path)
    if not binary.is_absolute() or binary.name.lower() != ("ktx.exe" if os.name == "nt" else "ktx"):
        raise ValueError("Supply the absolute path to the official Khronos ktx binary")
    binary = binary.resolve(strict=True)

    def verify(file, expected):
        if not isinstance(expected, str) or not re.fullmatch(r"[a-fA-F0-9]{64}", expected):
            raise ValueError(f"Supply a SHA-256 pin for {file.name}")
        with file.open("rb") as handle:
            actual = hashlib.file_digest(handle, "sha256").hexdigest()
        if actual != expected.lower():
            raise ValueError(f"KTX CLI SHA-256 mismatch: {file.name}")

    verify(binary, sha256)
    if os.name == "nt":
        verify(binary.with_name("ktx.dll"), library_sha256)
    elif library_sha256 is not None:
        raise ValueError("The adjacent ktx.dll pin is only supported on Windows")
    return binary


def _write_rgb_png(path, pixels, width, height, np):
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data))

    rgb = np.rint(np.clip(pixels.reshape(height, width, 4)[::-1, :, :3], 0, 1) * 255).astype(np.uint8)
    rows = b"".join(b"\0" + row.tobytes() for row in rgb)
    path.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">2I5B", width, height, 8, 2, 0, 0, 0))
                     + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b""))


class EncodingCache:
    """Bounded export-local cache of round-trip-validated encodes; no reused process state."""
    def __init__(self, budget=48*2**20):
        self.budget = budget
        self.bytes = 0
        self.values = OrderedDict()
        self.hits = 0

    def encode(self, key, work):
        if key in self.values:
            self.hits += 1
            self.values.move_to_end(key)
            return self.values[key], None
        encoded, reason = work()
        if encoded and len(encoded[0]) <= self.budget:
            size = len(encoded[0])
            while self.bytes + size > self.budget:
                _, previous = self.values.popitem(last=False)
                self.bytes -= len(previous[0])
            self.values[key] = encoded
            self.bytes += size
        return encoded, reason


def _ktx_effort(quality, size):
    requested = min(4, (quality - 1) // 20)
    # Large authoring maps remain full resolution; search effort is not a
    # quality metric. The same decode/alpha/error test still runs on all outputs.
    return min(requested, 2) if size[0] * size[1] >= 512 * 512 else requested


def _run_cli(command, effort, scratch, dst, run=subprocess.run):
    command = list(command)
    flag = command.index("--uastc-quality") + 1
    for attempt in (effort, max(0, effort-2)) if effort else (0,):
        command[flag] = str(attempt)
        dst.unlink(missing_ok=True)
        try:
            proc = run(command, cwd=scratch, capture_output=True, timeout=180, check=False,
                       creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0)
        except subprocess.TimeoutExpired:
            if attempt != effort or effort == 0:
                raise
            continue
        if proc.returncode:
            raise RuntimeError(f"Khronos KTX CLI encode failed ({proc.returncode}): "
                               + proc.stderr.decode(errors="replace")[-2000:])
        return attempt
    raise RuntimeError("Khronos KTX CLI did not produce an output")


def _encode(raster, suffix, settings, profile, scratch, ktx_cli=None):
    import bpy
    import numpy as np
    from io_scene_gltf2.io.imp.gltf2_io_ktx import KtxDecoder

    src, dst = scratch / ("source" + suffix), scratch / "target.ktx2"
    src.write_bytes(raster)
    image = bpy.data.images.load(str(src), check_existing=False)
    try:
        # Keep the encoded color channels, not a scene-linear rendering of the file.
        image.colorspace_settings.name = "Non-Color"
        if image.is_float:
            return None, "high-precision-source"
        width, height = image.size[:]
        if width * height > 32_000_000:
            return None, "texture-pixel-budget"
        size = _size(width, height, settings["max_size"])
        if size is None:
            return None, "unsupported-block-dimensions"
        pixels = np.empty(width * height * 4, dtype=np.float32)
        image.pixels.foreach_get(pixels)
        if not np.isfinite(pixels).all() or np.any(pixels[3::4] < 254.5 / 255):
            return None, "non-opaque-or-invalid-pixels"
        if size != (width, height):
            image.scale(*size)
            pixels = np.empty(size[0] * size[1] * 4, dtype=np.float32)
            image.pixels.foreach_get(pixels)
        dst.unlink(missing_ok=True)
        effective_effort = None
        if ktx_cli is None:
            from io_scene_gltf2.io.exp.ktx import KtxEncoder
            status = KtxEncoder.encode_file({}, dst, pixels, *size, 4, quality=settings["quality"],
                                           is_data=False, use_uastc=profile == "uastc",
                                           compress=9 if profile == "uastc" else 0)
            if status != 0:
                raise RuntimeError(f"Native KTX2 encode failed ({status})")
        else:
            rgb_path = scratch / "opaque-rgb.png"
            _write_rgb_png(rgb_path, pixels, *size, np)
            effort = _ktx_effort(settings["quality"], size)
            command = [str(ktx_cli), "create", "--generate-mipmap", "--format", "R8G8B8_SRGB", "--encode",
                       "uastc", "--uastc-quality", str(effort), "--assign-tf", "srgb", "--assign-primaries",
                       "bt709", "--zstd", "9", str(rgb_path), str(dst)]
            effective_effort = _run_cli(command, effort, scratch, dst)
        payload = dst.read_bytes()
        width2, height2, mip_count = _check_ktx(payload, profile)
        if ktx_cli is not None and mip_count != max(size).bit_length():
            raise RuntimeError("Khronos KTX CLI did not produce the full mip chain")
        w, h, decoded = KtxDecoder.decode_file(SimpleNamespace(), dst)
        if (width2, height2) != size or (w, h) != size or len(decoded) != len(pixels):
            raise RuntimeError("KTX2 round trip changed the pixel layout")
        values = np.asarray(decoded, dtype=np.float32)
        if not np.isfinite(values).all() or np.any(values[3::4] < 254.5 / 255):
            raise RuntimeError("KTX2 round trip changed alpha")
        difference = np.abs((values - pixels).reshape(-1, 4)[:, :3])
        mae = float(difference.mean())
        p95 = float(np.quantile(difference, .95))
        if mae > .04 or p95 > .10:
            return None, "roundtrip-color-error"
        return (payload, dict(width=w, height=h, sourceWidth=width, sourceHeight=height,
                              mipCount=mip_count, srgb=True, meanAbsoluteRgbError=mae,
                              encoder="khronos-ktx-cli" if ktx_cli else "blender-native",
                              p95AbsoluteRgbError=p95, quality=settings["quality"], effort=effective_effort)), None
    finally:
        bpy.data.images.remove(image)


def _check_ktx(data, profile=None):
    if not data.startswith(KTX_MAGIC) or len(data) < 104:
        raise ValueError("Native encoder did not produce KTX2")
    vk_format, _, width, height, depth, layers, faces, levels, supercompression = struct.unpack_from("<9I", data, 12)
    dfd_offset, dfd_size = struct.unpack_from("<2I", data, 48)
    if (vk_format != 0 or width <= 0 or height <= 0 or depth or layers or faces != 1 or levels <= 0
            or dfd_offset < 80 + levels * 24 or dfd_size < 24 or dfd_offset + dfd_size > len(data)):
        raise ValueError("Unexpected Basis Universal KTX2 layout")
    model, primaries, transfer = data[dfd_offset + 12:dfd_offset + 15]
    compatible = {"etc1s": {(163, 1)}, "uastc": {(166, 0), (166, 2)}}
    if primaries != 1 or transfer != 2 or (model, supercompression) not in (
            compatible[profile] if profile else compatible["etc1s"] | compatible["uastc"]):
        raise ValueError("Expected a Basis Universal sRGB DFD")
    spans = []
    for i in range(levels):
        start, length, decoded_length = struct.unpack_from("<3Q", data, 80 + i * 24)
        if not length or start < dfd_offset + dfd_size or start + length > len(data):
            raise ValueError("KTX2 mip payload lies outside the file")
        if model == 166:
            w, h = max(1, width >> i), max(1, height >> i)
            if decoded_length != ((w + 3) // 4) * ((h + 3) // 4) * 16:
                raise ValueError("KTX2 UASTC mip does not match expected block size")
        spans.append((start, start + length))
    ordered = sorted(spans)
    if any(before[1] > after[0] for before, after in zip(ordered, ordered[1:])):
        raise ValueError("KTX2 mip payloads overlap")
    return width, height, levels


def _policy(quality, max_size, materials, only_materials):
    def checked(q, size):
        if type(q) is not int or not 1 <= q <= 100:
            raise ValueError("KTX texture quality must be an integer in 1–100")
        if size is not None and (type(size) is not int or not 4 <= size <= 8192):
            raise ValueError("KTX max_size must be an integer in 4–8192")
        return {"quality": q, "max_size": size}

    default = checked(quality, max_size)
    if isinstance(only_materials, (str, bytes)) or (materials is not None and not isinstance(materials, dict)):
        raise ValueError("Supply exact material names and optional per-material policy objects")
    result = {name: default for name in (only_materials or ())}
    for name in result:
        if not isinstance(name, str) or not name.strip():
            raise ValueError("Material policy names must be nonempty strings")
    for name, options in (materials or {}).items():
        if (not isinstance(name, str) or not name.strip() or not isinstance(options, dict) or
                set(options) - {"quality", "max_size"}):
            raise ValueError("Invalid material compression policy")
        result[name] = checked(options.get("quality", quality), options.get("max_size", max_size))
    return result


def _view_span(view, binary):
    start, size = view.get("byteOffset", 0), view.get("byteLength")
    if (view.get("buffer") != 0 or type(start) is not int or type(size) is not int or
            start < 0 or size < 0 or start + size > len(binary)):
        raise ValueError("Invalid GLB buffer view")
    return start, start + size


def compress_glb(path, *, texture_profile="off", quality=85, max_size=None,
                 only_materials=None, materials=None, ktx_cli_path=None, ktx_cli_sha256=None,
                 ktx_cli_library_sha256=None, encode_cache=None):
    """Replace owned embedded raster views in place; return per-image and byte evidence.

    Blender 5.3's native bridge encodes one KTX2 level for either profile; it
    exposes no mip-generation option. Single-level textures use LINEAR min
    filtering, while protected textures retain their original samplers. A pinned
    Khronos CLI optionally emits a full UASTC mip chain instead.
    """
    if texture_profile not in PROFILES:
        raise ValueError("KTX texture profile must be off, etc1s, or uastc")
    ktx_cli = _pinned_ktx_cli(texture_profile, ktx_cli_path, ktx_cli_sha256, ktx_cli_library_sha256)
    path = Path(path)
    size = path.stat().st_size
    report = dict(profile=texture_profile, beforeBytes=size, afterBytes=size,
                  textures=[], skipped=[], usesKtx2=False)
    if texture_profile == "off":
        return report
    approved = _policy(quality, max_size, materials, only_materials)
    if not approved:
        raise ValueError("KTX compression requires explicitly approved opaque-color material names")
    from io_scene_gltf2.io.exp.ktx import KtxEncoder
    from io_scene_gltf2.io.imp.gltf2_io_ktx import KtxDecoder
    if ktx_cli is None:
        KtxEncoder.find_library()
    KtxDecoder.find_library()

    raw = path.read_bytes()
    doc, binary = _glb(raw)
    if set(doc.get("extensionsUsed", [])) - ALLOWED_EXTENSIONS:
        raise ValueError("GLB has unsupported extensions for safe binary rewrite")
    textures, images = doc.get("textures", []), doc.get("images", [])
    views = doc.get("bufferViews", [])
    spans = [_view_span(view, binary) for view in views]
    names = [m.get("name") for m in doc.get("materials", [])]
    unknown = set(approved) - set(names)
    if unknown:
        raise ValueError("Approved glTF material names not found: " + ", ".join(sorted(unknown)))
    uses = defaultdict(list)
    for m in doc.get("materials", []):
        name = m.get("name", "")
        for tid, usage in _texture_uses(m):
            valid = (name in approved and names.count(name) == 1 and
                     not TEXTURE_SAFETY_NAMES.search(name.casefold()) and
                     usage == ("pbrMetallicRoughness", "baseColorTexture") and
                     m.get("alphaMode", "OPAQUE") == "OPAQUE")
            uses[tid].append((name, approved[name] if valid else None))

    by_image = defaultdict(list)
    for i, t in enumerate(textures):
        if type(t.get("source")) is int:
            by_image[t["source"]].append((i, False))
        for extension in t.get("extensions", {}).values():
            if isinstance(extension, dict) and type(extension.get("source")) is int:
                by_image[extension["source"]].append((i, True))

    replacements = {}
    committed = []
    with TemporaryDirectory(prefix="dwa-native-ktx-") as work:
        for index, slots in by_image.items():
            decisions = [(name, policy) for tid, _ in slots for name, policy in uses[tid]]
            if not any(policy is not None for _, policy in decisions):
                continue
            policy = next(policy for _, policy in decisions if policy is not None)
            im = images[index]
            selected = sorted({name for name, value in decisions if value is not None})
            label = str(im.get("name") or f"image-{index}")
            skip = lambda reason: report["skipped"].append(dict(image=label, materials=selected, reason=reason))
            if (any(alt or textures[tid].get("extensions") or not uses[tid] for tid, alt in slots) or
                    any(p != policy for _, p in decisions) or TEXTURE_SAFETY_NAMES.search(label.casefold())):
                skip("protected-or-shared-image")
                continue
            view_index = im.get("bufferView")
            suffix = IMAGE_SUFFIX.get(im.get("mimeType"))
            if not suffix or type(view_index) is not int or "uri" in im:
                skip("not-embedded-eight-bit-raster")
                continue
            start, end = spans[view_index]
            if (sum(other.get("bufferView") == view_index for other in images) != 1 or
                    any(i != view_index and max(begin, start) < min(stop, end)
                        for i, (begin, stop) in enumerate(spans)) or
                    any(view_index == val for val in _non_image_view_references(doc))):
                skip("buffer-view-shared")
                continue
            raster = binary[start:end]
            if suffix == ".png" and (len(raster) < 33 or not raster.startswith(b"\x89PNG\r\n\x1a\n") or raster[24] != 8):
                skip("not-eight-bit-png")
                continue
            def encode():
                return _encode(raster, suffix, policy, texture_profile, Path(work), ktx_cli)
            if encode_cache is None:
                encoded, reason = encode()
            else:
                key = (hashlib.sha256(raster).digest(), suffix, texture_profile,
                       policy["quality"], policy["max_size"], str(ktx_cli), ktx_cli_sha256, ktx_cli_library_sha256)
                encoded, reason = encode_cache.encode(key, encode)
            if encoded is None:
                skip(reason)
                continue
            data, meta = encoded
            replacements[view_index] = data
            committed.append((index, slots, dict(image=label, materials=selected, sourceBytes=end-start,
                                                 encodedBytes=len(data), **meta)))

    if not replacements:
        return report
    for index, slots, evidence in committed:
        images[index]["mimeType"] = "image/ktx2"
        for tid, _ in slots:
            tex = textures[tid]
            tex.pop("source")
            tex.setdefault("extensions", {})[BASIS] = {"source": index}
            if evidence["mipCount"] == 1:
                samplers = doc.setdefault("samplers", [])
                sampler = dict(samplers[tex["sampler"]]) if "sampler" in tex else {}
                sampler["minFilter"] = 9729
                try:
                    tex["sampler"] = samplers.index(sampler)
                except ValueError:
                    tex["sampler"] = len(samplers)
                    samplers.append(sampler)
        report["textures"].append(evidence)
    for field in ("extensionsUsed", "extensionsRequired"):
        if BASIS not in doc.setdefault(field, []):
            doc[field].append(BASIS)

    chunks, shifts, cursor = [], [], 0
    shift = 0
    for view_index, data in sorted(replacements.items(), key=lambda item: spans[item[0]][0]):
        start, end = spans[view_index]
        chunks.append(binary[cursor:start])
        padded = data + b"\0" * ((end - start - len(data)) % 4)
        chunks.append(padded)
        views[view_index].update(byteOffset=start + shift, byteLength=len(data))
        shift += len(padded) - (end - start)
        shifts.append((end, shift))
        cursor = end
    for i, (start, _) in enumerate(spans):
        if i not in replacements:
            prior = next((delta for end, delta in reversed(shifts) if end <= start), 0)
            views[i]["byteOffset"] = start + prior
    chunks.append(binary[cursor:])
    compact = b"".join(chunks)
    doc["buffers"][0]["byteLength"] = len(compact)
    final = _glb_bytes(doc, compact)
    temporary = path.with_suffix(path.suffix + ".ktx-staging")
    handle=temporary.open("xb")
    try:
        with handle:
            handle.write(final)
        temporary.replace(path)
    finally:
        temporary.unlink(missing_ok=True)
    report.update(afterBytes=len(final), usesKtx2=True)
    return report


def _non_image_view_references(node):
    if isinstance(node, list):
        for item in node:
            yield from _non_image_view_references(item)
    elif isinstance(node, dict):
        for key, value in node.items():
            if key == "bufferView" and type(value) is int:
                yield value
            elif key not in {"images", "extras"}:
                yield from _non_image_view_references(value)


def inspect_glb_compression(path):
    doc, _ = _glb(Path(path).read_bytes())
    extension_set = set(doc.get("extensionsUsed", []))
    draco = sum(DRACO in p.get("extensions", {})
                for mesh in doc.get("meshes", []) for p in mesh.get("primitives", []))
    return dict(texture=BASIS in extension_set, geometry=draco > 0, dracoPrimitives=draco)
