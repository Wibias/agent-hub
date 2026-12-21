"""Export reviewed Lived-in Houses source as a GLB and matching layout sidecar."""

import argparse
import json
from pathlib import Path
import sys


def export_house(source, output, family, seed, composition=None):
    source = source.resolve(strict=True)
    package = source / "generator_domov"
    if not (package / "__init__.py").is_file() or package.resolve() != package:
        raise ValueError("Expected a local generator_domov package under the reviewed source")
    sys.path.insert(0, str(source))
    try:
        from generator_domov import dom_dvor, traktir
        from generator_domov.eksport_glb import dom_v_glb
        from generator_domov.proverki import proverit
    finally:
        sys.path.pop(0)

    if family == "tavern":
        style = "mangala"
        passport, plan, details = traktir.sobrat(seed, composition)
    else:
        style = "kolybel"
        passport, plan, details = dom_dvor.sobrat(
            seed, chast="sad", prosvet=[], sad_k="jug", stil=style
        )
    checks = proverit(passport, plan, details)
    failed = [check["chto"] for check in checks if not check["ok"]]
    if failed:
        raise ValueError(f"{family}-{seed} failed layout checks: {failed}")

    output.mkdir(parents=True, exist_ok=True)
    name = f"{family}-{seed}"
    asset = output / f"{name}.glb"
    sidecar = output / f"{name}.layout.json"
    if any(path.exists() or path.is_symlink() for path in (asset, sidecar)):
        raise FileExistsError(f"Use a fresh destination for {name}")
    triangles = dom_v_glb(details, str(asset), style, True, zerno=seed, plan=plan)
    layout = {
        "family": family, "seed": seed, "passport": passport, "plan": plan,
        "details": details.spisok, "layoutChecks": checks, "sourceTriangles": triangles,
    }
    sidecar.write_text(
        json.dumps(layout, ensure_ascii=False, allow_nan=False), encoding="utf-8"
    )
    print(f"{asset.resolve()} ({asset.stat().st_size:,} bytes, {len(checks)} layout checks)")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, required=True, help="Reviewed upstream tree")
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("family", choices=["tavern", "garden"])
    parser.add_argument("seed", nargs="+", type=int)
    parser.add_argument("--composition", choices=["naves", "galereya", "ugol", "pristrojka"])
    args = parser.parse_args()
    if args.composition and args.family != "tavern":
        parser.error("--composition applies to taverns")
    for seed in args.seed:
        export_house(args.source, args.out, args.family, seed, args.composition)


if __name__ == "__main__":
    main()
