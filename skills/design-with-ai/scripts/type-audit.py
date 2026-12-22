"""Audit one trusted local face, or generate the German regression controls."""
import argparse
import hashlib
import io
import json
from pathlib import Path

import uharfbuzz as hb
from fontTools import subset
from fontTools.ttLib import TTFont

SAMPLE = "AVATAR office – Grüße aus Köln"


def inspect(path, text, weight):
    data = path.read_bytes()
    face = TTFont(io.BytesIO(data), recalcTimestamp=False)
    cmap = face.getBestCmap() or {}
    axes = {a.axisTag: [a.minValue, a.defaultValue, a.maxValue]
            for a in face["fvar"].axes} if "fvar" in face else {}
    if weight is not None and ("wght" not in axes or
                               not axes["wght"][0] <= weight <= axes["wght"][2]):
        raise ValueError("requested weight outside available wght axis")
    raw = io.BytesIO()
    face.flavor = None
    face.save(raw)
    font = hb.Font(hb.Face(raw.getvalue()))
    if weight is not None:
        font.set_variations({"wght": weight})

    def shape(liga, kern):
        buf = hb.Buffer()
        buf.add_str(text)
        buf.guess_segment_properties()
        buf.language = "de"
        hb.shape(font, buf, {"liga": liga, "kern": kern})
        return [[g.codepoint, g.cluster, p.x_advance, p.x_offset, p.y_offset]
                for g, p in zip(buf.glyph_infos, buf.glyph_positions)]

    normal = shape(True, True)
    plain = shape(False, True)
    unkerned = shape(True, False)
    return dict(sha256=hashlib.sha256(data).hexdigest(), text=text, axes=axes,
                weight=weight, upem=font.face.upem,
                missing=sorted(set(text).difference(map(chr, cmap))),
                notdef=[g[1] for g in normal if not g[0]],
                ligaChangesGlyphs=[g[0] for g in normal] != [g[0] for g in plain],
                kernDelta=sum(g[2] for g in normal) - sum(g[2] for g in unkerned),
                normal=normal, noLiga=plain, noKern=unkerned)


def controls(source, out):
    out.mkdir(parents=True, exist_ok=True)
    reports = {}
    for case in ("good", "missing", "layout"):
        face = TTFont(source, recalcTimestamp=False)
        options = subset.Options()
        if case == "layout":
            options.drop_tables += ["GSUB", "GPOS", "kern"]
        cutter = subset.Subsetter(options)
        cutter.populate(text=SAMPLE if case != "missing" else SAMPLE.translate(
            str.maketrans("", "", "üßö")))
        cutter.subset(face)
        path = out / (case + ".woff2")
        face.flavor = "woff2"
        face.save(path)
        reports[case] = [inspect(path, SAMPLE, w) for w in (400, 750)]
    (out / "shapes.json").write_text(json.dumps(reports, indent=2), encoding="utf8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("font", type=Path)
    parser.add_argument("--controls", type=Path)
    parser.add_argument("--text", default=SAMPLE)
    parser.add_argument("--weight", type=float)
    parser.add_argument("--require-layout", action="store_true",
                        help="require both liga glyph changes and a kern advance delta")
    args = parser.parse_args()
    if args.controls:
        controls(args.font, args.controls)
    else:
        if not args.text.strip():
            parser.error("provide visible text")
        try:
            result = inspect(args.font, args.text, args.weight)
        except (ValueError, OSError) as exc:
            parser.error(str(exc))
        failed = bool(result["missing"] or result["notdef"])
        if args.require_layout:
            failed |= not result["ligaChangesGlyphs"] or result["kernDelta"] == 0
        print(json.dumps(result, indent=2))
        raise SystemExit(int(failed))
