# German dialogue and facial animation

Use for a local, editable speech study. Start with a cleared PCM WAV, checked
transcript and timed words or phrases. Keep performances and private recordings
local. Obtain voice and rig rights for the intended use. The helper is an
approximation within supplied intervals. For a checked German line choose [forced alignment](forced-alignment.md).
For eye and brow performance add [face capture](face-capture.md) after lip sync.
For precise acting, align or edit
individual sounds against the recording. A loudness envelope alone cannot
identify a lip closure.

## Generate a track

Use the privately provisioned Windows tools under
`$HOME/AppData/Local/AgentHub/design-tools/world-3d`. See [upstream](../UPSTREAM.md)
for the isolated runtime. Set $video to the resolved video-production directory.
Use a fresh scratch directory with line.wav and cues.json. Input is a UTF-8 array
of ordered, non-overlapping German speech cues in seconds. End times must fit
the WAV. Mark pauses as gaps. Example:

~~~json
[{"start":0.0,"end":0.43,"text":"Moin"},{"start":0.55,"end":1.05,"text":"Philipp"}]
~~~

~~~powershell
$tools = "$HOME/AppData/Local/AgentHub/design-tools/world-3d"
$prior = $env:PYTHONPATH
try {
    $env:PYTHONPATH = "$tools/face"
    python -P -B "$video/scripts/facial-animation.py" "$tools/voice/eSpeak NG/espeak-ng.exe" line.wav cues.json take
    if ($LASTEXITCODE) { throw 'Inspect cues, language data and unsupported phones' }
} finally { $env:PYTHONPATH = $prior }
~~~

Review timing.json for final consonants, proper nouns, umlauts and approximations.
The eSpeak NG CLI receives text over stdin. The adapter approximates German
sounds with the OpenFaceFX inventory and weights vowel duration. It masks marked
pauses at 60 Hz. Keep track.json and the timing report. Inspect any unfamiliar
sound instead of silently turning it into silence.

## Apply to Blender

Use a fresh single-user mesh copy with a neutral closed-mouth Basis and
unanimated relative shape keys. Reject a missing mapping, existing drivers,
shared keys or non-neutral shapes. A GLB stub with named channels does not
rig a face. In an authorized Blender script resolve actual paths and use
a reviewed one-to-one mapping from mouth names to shape-key names:

~~~python
import runpy
apply_track = runpy.run_path(str(video / "scripts/face-to-blender.py"))["apply_track"]
fps = scene.render.fps / scene.render.fps_base
applied = apply_track(face, take / "track.json", fps, mapping, first=scene.frame_start)
~~~

The importer applies mouth curves only. Author blinks, gaze and brow or head
gestures separately with the rig's units and limits. Save a new scene and
inspect the evaluated face during PP (p/b/m), FF, vowels, pauses and the final
frame. Check for overdriven or inverted shapes. Review close-ups against
audio. Recheck hand contact separately in [character motion](blender-character-motion.md).
Keep the original WAV with the same timeline origin. Encode the verified frame
sequence with that audio locally. Check both streams, duration, visible sync,
end hold and full decode per [verification](verification.md).
