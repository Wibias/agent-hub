# Windows camera and cut preview

Choose this optional route for a quick silent native MP4 when the C++ starter
suits the study. For existing Three.js worlds stay with [voxel shots](voxel-shots.md).
The [adapter](../scripts/cpp-motion-guide.py) compiles and executes local C++
and Python from the [reviewed archive](../UPSTREAM.md). Use a trusted MSVC x64
toolchain, Windows SDK, Python 3.9+, Direct3D 11 hardware, FFmpeg with libx264
and ffprobe on PATH. Use a fresh short local path under a trusted parent.
No video model, account or paid generation is required.

~~~powershell
python -IB "$video/scripts/cpp-motion-guide.py" study --wide 30 --track 30 --cut 40
if ($LASTEXITCODE) { throw 'Check doctor output, build, adapter and MP4 receipt' }
~~~

The helper checks archive bytes, runs doctor, creates a variant and changes
the two lens values and cut frame in its private film.cpp. It checks the
96-frame receipt against the MP4. Inspect the reported GPU and decode frames
39 and 40 for this example. Check the ball's screen position, cropping and
continuity. Change one parameter per study and compare the actual renders.
For an original sequence edit the isolated scene source printed by the helper,
review it as executable code and use the upstream guide.py from that directory
root. Recheck frame count, camera motion and cuts. Do not reuse the stock
scene as a finished original film. Add audio and verify the receiving edit
in the project's [chosen renderer](renderer-selection.md).
