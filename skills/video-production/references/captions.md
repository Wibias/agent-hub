# Local German word captions on Windows x64

For multiple lines and face exclusions see [film continuity](film-continuity.md).

## Read back burned text from local MP4

Use [rendered-text-qc.py](../scripts/rendered-text-qc.py) for sampled single-line German
captions. Keep ordinary FFmpeg decode, audio, timing and full-cut review. In an isolated
Windows x64 Python 3.11 environment install
`pip install paddlepaddle==3.3.0 paddleocr==3.8.0`. Use the included OpenCV dependency.
Fetch only the official Apache-2.0 [detector](https://huggingface.co/PaddlePaddle/PP-OCRv6_small_det)
and [recognizer](https://huggingface.co/PaddlePaddle/PP-OCRv6_small_rec).
Pin revisions and verify inference.json, inference.yml and inference.pdiparams under
models/PP-OCRv6_small_det and models/PP-OCRv6_small_rec. Tested weights SHA256 respectively
5043d4ccc8d63402ccea8feefcee4db57077431a873e78d2191836a178a492da and
406e1e689c9a7fbb04178007a3fe10cf852afe7bf8bb3bc6dbb9d532b13bd907.
Use trusted models and native packages. CPU inference selects local folders. Block outbound
traffic for private footage, disabling a model source check alone cannot guarantee isolation.

Run `python scripts/rendered-text-qc.py final.mp4 plan.json models`. Use an array of
zero-based decoded frame indices chosen from actual timestamps at cue start, middle,
end, word transitions and cuts. All boxes use normalized full-frame left,top,right,bottom.

```json
[{"frame":6,"text":"Grüße aus Köln","band":[0,0.74,1,1],"active":0,"wordBoxes":[[0.32,0.8,0.433,0.9],[0.435,0.8,0.51,0.9],[0.512,0.8,0.6,0.9]]}]
```

Supply independent word boxes in reading order and zero-based active index for yellow cues.
Omit both for plain text. JSON reports OCR boxes in cropped pixels. Review flags (exit 2)
for text mismatch, confidence below .9, edge proximity, band luma percentile spread below
50 or unexpected yellow coverage (>2% per box). These are control heuristics. Busy or
yellow backgrounds can mislead them. Compare overlays and face bounds on the decoded
image and inspect speech, contrast and spelling manually even on exit 0. Errors block evidence.
On Windows 1080p and 2160p H.264 controls the correct cue passed and changed city, missing
umlaut, clipping, low contrast, wrong highlight and absent line each raised review flags.
Low contrast also produced an OCR mismatch in 4K.

Use this route for short spoken PCM WAV takes. It produces an editable recognition draft and a 720p25 H.264/AAC proof on a solid background. For a known transcript requiring acoustic boundaries, use [forced alignment](forced-alignment.md). Recognition timestamps are estimates. This route provides no phoneme, speaker, lip-sync or forced alignment evidence.

## Provision once

PowerShell from a fresh lab directory with $skill pointing to the folder containing scripts and references. Use Python 3.12 x64, uv, FFmpeg and ffprobe on PATH. The tested FFmpeg build included libass, libx264 and AAC. Check the actual build and fonts. Keep the environment, downloaded weights and generated media outside the shared skill.

~~~powershell
$env:UV_CACHE_DIR = "$pwd/tmp"
uv venv --python 3.12
uv pip install --only-binary :all: -r "$skill/references/captions-win64.lock"
uv pip check
$python = '.venv/Scripts/python.exe'
$run = "$skill/scripts/captions.py"
& $python "$skill/scripts/test_captions.py" -v
ffmpeg -hide_banner -filters | Select-String libass
$rev = '536b0662742c02347bc0e980a01041f333bce120'
New-Item -ItemType Directory model
foreach ($file in 'config.json','vocabulary.txt','tokenizer.json','model.bin') {
    curl.exe -fsSL --retry 2 "https://huggingface.co/Systran/faster-whisper-small/resolve/$rev/$file" -o model/$file
    if ($LASTEXITCODE) { throw "Download failed for $file" }
}
if ((Get-FileHash model/model.bin).Hash -ne '3E305921506D8872816023E4C273E75D2419FB89B24DA97B4FE7BCE14170D671') { throw 'Unexpected weights' }
~~~

The lock captures observed versions without wheel hashes. The weight hash identifies the tested download. Inference uses the local model directory and CPU int8. FFmpeg supplies mono float32 at 16 kHz directly because the installed PyAV 19.1.0 rejected faster-whisper 1.2.1's metadata_errors keyword on file input. For optional GPU inference add --device cuda to the --model command. On a 4070 Ti SUPER the CUDA probe detected a device but lacked cublas64_12.dll. Adding a trusted existing CUDA 12 library directory to this process's PATH enabled float16 inference with the installed cuDNN 9 runtime. Verify dependencies and driver compatibility first. The GPU and CPU drafts differed on the same take. Keep CPU as the default. Do not change global PATH or load libraries from an untrusted cache.

## Reproduce the synthetic take

Set $exe to the absolute path of an existing eSpeak NG executable with adjacent espeak-ng-data. Omitting the explicit data path crashed the portable build in this lab. Use PowerShell 7 and UTF-8.

~~~powershell
'Guten Morgen aus Berlin. Heute fahren wir mit dem Zug an die Küste. Am Bahnhof kaufen wir zwei Karten und eine Flasche Wasser. Der Zug fährt pünktlich ab. Durch das Fenster sehen wir grüne Wiesen und kleine Dörfer. Kurz vor Mittag erreichen wir das Meer. Wir laufen am Strand entlang und hören die Wellen. Am Abend fahren wir wieder nach Hause.' | Set-Content de.txt
$env:ESPEAK_DATA_PATH = Split-Path $exe
& $exe --path="$env:ESPEAK_DATA_PATH" -v de -s 122 -w "$pwd/speech.wav" -f "$pwd/de.txt"
if ($LASTEXITCODE) { throw 'Speech generation failed' }
& $python $run speech.wav baseline --model model
if ($LASTEXITCODE) { throw 'Caption generation failed' }
ffprobe -v error -show_entries stream=codec_name,duration,width,height,nb_frames baseline/proof.mp4
~~~

Compare baseline/words.json to the take. Save a reviewed copy as review.json. Keep duration_ms and source_sha256 unchanged. A reviewed track is valid only for the same WAV bytes. Render again with a fresh destination.

~~~powershell
& $python $run speech.wav final --words review.json
if ($LASTEXITCODE) { throw 'Reviewed export failed' }
ffmpeg -v error -xerror -i final/proof.mp4 -f null -
& $python "$skill/scripts/check-caption-proof.py" speech.wav final
if ($LASTEXITCODE) { throw 'Caption timing or soundtrack mismatch' }
ffmpeg -v error -i final/proof.mp4 -vf "select='eq(n,4)+eq(n,10)+eq(n,376)+eq(n,478)+eq(n,710)+eq(n,730)',crop=1280:180:0:540,scale=720:-1,tile=1x6" -frames:v 1 sheet.png
~~~

Observed on the 29.381 s fixture with Python 3.12.14 and FFmpeg N-129398-gbfce5ca571. The draft had 60 words. Correct sehren to sehen and replace vormittag at 18780–19660 ms with vor and Mittag split at 19040 ms. That internal split is a manual estimate. The reviewed 61 words matched the fixture script. Both runs produced 14 cues and 735 frames. Check the actual results before applying edits to another run.

The final export.json binds the WAV, MP4, timed JSON and all three subtitle files by SHA-256. Keep it with the export. Rerender after a correction. Never regenerate just the hashes. A missing receipt, a missing ASS or a stale MP4 fails verification. This local consistency record does not attest authorship. The checker regenerates the ASS events from the word list and compares them byte for byte with the same pinned library.

The proof checker targets only this 720p25 solid plate. It compares decoded mono audio (correlation at least 0.98, length difference up to one frame), sidecar text and intervals and the presence of yellow in the caption band at every frame. It cannot identify which word is yellow, judge readability or verify speech against spelling. Inspect the full edit separately.

## Optional CPU transcription without Python

For a separate SRT draft use a verified [whisper.cpp Windows x64 release](https://github.com/ggml-org/whisper.cpp/releases/tag/b5907) and the multilingual [base weights](https://huggingface.co/ggerganov/whisper.cpp). Both are MIT. Verify the archive and model against the publisher hashes. In a fresh workspace with a reviewed German 16 kHz mono PCM16 de.wav, the tested command was

~~~powershell
./cli/Release/whisper-cli.exe -m ggml-base.bin -l de -f de.wav -osrt -of german -ng -t 4
~~~

Check the exit status and read german.srt against the audio. The 9.335 s synthetic control produced four cues. These are cue times, not reviewed word timestamps. Do not pass an SRT as --words.

## Interchange and limits

- words.json contains integer duration_ms (decoded samples rounded down to milliseconds) and ordered words with text, start_ms inclusive and end_ms exclusive from WAV zero. For other renderers evaluate the current time against absolute intervals. Leave gaps unhighlighted. Preserve punctuation and UTF-8.
- captions.srt and captions.vtt contain plain single-line cues. captions.ass switches the active word to yellow using successive events. The MP4 burns those events into a test plate. Transfer sidecars to the actual edit only after checking offsets, cuts, text clearance, font substitution, reading speed and sound in that export.
- Reject missing or blank words, overlaps, reversed or zero intervals, out-of-range times, noninteger or off-grid times and tokens over 32 characters. Use 10 ms ticks for ASS. Each token must be printable without whitespace, braces, backslash, angle brackets or ampersand. Long phrases split recursively. Character counts cannot guarantee pixel fit. A word shorter than a frame can disappear.
- A missing recognition word list or inconsistent segment text fails. Speech omitted by ASR and words deleted from otherwise valid JSON require comparison with the source. There is no automatic transcript repair. Silence, noise, accents and overlapping speakers can cause misleading text. The synthetic fixture establishes no general accuracy score.
- The script holds decoded audio in memory. Use short takes. Existing destinations are refused. A render failure can leave partial files in a new directory. Stop on nonzero exit, retain diagnostics and rerun into a fresh path. Inspect the decoded proof and listen before editorial acceptance.

## License evidence

Installed faster-whisper, CTranslate2 and pysubs2 metadata reported MIT. The [Systran model card](https://huggingface.co/Systran/faster-whisper-small) declared MIT. The tested FFmpeg executable reported GPL v3 or later via ffmpeg -L. [libass](https://github.com/libass/libass/blob/master/COPYING) uses ISC. [eSpeak NG](https://github.com/espeak-ng/espeak-ng#license-information) declares GPL v3 or later. This recipe bundles no runtime, voice, font or weight files. Check each exact build, dependency, voice, font and source-media right before redistribution.
