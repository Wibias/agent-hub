"""Run a trusted Windows SDPA adaptation of UniRig in a dedicated local checkout."""
import argparse
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import sys


def run(root, source, name):
    if not name.isascii() or not name.isalnum() or len(name) > 24:
        raise ValueError("Choose a short alphanumeric run name")
    if not source.is_file() or source.suffix.lower() != ".glb":
        raise ValueError("Provide a reviewed, self-contained GLB")
    pins = {
        "skeleton/articulation-xl_quantization_256": "d8cf9b42d56e7bc316d293597ecf8c4c39a8631cdd44a261ecf388242fabd0f4",
        "skin/articulation-xl": "9d40cf42fb9d4c10d8b373d9f4f557c6fbbc5ebacae7ae6b3dce5a0d8a18bc33",
    }
    for folder, digest in pins.items():
        with (root / "experiments" / folder / "model.ckpt").open("rb") as f:
            if hashlib.file_digest(f, "sha256").hexdigest() != digest:
                raise ValueError(f"Unverified checkpoint: {folder}")
    for path in ("src/model/native_mha.py", "opt/config.json", "run.py"):
        if not (root / path).is_file():
            raise ValueError(f"Missing prepared runtime file: {path}")
    job = "take" + name
    out = root / job
    out.mkdir()
    shutil.copyfile(source, out / "input.glb")
    env = dict(os.environ, HF_HUB_OFFLINE="1", WANDB_MODE="disabled",
               PYTHONNOUSERSITE="1", PYTHONUTF8="1", PYTORCH_NO_CUDA_MEMORY_CACHING="1")
    env.pop("PYOPENGL_PLATFORM", None)
    for stage, src, task in [
        ("skeleton", "input.glb", "skeleton_articulationxl_ar_256"),
        ("skin", "skeleton.fbx", "unirig_skin"),
    ]:
        shared = [f"--input={job}/{src}"]
        cache = f"{job}/cache"
        extract = ["-m", "src.data.extract", "--config=configs/data/quick_inference.yaml",
                   "--require_suffix=" + src.split(".")[-1], "--force_override=true",
                   "--num_runs=1", "--id=0", "--time=" + stage, "--faces_target_count=12000",
                   "--output_dir=" + cache]
        predict = ["run.py", f"--task=configs/task/quick_inference_{task}.yaml",
                   "--seed=12345", "--npz_dir=" + cache, f"--output={job}/{stage}.fbx"]
        if stage == "skin":
            predict.append("--data_name=raw_data.npz")
        for cmd in (extract, predict):
            subprocess.run([sys.executable, *cmd, *shared], cwd=root, env=env, check=True)
        if not (out / (stage + ".fbx")).stat().st_size:
            raise RuntimeError(f"Empty {stage} export")
    print(out / "skin.fbx", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path)
    parser.add_argument("source", type=Path)
    parser.add_argument("name")
    args = parser.parse_args()
    run(args.root.resolve(), args.source.resolve(), args.name)
