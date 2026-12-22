"""Compare single-clip local motion magnitudes, not signed pose parity."""
import csv
import json
import math
import sys
from pathlib import Path


def load(path):
    rows = {}
    if path.suffix == ".json":
        entries = [(r["t"], k, n, v) for r in json.loads(path.read_text())
                   for k in ("angle", "travel") for n, v in r[k].items()]
    else:
        with path.open(encoding="utf-8-sig", newline="") as stream:
            entries = [(r["t"], r["kind"], r["name"], r["value"]) for r in csv.DictReader(stream)]
    for t, kind, name, value in entries:
        t, value = float(t), float(value)
        key = (kind, name.lower())
        sample = rows.setdefault(t, {})
        if not name or key in sample or not math.isfinite(t) or not math.isfinite(value):
            raise ValueError("Invalid or duplicate sample")
        sample[key] = value
    if len(rows) != 25 or min(rows) != 0 or not any(k == "angle" for k, _ in rows[0]):
        raise ValueError("Expected 25 samples from zero with bone angles")
    if any(row.keys() != rows[0].keys() for row in rows.values()):
        raise ValueError("Inconsistent track set")
    return rows


def compare(source, target, limits):
    keys = set(source[0])
    if set(limits) == {"angle", "travel"}:
        keys = {key for key in keys if key[0] != "morph"}
    if keys != set(target[0]):
        raise ValueError("Track mismatch: " + repr(keys ^ set(target[0])))
    for t, u in zip(sorted(source), sorted(target), strict=True):
        if abs(t-u) > 1e-5:
            raise ValueError("Time mismatch")
    return {f"{kind}:{name}": max(abs(source[t][kind, name]-target[u][kind, name])
                                 for t,u in zip(sorted(source), sorted(target)))
            for kind,name in sorted(keys)}


if __name__ == "__main__":
    if len(sys.argv) not in (5, 6):
        sys.exit("reference.csv engine.csv|unreal.json radians metres [morphTolerance]")
    limits = dict(zip(("angle","travel","morph"), map(float,sys.argv[3:])))
    if not all(math.isfinite(x) and x >= 0 for x in limits.values()):
        sys.exit("Invalid limits")
    if len(limits) == 2 and Path(sys.argv[2]).suffix != ".json":
        sys.exit("Unity requires morph tolerance")
    errors = compare(load(Path(sys.argv[1])), load(Path(sys.argv[2])), limits)
    print(json.dumps(errors, allow_nan=False))
    sys.exit(2 if any(v > limits[k.split(":")[0]] for k,v in errors.items()) else 0)
