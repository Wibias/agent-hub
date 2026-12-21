# Explicit shot color conversion

Keep [cached Blender passes](composite-passes.md) scene-linear through the grade. The study PNGs already carry a clipped BT.709 preview transfer.

Record renderer, working primaries, transfer, exposure, alpha convention and any
display transform already applied. For suitable unpremultiplied RGB import
[shot-color.py](../scripts/shot-color.py) or use its CLI on floating H × W × 3
NumPy arrays. Keep alpha separate. Use a fresh output and trusted inputs.

~~~sh
python -m pip install opencolorio==2.6.0 numpy==2.5.5
python -IB scripts/shot-color.py linear.npy aces.npy --source linear709 --target acescg
python -IB tests/test_shot_color.py
~~~

Windows CPython 3.12 x64 used [OpenColorIO](https://github.com/AcademySoftwareFoundation/OpenColorIO)
(BSD-3-Clause), the built-in `cg-config-v2.2.0_aces-v1.3_ocio-v2.4` and
NumPy. No remote config, external LUT, models or service. Review third-party
looks and LUT licenses separately. Use `linear709` or `linear2020` for linear
RGB in those primaries, `acescg` for AP1 linear and `srgb` for the sRGB transfer.
This is a CPU color-space conversion, without a display look, clipping or
encoding. Converting display RGB back to linear cannot recover clipped lights.

Composite in a common linear space. Compare a gray ramp, skin and practical
lamps against the source in a managed viewer. Apply the intended view once.
Check video matrix, transfer, primaries and range on the decoded MP4. A
browser image after tone mapping cannot be treated as an original linear pass.
The Windows check included gray, superwhite and round trips on four decoded
sRGB study frames. It does not establish a visual match across renderers.
