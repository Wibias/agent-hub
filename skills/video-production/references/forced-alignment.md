# German speech aligned to audio

Use [forced-alignment.py](../scripts/forced-alignment.py) on a cleared, isolated
mono PCM16 line (0.1–30 seconds, at least 16 kHz) and a checked UTF-8 German
transcript. Spell out numbers. Remove punctuation and markup. Confirm what
was actually said. Forced alignment can fit the wrong text to a recording.

Use the private Windows tools in [upstream](../UPSTREAM.md). The CPU environment
is independent of the existing OpenFaceFX interpreter. The adapter verifies the
acoustic model and dictionary, builds a line-specific lexicon and invokes
MFA align_one with local files. It rejects missing words, gaps, unknown sounds,
unexpected pronunciations and changed model bytes. Keep license attribution
with the project. Python socket guards cannot isolate native code.

~~~powershell
$root = "$HOME/AppData/Local/AgentHub/design-tools"
$prior = $env:PYTHONPATH
try {
    $env:PYTHONPATH = "$root/world-3d/face"
    python -BP "$video/scripts/forced-alignment.py" "$root/director/align" line.wav line.txt take
    if ($LASTEXITCODE) { throw 'Check the transcript, vocabulary and model versions' }
} finally { $env:PYTHONPATH = $prior }
~~~

Inspect take/alignment.json word and phone boundaries with the waveform.
The adapter maps German IPA to approximate visible ARPAbet poses, splits
affricates and mutes shapes in silence. Using raw IPA as English ARPAbet
would lose distinctions. Use take/track.json with the existing
[Blender mouth workflow](facial-animation.md) on a neutral face. Inspect
lip closures, F/V contact, rounded vowels and the return to rest in the
actual edit with audio. Combine [eye capture](face-capture.md) only after
the mouth pass. No phonetic timing guarantee for singing or overlapping
voices. For intentionally approximate cues select the phrase workflow
explicitly. Do not silently substitute it on failure.
