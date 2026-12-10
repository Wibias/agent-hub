"""Deterministic, zone-local EXR sheet planning (usable outside Blender too)."""
from collections import defaultdict
import math


def tile_size(area, density, limit):
    if not math.isfinite(area) or area < 0 or not math.isfinite(density) or density <= 0:
        raise ValueError("Invalid area or lightmap density")
    side = math.sqrt(area) * density
    if side >= limit:
        return limit
    return min(limit, max(32, 2 ** math.ceil(math.log2(max(1, side)))))


def pack(rows, cap, pad):
    """Pack square source tiles, retaining an edge-extrusion rectangle around each."""
    if cap < 64 or pad < 2:
        raise ValueError("Atlas needs space and a filtering gutter")
    zones = defaultdict(list)
    for row in rows:
        zones[row["zone"]].append(row)
    result = []
    for zone, tiles in sorted(zones.items()):
        pages = []
        for tile in sorted(tiles, key=lambda row: (-row["size"], row["id"])):
            side = tile["size"] + 2 * pad
            if tile["size"] < 1 or side > cap:
                raise ValueError(f"{tile['id']}: lightmap too large for {cap}px page and gutters")
            pick = None
            for i, page in enumerate(pages):
                for j, (x, y, w, h) in enumerate(page["free"]):
                    if side <= min(w, h):
                        score = (w * h - side * side, i, j)
                        if pick is None or score < pick:
                            pick = score
            if pick is None:
                pages.append(dict(free=[(0, 0, cap, cap)], entries=[]))
                pick = (0, len(pages) - 1, 0)
            _, i, j = pick
            page = pages[i]
            x, y, w, h = page["free"].pop(j)
            if w > side:
                page["free"].append((x + side, y, w - side, side))
            if h > side:
                page["free"].append((x, y + side, w, h - side))
            page["entries"].append((tile, x + pad, y + pad))
        for page in pages:
            entries = page["entries"]
            width = max(x + row["size"] + pad for row, x, _ in entries)
            height = max(y + row["size"] + pad for row, _, y in entries)
            result.append(dict(zone=zone, width=width, height=height, entries=entries))
    return result
