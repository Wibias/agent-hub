"""Compose named variants from trusted adjacent USD layers."""
import json
import re
import sys
from pathlib import Path
from pxr import Usd, UsdGeom, Gf


def build(plan, output):
    if output.exists() or output.suffix != ".usda":
        raise ValueError("Choose a fresh .usda beside the source layers")
    stage = Usd.Stage.CreateInMemory()
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(stage, 1)
    world = UsdGeom.Xform.Define(stage, "/World").GetPrim()
    stage.SetDefaultPrim(world)
    if not plan["slots"]:
        raise ValueError("No asset slots")
    for slot, config in plan["slots"].items():
        if not re.fullmatch("[A-Za-z_][A-Za-z0-9_]*", slot) or slot == "Scatter":
            raise ValueError(slot)
        prim = UsdGeom.Xform.Define(stage, "/World/"+slot).GetPrim()
        variants = prim.GetVariantSets().AddVariantSet("look")
        for label, file in config["choices"].items():
            if not re.fullmatch("[A-Za-z_][A-Za-z0-9_]*", label) or not re.fullmatch(r"[\w-]+\.usd[ac]?", file):
                raise ValueError("Invalid variant or layer")
            path = output.parent / file
            if not path.is_file() or path.resolve().parent != output.parent.resolve():
                raise ValueError(file)
            src = Usd.Stage.Open(str(path))
            if not src.GetDefaultPrim() or UsdGeom.GetStageUpAxis(src) != "Y" or UsdGeom.GetStageMetersPerUnit(src) != 1:
                raise ValueError("Need Y-up metre layers with default prim")
            variants.AddVariant(label)
            variants.SetVariantSelection(label)
            with variants.GetVariantEditContext():
                prim.GetReferences().AddReference(str(path))
        if config["select"] not in config["choices"]:
            raise ValueError("Unknown selection")
        variants.SetVariantSelection(config["select"])
    if "scatter" in plan:
        spec = plan["scatter"]
        if spec["prototype"] not in plan["slots"] or not spec["positions"]:
            raise ValueError("Missing prototype or positions")
        inst = UsdGeom.PointInstancer.Define(stage, "/World/Scatter")
        inst.CreatePrototypesRel().SetTargets(["/World/"+spec["prototype"]])
        inst.CreatePositionsAttr([Gf.Vec3f(*p) for p in spec["positions"]])
        inst.CreateProtoIndicesAttr([0]*len(spec["positions"]))
    layer = stage.GetRootLayer()
    for path in layer.GetExternalReferences():
        layer.UpdateExternalReference(path, "./"+Path(path).name)
    with output.open("x", encoding="utf-8") as stream:
        stream.write(layer.ExportToString())
    check = Usd.Stage.Open(str(output))
    for slot, config in plan["slots"].items():
        if check.GetPrimAtPath("/World/"+slot).GetVariantSet("look").GetVariantSelection() != config["select"]:
            raise ValueError("Selection lost")


if __name__ == "__main__":
    build(json.loads(Path(sys.argv[1]).read_text(encoding="utf-8-sig")), Path(sys.argv[2]).resolve())
