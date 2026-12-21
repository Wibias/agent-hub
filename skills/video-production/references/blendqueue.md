# Interrupt a local Blender preview

Use [BlendQueue](https://github.com/alexnovoab90/BlenderQueue/tree/469ae7094d00aae41164c938fc96432816e22977)
only for an optional Windows CPU sequence or a pause/resume rehearsal. Keep the
film renderer and edit. The [adapter](../scripts/blendqueue.py) starts one
private queue per invocation, inspects one scene and writes 160×90 RGB PNGs
at 96 Cycles samples. It preserves the scene clock. No movie, audio, GPU,
EXR, service installation or recovery of an old queue.

## Prepare privately

Use a short, private, unsynced local folder, a trusted Blender executable and
an isolated CPython x64 environment. Windows trial used Python 3.14.5 and
Blender 5.3.1. From that folder in PowerShell, set `$skill` to the absolute
video-production directory and `$blender` to the absolute blender.exe path.
Use an approved wheel source. Provision before going offline.

~~~powershell
$pin = '469ae7094d00aae41164c938fc96432816e22977'
Invoke-WebRequest "https://codeload.github.com/alexnovoab90/BlenderQueue/zip/$pin" -OutFile source.zip
python -m venv .venv
$p = '.\.venv\Scripts\python.exe'
& $p -I -m pip install --only-binary=:all: fastapi==0.168.4 uvicorn==0.58.0 python-multipart==0.0.37 pillow==13.0.0
~~~

Stop on command failure. Verify the archive SHA-256 against
`e854d662078477a4379ea3b420c7e3fb72f68390fccaf85f599bbbf37fccffc0`.
Review server.py, core/ and blender_side/ before execution. Stop on any
drift, including repackaging. Retain the [MIT notice](https://github.com/alexnovoab90/BlenderQueue/blob/469ae7094d00aae41164c938fc96432816e22977/LICENSE)
(© 2026 Alex Novoa) with copies. Check Blender, wheel and asset rights
separately. Use original or cleared inputs.

## Run and verify

Use only a trusted disposable copy reviewed **before inspection**. Blender
opens the file during inspection. The inspector and renderer are unsandboxed.
Exclude scripts, drivers, plug-ins, network paths, external dependencies,
file-output nodes and other side effects. One CPU Cycles scene with a camera,
denoising and placeholders off, frames 1 through N at step 1 (N ≤ 240).
Use simple letters, digits, hyphens or underscores for the scene and file
stem. Avoid junctions, apostrophes and # in paths. Keep one writer.

~~~powershell
& $p -I -B "$skill\tests\test_blendqueue.py"
& $p -I -B "$skill\tests\test_blendqueue.py" --live source.zip $blender proof
& $p -I -B "$skill\scripts\blendqueue.py" source.zip $blender proof\Ball.blend take --pause-after 2
~~~

The live test builds its own moving sphere, compares all 12 decoded frames
against an uninterrupted control and checks positions and stale-take refusal.
For a different shot replace `proof\Ball.blend` with your reviewed copy.
Omit the pause option for continuous rendering. The pause threshold is a
minimum. Blender can save more frames before the process stops. Require a
real restart at the next index, unchanged hashes and timestamps for the
confirmed prefix, matching save log and job outputs, and every PNG decoded.
Inspect the action across the seam and the [receiving edit](verification.md).

Use a new directory each time. The upstream worker may remove an unconfirmed
file on resume or report success after skipping existing frames. Its API can
launch scripts and access files. Never expose it or attach to a shared queue.
The adapter uses token-gated ephemeral IPv4 loopback, disables notifications
and previews, and exits after the run. Keep logs private. On an error, timeout,
missed interruption or evidence mismatch, stop, record the exit code and
check `state/logs` under the take. Confirm the owned processes ended before
retrying fresh. The JSON receipt covers mechanical checks only.
