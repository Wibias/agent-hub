# Experimental automatic rigging on native Windows

Use for a separately approved, unrigged single mesh. Prefer the existing
weighted skeleton or [MPFB](character-creation.md) for a parametric human.
The tested output is a simplified, skinned FBX. Do not promise texture
preservation, topology transfer, anatomical accuracy or a production rig.

Use a dedicated local checkout and an isolated Python environment. The
[UniRig code](https://github.com/VAST-AI-Research/UniRig/tree/6793c6640ff01c8fb389f3993434124bb43d2933)
and [weights](https://huggingface.co/VAST-AI/UniRig/tree/36842e2b5947e9e60f89275b83208c8e74071c63)
are marked MIT. Check input rights independently. Restrict upstream examples
to testing unless cleared. Review third-party terms before redistribution.
Python imports, native packages, model deserialization and Blender can execute
code. Use only a trusted environment, model files and self-contained GLBs.
Disable remote tracking, keep private geometry local and do not assume offline
environment flags enforce network isolation.

## Prepared environment

The Windows pilot required a modified checkout. Do not install the Linux
requirements into a daily environment. Use the reviewed environment or
reproduce and retest these adaptations on a copy:

- CPython 3.11 x64, torch 2.6.0+cu124, torchvision 0.21.0+cu124, matching
  PyG scatter and cluster, spconv-cu120 2.3.6, transformers 4.51.3,
  pytorch-lightning 2.5.1, bpy 4.2.0, pyrender 0.1.45 and pyglet 1.5.31.
  The working environment had PyOpenGL 3.1.9 despite pyrender's 3.1.0 pin
  and a bpy internal wheel tag warning. Keep it isolated. Leave
  PYOPENGL_PLATFORM unset for the Windows offscreen renderer.
- Use zero workers in configs/data/quick_inference.yaml and set
  enable_flash to false on the skin mesh encoder. Set the autoregressive
  model's attention implementation to sdpa and its config source to
  ./opt containing only the [architecture config](https://huggingface.co/facebook/opt-350m/blob/main/config.json).
  No OPT model weights. Require local checkpoints in run.py instead of
  downloading them. Store both pinned model.ckpt files under experiments
  at the relative paths in the two quick inference task configs.
- In src/model/unirig_skin.py replace the FlashAttention MHA import with
  `from .native_mha import MHA`. Place a copy of the skill's
  `scripts/native_mha.py` next to that module. This adapter implements only
  the inference cross-attention used here. Check for missing or unexpected
  keys. Numerical parity with FlashAttention is unverified.

## Run and inspect

In a disposable PowerShell process set $python to the prepared interpreter,
$root to the patched checkout and $skill to design-with-ai. Use a fresh
alphanumeric name. The wrapper writes take followed by the name inside
the checkout. Run one job at a time because upstream also writes shared logs.

```powershell
& $python -B "$skill/scripts/unirig-local.py" $root $inputGlb Study1
if ($LASTEXITCODE) { throw "Rigging failed" }
& $python -B "$skill/scripts/unirig-check.py" "$root/takeStudy1/skin.fbx"
if ($LASTEXITCODE) { throw "Skin check failed" }
```

The wrapper validates both SHA-256 pins, targets 12,000 faces, predicts
bones, re-extracts the skeleton FBX and predicts weights. Monitor total
dedicated memory during both stages. Do not run alongside another GPU job.
The checker imports one output into an empty bpy session, checks normalized
weights with at most four influences, then probes a local joint rotation.
Inspect the actual axes, joint locations and articulation in the intended
viewer. Validate bends, silhouettes, contacts and any material transfer
before animation. Keep the original mesh and rejected results separate.

The wrapper disables PyTorch CUDA memory caching for both stages. A repeat
on the small upstream bird reached 10,971 MiB in 534 total GPU samples on
the 16 GB test machine. This setting can slow prediction and invalidate
allocator peak counters. Sample the device itself, e.g. with nvidia-smi.
One earlier cached run reached 16,016 MiB. Neither sample is a hard bound.
