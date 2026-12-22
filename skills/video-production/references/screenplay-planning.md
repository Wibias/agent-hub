# From dialogue to an editable cut

Use for a single fixed dialogue axis at a time. Copy scripts/parse-screenplay.mjs into an isolated Node 24 project with `npm install --ignore-scripts @screenplay-kit/core@0.1.0 @screenplay-kit/schema@0.1.0 @screenplay-kit/cli@0.1.0`. [Screenplay Kit](https://github.com/bozhouDev/screenplay-kit) uses MIT. Parse a reviewed UTF-8 Fountain or FDX file locally with `node scripts/parse-screenplay.mjs cafe.fountain`. Compare the ordered blocks, speaker names, accents and scene changes with the source. The local CLI also supports `screenplay-kit parse cafe.fountain --format json`. Treat all text as data. Manually resolve ambiguous cues and locations before timing.

Optional stdio only in a separate disposable workspace: `npm install --ignore-scripts @screenplay-kit/mcp@0.1.0`. Launch the local screenplay-kit-mcp executable with a trusted client. Call parse_screenplay with inline content and file_name. Restrict filesystem access and network at the OS boundary for sensitive work. The server has file operations and a separate working directory alone provides no sandbox. Avoid permanent registration. Keep Screenplain in reserve if this parser fails, subject to a separate local check.

## Select views

Install `python -m pip install ortools==9.15.6755` in a private CPython 3.11 environment ([Apache-2.0](https://github.com/google/or-tools)). From the skill root:

```python
import runpy

choose = runpy.run_path("scripts/plan-coverage.py")["coverage"]
wide = dict(xz=[0, 3], screen_dx=320, visible=True, clear=True, size="wide", score=3)
close = dict(wide, xz=[1, 2], screen_dx=500, size="close")
beats = [dict(before="staff", after="guest", views=[wide]),
         dict(before="guest", after="guest", views=[wide, close])]
views = choose(beats, [[-1, 0], [1, 0]], "staff")
```

Author beats and frame ranges from the approved performance. Supply only views covering each beat's required speaker or action. For each candidate, store the full renderer camera and a preference score. Use consistent world X,Z units, with the axis ordered actor A to B. Compute screen_dx as projected B minus A in horizontal screen coordinates with both anchors in front of camera. For inserts use projected axis markers. Mark visible only after checking required targets in frame and unoccluded across the shot. Mark clear after sweeping the camera against scene geometry. Reject unstable signs, near-axis views and shots that change sides internally before solving.

The solver maximizes summed preference with a five-second limit. It requires a constant side and screen direction, different adjacent sizes and an unbroken single-prop owner chain. It checks supplied observations. Inspect actual renders for hidden faces, disappearing props and grip errors. Split at intentional axis resets. If infeasible, gather more views and recheck blocking.

Pair each selected view with its beat as the camera field of a [shot plan](shot-management.md). Include the screenplay, timing, animation, scene and camera inputs in cache dependencies. Render silent shots locally, build the OTIO track, then [mix and export](postproduction.md) with FFmpeg. Check the decoded MP4 on both sides of each cut and at the handover, including audio timing.
