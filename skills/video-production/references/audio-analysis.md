# Local audio analysis for edits and motion

Use this optional tool when an existing audio clip should drive edit points,
visual beats, or a coarse timing map. It measures audio; it does not generate
music, identify themes or musical sections, author cues, or control playback.
For authored cues, see [Sound effects](sound-effects.md).

Use a dedicated CPython 3.12 or 3.14 environment. Install only for an audio-analysis
task, with authorized package access. From the Agent Hub root on Windows:

```powershell
$audioEnv = Join-Path $env:TEMP "agenthub-audio-v1"
py -3.14 -m venv $audioEnv
$audioPython = Join-Path $audioEnv "Scripts/python.exe"
& $audioPython -m pip install --only-binary=:all: -r skills/video-production/scripts/audio-analysis-requirements.txt
& $audioPython skills/video-production/scripts/audio_analysis.py ./approved-clip.wav --window-seconds 2
& $audioPython -B skills/video-production/tests/test_audio_analysis.py
```

With the selected environment's Python, use the same script and requirements
paths in other project shells. Setup is wheel-only; no upstream code or media is
vendored or fetched at runtime. The dependency set is independent of the Agent
Hub runtime, browser UI, and both video renderers.

The CLI accepts an approved local WAV/FLAC or another SoundFile-supported
format, up to 5 minutes (8–192 kHz, 1–8 channels). Decode or trim unsupported
material in the project's existing pipeline. The JSON on stdout uses schema
`agenthub.audio-analysis.v1`: timestamps are in seconds from clip start, tempo
is an estimate (or `null`), and the fixed windows summarize RMS, spectral
centroid and 85% roll-off. Windows are a coarse feature map, not detected
sections. Audio is mixed to mono and resampled; stereo phase cancellation and
half/double-tempo guesses are possible. Check important hits against the actual
audio and set deliberate holds where no beat helps. Map times to the renderer
timeline only after applying the clip's trim and offset. A nonzero exit means
no valid report; no partially written result should be consumed.

Provenance: [librosa 1.0.1 source and ISC license](https://github.com/librosa/librosa/tree/9caf46a4ecaeb8ea24bb541231065c9f761174ae);
[official analysis API](https://librosa.org/doc/1.0.1/). The wrapper is original
Agent Hub code; the lock pins the optional package and its transitive versions.

For contiguous views of one performance, [propose nearby cuts](postproduction.md) with the actual audio offset and review the result before rendering.
