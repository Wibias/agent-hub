# Refine a known foot or hand contact

For a stereo take [review markers](motion-quality.md) first. Use only accepted observations from one uninterrupted segment. Leave proposed gap fills out of the fit.

Use this offline CPU pass on two-link world-space markers before rigging.
First map tracks to the [shared shot clock](performance-capture.md). Keep
source IDs, offsets, expression, finger curves and audio with the edit.
Supply reviewed contact intervals and independent target points on that
same grid. For a sole or palm offset, convert the surface goal to the
corresponding ankle or wrist goal first.

## Run

Use an isolated Python environment with NumPy and SciPy. From the skill
folder, save this example as `take.json` in private scratch.

```json
{
  "units": "m", "fps": 24, "tolerance_m": 0.002, "max_edit_m": 0.08,
  "joints": {
    "hip": [[0,0,0.8],[0,0,0.8],[0,0,0.8]],
    "knee": [[0,0.2,0.4],[0,0.2,0.4],[0,0.2,0.4]],
    "ankle": [[0.02,0,0],[-0.02,0,0],[0,0.04,0.01]]
  },
  "contacts": [
    {"chain":["hip","knee","ankle"],"start":0,"stop":2,"target":[0,0,0]}
  ]
}
```

```text
python -IB scripts/contact-refinement.py take.json fit.json
python -IB -m unittest discover -s tests -p test_contact_refinement.py
```

- Use 2–36,000 frames per joint at integer 1–120 fps. Supply XYZ in metres
  or `null` for missing observations. Split at cuts and identity changes.
- Each window includes `start` and excludes `stop`, counting from zero.
  For a moving grip use e.g. `"chain":["shoulder","elbow","wrist"]` and
  replace `target` with `targets`, one XYZ or null per window frame.
  A missing goal or chain point leaves that frame untouched.
- The root stays fixed. Optional `"followers":["index","thumb"]` translates
  observed attached markers by the endpoint displacement, preserving
  world offsets. Missing followers stay missing. Declare all attachments
  to move. Overlapping edits to the same joint are rejected.
- Exit 0 means every requested chain sample met tolerance. Exit 1 writes
  a candidate for review. Inspect `audit` for gaps, unreachable goals,
  edit limits, solver failures, RMS, p95, maximum error, bone drift and
  the largest adjacent change in endpoint error. Residuals include rejected
  observations and exclude gaps. Exit 2 indicates input or file error.
  Choose a fresh output. Preserve the original and check release neighbors.

The bounded soft-L1 fit preserves each frame's two observed lengths, including
source noise. It solves frames independently. Check abrupt transitions, limb
flips, rig limits and actual skin contact separately. Marker accuracy cannot
establish clearance, synchronization or plausible motion between frames.

## Windows trial and dependencies

Windows 11 x64, CPython 3.14.5, 2 mm tolerance and 80 mm edit limit.
[Jonathan Matthis, FreeMoCap Test Data v1](https://doi.org/10.6084/m9.figshare.24188454.v1)
([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), local stereo
observations converted to metres. First 180 frames at 6 fps. Synthetic face,
finger and 48 kHz sample timing shared the clock. The source videos were silent.

| Authored goal | Observed / requested | RMS before → after | Within 2 mm |
|---|---:|---:|---:|
| Right ankle at four-frame median | 4 / 8 | 24.56 → 8.35 mm | 3 |
| Left wrist shifted 12 mm along X | 52 / 52 | 12.00 → 0.12 mm | 52 |

The ankle window required review with four gaps and one unreachable goal.
These edits measure fit to constructed targets. Physical contacts are unknown.
A separate synthetic 30 s take at 24 fps passed all 672 ankle and 648 wrist
samples with peak residual below 0.04 mm. Neither trial evaluated a render.

Tested PyPI CPython 3.14 win_amd64 wheels, SHA-256 from the install report.

- [SciPy 1.18.1](https://pypi.org/project/scipy/1.18.1/) (BSD-3-Clause),
  `78a0d7c918e74a232394117160e7e3db503377572a45bcef8826e4ab8a35feba`
- [NumPy 2.5.5](https://pypi.org/project/numpy/2.5.5/) (BSD-3-Clause,
  0BSD, MIT, Zlib, CC0-1.0),
  `20145b11776d2f7570cd61351b156a51d3a341822282095baa819d87272bc710`

Retain wheel notices for bundled components including OpenBLAS, LAPACK and
the GCC runtime (GPL-3.0-or-later with GCC-exception-3.1). No weights,
inference service or footage are needed for the helper or tests.

For simultaneous holds on a sampled rig, [fit the whole tree](full-body-contacts.md) after mapping the clip. Verify the receiving skin again.
