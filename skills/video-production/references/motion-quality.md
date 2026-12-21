# Review 3D markers before fitting contacts

Use on one cleared, fixed-rate [stereo marker take](multiview-capture.md).
Confirm source units, axes, synchronization, identity and every cut first.
Keep the original, timing map and review JSON in private local storage.
No footage, models, remote processing or calibration required.

## Provision once on Windows x64

Use trusted CPython 3.12 x64 with pip (tested 3.12.14, pip 26.2.1).
From the skill folder, set `$base` to that python.exe and `$work` to an
empty private scratch directory. Only the download step needs public PyPI.
For an offline host bring the same approved wheels. Stop on hash mismatch,
missing binary, wrong version or failed/skipped trial tests.

~~~powershell
$lock = 'references/motion-quality-win64.lock'
& $base -IB -m pip --isolated --disable-pip-version-check --no-cache-dir download --index-url https://pypi.org/simple --dest "$work/wheels" --no-deps --only-binary=:all: --require-hashes -r $lock
if ($LASTEXITCODE) { throw 'Check wheels' }
& $base -IB -m venv --without-pip "$work/env"
if ($LASTEXITCODE) { throw 'Check interpreter' }
$py = "$work/env/Scripts/python.exe"
& $base -IB -m pip --isolated --disable-pip-version-check --no-cache-dir --python $py install --no-index --find-links "$work/wheels" --no-compile --no-deps --only-binary=:all: --require-hashes -r $lock
if ($LASTEXITCODE) { throw 'Check hashes and environment' }
& $py -IB -m unittest discover -s tests -p test_motion_quality.py -v
~~~

[NIU movement 0.18.0](https://pypi.org/project/movement/0.18.0/)
([upstream](https://github.com/neuroinformatics-unit/movement), BSD-3-Clause,
University College London). The lock pins the tested CPU subset for
[confidence filtering](https://movement.neuroinformatics.dev/latest/api/movement.filtering.filter_by_confidence.html)
and [linear interpolation](https://movement.neuroinformatics.dev/latest/api/movement.filtering.interpolate_over_time.html).
Full package dependency checks will report omitted loaders, video, Qt and
other dependencies. Keep this dedicated CLI environment isolated. Import
configures logging, so the helper uses a temporary home during import.
No GUI or sample download. Retain all license and bundled runtime notices
if redistributing wheels. No upstream code or capture data bundled here.

## Run locally

~~~powershell
& $py -IB scripts/motion-quality.py "$work/confirmed.json" "$work/review.json" --units mm --cuts none
~~~

- Input up to 8 MiB, `stereo-15-v1`, original 15 IDs in order, 3–1800 frames,
  integer 1–120 fps, nonnegative source start. Each point is XYZ or null.
  Choose `m` or `mm`. Supply `--cuts 12,40` for new segments beginning at those
  zero-based take offsets, including identity changes. Minimum three frames
  each. Use `none` only after confirming continuity. No automatic cut detection.
- Optional `confidence` has the same frame and marker order as `points`,
  one normalized score per point. Null scores and values below
  `--min-confidence 0.6` exclude the point. Omit the field for unscored
  observations. Choose thresholds from the tracker and intended movement.
- `--max-gap 1` proposes a straight line only for bounded gaps of at most
  one sample. Range 0–3, zero disables proposals. No extrapolation.
  Longer gaps remain empty. Use zero for contact-critical work.
- Each segment reports absolute source `start` and exclusive `stop`.
  All finding, exclusion and reconstruction frames are segment-local.
  Metrics include proposals. Peak acceleration (peak_m_s2) uses consecutive
  triples within a segment and can amplify noise. It is a diagnostic only.
  Check metrics against `reconstructed` and
  `excluded`. A speed flags the step ending at that frame above
  `--max-speed 5` m/s. A bone flags a change over `--bone-fraction 0.2`
  from that segment's observed median length across each of 14 links.
  Fewer than three measured lengths or a degenerate median gives
  `insufficient`. A possible swap means exchanging sides would more than
  halve their combined step. No automatic relabeling or outlier deletion.
- Exit 0 means no flags or exclusions. Exit 1 writes a review report.
  Stop and inspect both views at flagged frames and neighbors. Real crossings
  can trigger swaps, persistent mislabels can escape detection and low fps
  can hide peaks. Exit 2 indicates invalid input, environment or I/O error.
  Discard incomplete outputs and choose a fresh destination.

After review, take **only** `segments[i].observations` into a fresh shot
JSON. This has `units`, `fps` and `joints` in metres with nulls preserved.
Add reviewed `contacts`, `tolerance_m` and `max_edit_m` as in
[contact refinement](contact-refinement.md). For example use
`["left_shoulder","left_elbow","left_wrist"]`. Subtract segment start
from absolute window indices. Keep each window inside one segment.
Never promote proposed samples to measurements. Stop on unresolved
identity, timing, gaps or unreliable geometry before using a contact.

## Windows trial

[Jonathan Matthis, FreeMoCap Test Data v1](https://doi.org/10.6084/m9.figshare.24188454.v1),
[CC BY 4.0 per DataCite](https://api.datacite.org/dois/10.6084/m9.figshare.24188454.v1).
Archived stereo derivative, source frames 128–139, 6 fps, millimetres,
SHA-256 `d338973c6135673de8b2abf78e30dd5091569988771c9c501024e9f939fbc2ea`.
Windows 11 x64, defaults above. All 180 samples present, confidence absent.
Peak 1.689 m/s, six length flags, largest 33.06% on the right forearm.

On a copy set all scores to 1 except left wrist 0.1 at offset 3, swap
shoulders at 4, add 1500 mm to nose X at 7 and remove left ankle at 8–9.
Swap flags at 4–5, speed flags at 7–8 (peak 9.246 m/s), ankle gap preserved.
The proposed wrist missed the held-out position by 31.31 mm. A diagnostic
left-arm fit over [2,5) with original wrist targets counted two observations
and one gap. These checks establish marker behavior only. Review actual
performance, rig and rendered contact separately.
