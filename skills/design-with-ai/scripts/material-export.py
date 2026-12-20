"""Prepare and run a private Windows Material Maker 1.8 GLTF/Plane exporter."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import runpy
import shutil
import subprocess
import sys
import tempfile

EXE_HASH = "db80a31620e44c25c1c590c58766ed12bc3efe9ee47bbc6029bc11b6e7789871"
DEFAULT = Path(os.environ.get("AGENTHUB_DESIGN_TOOLS") or
               Path.home() / "AppData/Local/AgentHub/design-tools") / "material-maker-1.8"
GATE = """extends "res://parse_args.gd"

func _ready():
    if "--export-material" not in OS.get_cmdline_args():
        get_tree().quit(18)
        return
    var started := Time.get_ticks_msec()
    while mm_renderer.rendering_device == null:
        if Time.get_ticks_msec() - started >= 8000:
            printerr("MM_DEVICE_TIMEOUT")
            get_tree().quit(17)
            return
        await get_tree().process_frame
    print("MM_DEVICE_READY ", Time.get_ticks_msec() - started)
    await super._ready()
"""


def startup(home):
    path = home.as_posix()
    return {
        "gate.gd": GATE,
        "gate.tscn": f'[gd_scene load_steps=2 format=3]\n'
                     f'[ext_resource path="{path}/gate.gd" type="Script" id="1"]\n'
                     '[node name="ParseArgs" type="Node"]\nscript = ExtResource("1")\n',
        "override.cfg": f'[application]\nrun/main_scene="{path}/gate.tscn"\n',
    }


def check_binary(folder):
    exe = folder / "material_maker.exe"
    with exe.open("rb") as file:
        if hashlib.file_digest(file, "sha256").hexdigest() != EXE_HASH:
            raise ValueError("Unreviewed binary. Retest the startup workaround before upgrading.")
    return exe


def prepare(home, source, codex):
    exe = check_binary(source)
    if source.resolve() in home.parents or codex.resolve() in home.parents:
        raise ValueError("Use a separate installation folder")
    home.mkdir(parents=True, exist_ok=False)
    shutil.copy2(exe, home)
    for name in ("doc", "environments", "examples", "export", "library", "meshes", "nodes"):
        shutil.copytree(source / name, home / name)
    shutil.copytree(codex / "src/mmcodex", home / "mmcodex",
                    ignore=shutil.ignore_patterns("__pycache__", "*.pyc"))
    shutil.copy2(codex / "LICENSE", home / "mmcodex/LICENSE")
    for name, text in startup(home).items():
        (home / name).write_text(text, encoding="utf-8", newline="\n")
    print(home)


def export(home, source, out, size, timeout, vary):
    exe = check_binary(home)
    for name, text in startup(home).items():
        if (home / name).read_text("utf-8") != text:
            raise ValueError(f"Unexpected {name}. Prepare a fresh copy at the final path.")
    if source.suffix.lower() != ".ptex" or not source.is_file() or "*" in str(source):
        raise ValueError("Expected one reviewed local .ptex file")
    sys.path.insert(0, str(home))
    import mmcodex
    from mmcodex.catalog import load_catalog
    from mmcodex.graph import read_graph, validate_graph
    if mmcodex.__version__ != "0.4.0" or Path(mmcodex.__file__).parent != home / "mmcodex":
        raise ValueError("Expected the private mmcodex 0.4.0 package")
    graph = read_graph(source)
    result = validate_graph(graph, load_catalog(home / "nodes"))
    if not result.valid:
        raise ValueError("mmcodex rejected graph: " + "; ".join(result.errors))
    if sum(node.get("type") == "material" for node in graph["nodes"]) != 1:
        raise ValueError("GLTF/Plane requires one PBR material output. Check for unlit graphs.")
    out.mkdir(parents=True, exist_ok=False)
    cmd = [str(exe), "--export-material", "--target", "GLTF/Plane", "--size", str(size),
           "--output-dir", out.as_posix(), "--output-file", "material", source.as_posix()]
    log = out / "export.log"
    with tempfile.TemporaryDirectory() as profile, log.open("xb") as stream:
        env = dict(os.environ, APPDATA=profile, LOCALAPPDATA=profile, TEMP=profile, TMP=profile)
        proc = subprocess.run(cmd, cwd=home, stdout=stream, stderr=subprocess.STDOUT,
                              env=env, timeout=timeout)
    wait = check_log(proc.returncode, log.read_text("utf8", errors="replace"))
    validate = runpy.run_path(str(Path(__file__).with_name("material-validation.py")))["validate"]
    report = validate(out, size, vary)
    report.update(device_wait_ms=wait, nodes=len(graph["nodes"]), connections=len(graph["connections"]),
                  graph_sha256=hashlib.sha256(source.read_bytes()).hexdigest())
    data = json.dumps(report, indent=2)
    with (out / "validated.json").open("x", encoding="utf8") as receipt:
        receipt.write(data)
    print(data)


def check_log(code, output):
    if code:
        raise RuntimeError(f"Material Maker exit {code:#x}. Inspect export.log")
    for line in output.splitlines():
        if line.startswith("Using target ") and "(and not GLTF/Plane)" in line:
            raise RuntimeError(line)
        if "ERROR:" in line and not line.startswith("ERROR: 1 resources still in use at exit ("):
            raise RuntimeError(line)
    waits = [int(s.split()[-1]) for s in output.splitlines() if s.startswith("MM_DEVICE_READY ")]
    if len(waits) != 1 or "Done" not in output.splitlines():
        raise ValueError("Missing device readiness or incomplete export")
    return waits[0]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--home", type=Path, default=DEFAULT)
    modes = parser.add_subparsers(dest="action", required=True)
    setup = modes.add_parser("prepare")
    setup.add_argument("standalone", type=Path)
    setup.add_argument("codex", type=Path)
    job = modes.add_parser("export")
    job.add_argument("graph", type=Path)
    job.add_argument("out", type=Path)
    job.add_argument("--size", type=int, choices=[512, 1024, 2048, 4096], default=2048)
    job.add_argument("--timeout", type=int, default=180)
    job.add_argument("--vary", nargs="+", default=[])
    args = parser.parse_args()
    if args.action == "prepare":
        prepare(args.home.resolve(), args.standalone, args.codex)
    else:
        if args.timeout <= 0:
            parser.error("Use a positive timeout in seconds")
        export(args.home.resolve(), args.graph.resolve(), args.out.resolve(), args.size, args.timeout, args.vary)
