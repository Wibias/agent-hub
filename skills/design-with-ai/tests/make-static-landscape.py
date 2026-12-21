"""Write a small original Z-up landscape with a baked RGB texture."""

import argparse
import math
import struct
import zlib
from pathlib import Path


def terrain(x, y):
    ridge = 15 * math.exp(-((x - 26) ** 2 / 390 + (y + 8) ** 2 / 1900))
    west = 10 * math.exp(-((x + 29) ** 2 + (y - 19) ** 2) / 650)
    return ridge + west + 1.1 * math.sin(x / 6) * math.cos(y / 8)


def texture_color(x, y):
    stream = x + 7 * math.sin(y / 17)
    if abs(stream) < 2:
        color = (42, 102, 122)
    elif abs(stream) < 3.2:
        color = (164, 151, 112)
    elif terrain(x, y) > 10:
        color = (128, 132, 105)
    else:
        color = (102, 130, 75)
    light = 0.9 + 0.12 * math.sin(x * 0.8) * math.cos(y * 0.7)
    light += 0.06 * (terrain(x - 1, y) - terrain(x + 1, y))
    return bytes(max(0, min(255, round(channel * light))) for channel in color)


def png_chunk(kind, data):
    return (struct.pack(">I", len(data)) + kind + data
            + struct.pack(">I", zlib.crc32(kind + data)))


def write_fixture(output):
    output.mkdir()
    size = 256
    pixels = b"".join(
        b"\0" + b"".join(texture_color(100 * i / (size - 1) - 50,
                                       50 - 100 * j / (size - 1))
                         for i in range(size))
        for j in range(size)
    )
    header = struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)
    (output / "valley.png").write_bytes(
        b"\x89PNG\r\n\x1a\n" + png_chunk(b"IHDR", header)
        + png_chunk(b"IDAT", zlib.compress(pixels)) + png_chunk(b"IEND", b"")
    )
    (output / "valley.mtl").write_text(
        "newmtl Valley\nKd 1 1 1\nmap_Kd valley.png\n", encoding="ascii"
    )
    cells = 80
    stride = cells + 1
    with (output / "valley.obj").open("w", encoding="ascii") as obj:
        obj.write("mtllib valley.mtl\no Valley\n")
        for row in range(stride):
            for col in range(stride):
                u, v = col / cells, row / cells
                x, y = 100 * u - 50, 100 * v - 50
                nx = terrain(x - 0.1, y) - terrain(x + 0.1, y)
                ny = terrain(x, y - 0.1) - terrain(x, y + 0.1)
                length = math.hypot(nx, ny, 0.2)
                obj.write(f"v {x:.5f} {y:.5f} {terrain(x, y):.5f}\n")
                obj.write(f"vt {u:.6f} {v:.6f}\n")
                obj.write(f"vn {nx / length:.6f} {ny / length:.6f} {0.2 / length:.6f}\n")
        obj.write("usemtl Valley\ns 1\n")
        for row in range(cells):
            for col in range(cells):
                a = row * stride + col + 1
                for face in ((a, a + 1, a + stride),
                             (a + 1, a + stride + 1, a + stride)):
                    obj.write("f " + " ".join(f"{i}/{i}/{i}" for i in face) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="New fixture directory")
    write_fixture(parser.parse_args().output)
