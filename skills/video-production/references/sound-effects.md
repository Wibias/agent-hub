# Short sound effects

Keep sound optional. Choose the user-visible event that needs feedback and
compare with silence in the real UI or edit. Reuse an appropriate existing
asset before adding another tool or sound.

[Earshot](https://github.com/Leonxlnx/earshot) is an optional local authoring
tool for short effects, not a product runtime dependency. Use it when the
project needs a new, CPU-generated cue and the tool and its installation
are authorized. Do not install it for routine UI or video work. Verify the
official source, the exact version, and any source-asset rights before use or
redistribution. The unqualified `earshot` package name on PyPI is not this tool.

The [reviewed v1.0.0 source](https://github.com/Leonxlnx/earshot/tree/7a7f7c5c70d4a763a1eca4b3666af7c77e313f97)
was exercised with Python 3.11 in an isolated Windows virtual environment.
Using that environment's Python, the minimal render-only path is:

```sh
python -m pip install "earshot @ git+https://github.com/Leonxlnx/earshot.git@7a7f7c5c70d4a763a1eca4b3666af7c77e313f97"
python -m earshot make --sound stamp/press --seed 41 --mono --space -0.5 --lufs -16 -o stamp.wav
```

Set `EARSHOT_OFFLINE=1` for render-only execution once installed. No listening
models, MCP registration, plugin activation or cloud service is needed for
this path. Check which design actually rendered; a text prompt is not proof
that the sound matches its intended event. Keep only the selected exported
asset in the project's established format; retain source/version and the
render parameters where the project records asset provenance.

Use the project's audio or editing pipeline. A UI confirmation should
follow the accepted action, not merely a click or a stale response. Check
the actual cue in context, including repeat, mute, and first-use timing when
relevant. If decoding delays the first cue, prepare only the needed clip
ahead of time; preparation must not trigger playback. For video, audition
the cue against the surrounding mix and cut, not only in isolation. If it
does not improve the experience, leave it out.

For beat, onset, or spectral cues from an existing recording, use the optional
[local audio analysis](audio-analysis.md) workflow instead.
