# Resume a verified Cycles pass sequence

Use a private working directory, one writer and a reviewed, self-contained
Blender 5.3.1 file. Freeze the scene, scripts, Blender installation and driver
until completion. Apply the [cached pass prerequisites](composite-passes.md)
including the two contributing lights, visible subject, opaque background and
scene-linear Rec.709. Resolve external dependencies or render them separately.
Do not use linked libraries, external caches, simulation state carried across
frames, dynamic inputs or time-dependent scripts. Blender, its scripts and
native decoders execute local code. Factory startup, disabled auto-execution
and offline mode do not isolate untrusted files.

## Choose a device and budget

Use the composite CPython 3.13 environment, OpenEXR, OpenImageIO and NumPy
from [pass setup](composite-passes.md). Use a trusted FFmpeg with libx264,
ffprobe and NVIDIA driver tools on PATH. The automatic wrapper checks for
one NVIDIA board and probes [Cycles](https://docs.blender.org/manual/en/5.3/render/cycles/gpu_rendering.html).
It selects OptiX before CUDA when enumerated. Once rendering starts, a
failure stops the run. The reserve is a minimum free MiB check at launch.
Two-second samples cover the whole board and can miss brief peaks. Test the
heaviest frame first, then reduce texture, resolution or batch demands if
needed. Avoid concurrent GPU jobs. A different backend needs a new take.

Use a review copy of Street with the layer, object and light-group names
below, or substitute the actual ones. Supply absolute reviewed paths for
$python, $video, $blender. Choose an unused take directory. Preserve the
shot's aspect ratio and integer clock. Preview defaults to four fixed samples.
Production caps at 64 with adaptive threshold 0.02 and quality at 256 with
0.005. These are starting points. --samples sets a different cap.

~~~powershell
$shot = @('study.blend','take',1,240,'--size',3840,2160,'--profile','preview','--samples',3,'--layer','Street','--groups','Sun','Neon','--subject','Courier','--threads',14)
& $python -IB "$video/scripts/render-device.py" --reserve 2048 $blender @shot --limit 3
if ($LASTEXITCODE -ne 3) { throw 'Expected a bounded partial run' }
& $python -IB "$video/scripts/render-device.py" --reserve 2048 $blender @shot --resume
if ($LASTEXITCODE) { throw 'Review device and take logs' }
~~~

To select an explicit device use render-resume.py directly instead of the
wrapper. Append --resume only for the same cache and configuration.

~~~powershell
& $python -IB "$video/scripts/render-resume.py" $blender @shot --device OPTIX
if ($LASTEXITCODE) { throw 'Inspect render' }
~~~

CPU and CUDA are also valid. Omit --limit for the full range. Exit 3 with
PARTIAL means work remains. The worker renders contiguous missing ranges,
decodes the pass planes and checks dimensions, depth, alpha, contributions
and Cryptomatte coverage before recording SHA-256 per frame. Resume checks
these records and quarantines mismatches with a .bad suffix. It refuses
changed scene, binary, worker, auditor or settings. Use a fresh cache after
any change, including an interrupted edit. Only use caches you control.
Hashes identify accidental changes and cannot authenticate another writer.
Recheck with --resume after interruption, even if a preview exists.

## Compare one shot

Keep the multilayer EXRs for grading. Denoising the Combined pass alone
would change its relationship to the light groups. For one uncut shot,
make two silent, clipped BT.709 SDR previews from the same Combined planes.
The second applies [atadenoise](https://ffmpeg.org/ffmpeg-filters.html#atadenoise)
over nine frames. Never use across cuts. For a concurrent preview, --wait
sets the maximum seconds to wait per missing frame. Discard its result if
the producer fails. The paired output folder must be fresh. On failure
inspect the printed .preview- directory. Only a failure labelled
"Both movies passed" means both staged movies passed the technical checks.
Earlier failures can leave incomplete files. Never publish those files.

~~~powershell
& $python -IB "$video/scripts/take-preview.py" take preview --fps 24
if ($LASTEXITCODE) { throw 'Check frame cache and encoders' }
& $python -IB "$video/scripts/temporal-quality.py" preview/base.mp4 --compare preview/filtered.mp4
if ($LASTEXITCODE) { throw 'Inspect timing or flagged intervals' }
~~~

The comparison checks matching dimensions and timestamps, excludes cut
boundaries and reports absolute differences between successive luma planes.
Lower differences can also mean motion smear. Inspect fast edges, eyes,
reflections, hair, shadow noise and both ends of each saved encode. Keep
the original when detail suffers. Check the actual cuts and audio in the
[receiving film](verification.md).

Run tests/test_render_resume.py and tests/test_temporal_quality.py with
the same Python and -IB. The Windows check used an RTX 4070 Ti SUPER.
A short synthetic shot cannot establish a memory bound for another scene.
