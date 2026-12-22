import json
import sys
from pathlib import Path

import rerun as rr

source, destination = map(Path, sys.argv[1:])
rows = json.loads(source.read_text(encoding="utf-8-sig"))
if not rows or destination.exists():
    raise ValueError("Need samples and a fresh output path")
rr.init("motion-review", spawn=False, strict=True)
rr.save(str(destination))
rr.log("world", rr.ViewCoordinates.RIGHT_HAND_Y_UP, static=True)
for row in rows:
    rr.set_time("clip", duration=row["t"])
    rr.log("world/root", rr.Points3D([row["root"]]))
    for key, value in row["metrics"].items():
        rr.log("metrics/"+key, rr.Scalars(value))
rr.disconnect()
