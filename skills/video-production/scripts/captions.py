"""Local German PCM WAV -> timed words, sidecars and caption proof."""
import argparse
import hashlib
import json
import subprocess
from pathlib import Path

import numpy as np
import pysubs2 as subs


def validate(words, duration):
    if not isinstance(words, list) or not words:
        raise ValueError("missing words")
    last = 0
    for i, w in enumerate(words):
        t = w.get("text") if isinstance(w, dict) else None
        if not isinstance(t, str) or not t or t.split() != [t] or not t.isprintable():
            raise ValueError(f"missing or invalid word {i}")
        if len(t) > 32 or any(c in t for c in "{}\\<> &"):
            raise ValueError(f"long or unsafe word {i}")
        a, b = w.get("start_ms"), w.get("end_ms")
        if type(a) is not int or type(b) is not int or not 0 <= a < b <= duration:
            raise ValueError(f"invalid interval {i}")
        if a < last:
            raise ValueError(f"overlap {i}")
        if a % 10 or b % 10:
            raise ValueError(f"ASS requires 10 ms ticks at {i}")
        last = b


def recognize(audio, model, device):
    from faster_whisper import WhisperModel

    if not all((model / name).is_file() for name in
               ("model.bin", "config.json", "tokenizer.json", "vocabulary.txt")):
        raise ValueError("incomplete local model")
    engine = WhisperModel(str(model.resolve()), device=device,
                          compute_type="float16" if device == "cuda" else "int8",
                          local_files_only=True)
    words = []
    for segment in engine.transcribe(audio, language="de", word_timestamps=True)[0]:
        if not segment.words or "".join(w.word for w in segment.words).split() != segment.text.split():
            raise ValueError("missing word coverage in segment")
        for w in segment.words:
            words.append(dict(text=w.word.strip(), start_ms=round(w.start*1000),
                              end_ms=round(w.end*1000)))
    return words


def balanced(line):
    def width(part):
        return len(" ".join(w["text"] for w in part))

    if width(line) <= 32:
        yield line
        return
    split = min(range(1, len(line)), key=lambda i: abs(width(line[:i])-width(line[i:])))
    yield from balanced(line[:split])
    yield from balanced(line[split:])


def groups(words):
    line = []
    for w in words:
        if line and (w["start_ms"] - line[-1]["end_ms"] >= 500
                     or line[-1]["text"].endswith((".", "!", "?"))
                     or len(line) >= 16):
            yield from balanced(line)
            line = []
        line.append(w)
    yield from balanced(line)


def export(words, duration, out, source_hash=None):
    validate(words, duration)
    plain, animated = subs.SSAFile(), subs.SSAFile()
    animated.info.update(PlayResX="1280", PlayResY="720")
    animated.styles["Default"] = subs.SSAStyle(fontname="Arial", fontsize=48,
                                               bold=True, marginv=85, shadow=0)
    for line in groups(words):
        tokens = [w["text"] for w in line]
        plain.append(subs.SSAEvent(start=line[0]["start_ms"], end=line[-1]["end_ms"],
                                   text=" ".join(tokens)))
        last = line[0]["start_ms"]
        for i, w in enumerate(line):
            if last < w["start_ms"]:
                animated.append(subs.SSAEvent(start=last, end=w["start_ms"],
                                              text=" ".join(tokens)))
            marked = tokens.copy()
            marked[i] = r"{\1c&H45E7FF&}" + tokens[i] + r"{\r}"
            last = w["end_ms"]
            animated.append(subs.SSAEvent(start=w["start_ms"], end=last,
                                          text=" ".join(marked)))
    out.mkdir()
    for ext in ("srt", "vtt"):
        plain.save(str(out / ("captions." + ext)))
    animated.save(str(out / "captions.ass"))
    (out / "words.json").write_text(json.dumps(dict(duration_ms=duration, source_sha256=source_hash, words=words),
                                               ensure_ascii=False, indent=2), encoding="utf8")


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def fingerprints(source, folder):
    names = ("proof.mp4", "words.json", "captions.ass", "captions.srt", "captions.vtt")
    return {"source": digest(source), **{name: digest(folder / name) for name in names}}


def check_record(wav, folder):
    record = json.loads((folder / "export.json").read_text(encoding="utf8"))
    if fingerprints(wav, folder) != record:
        raise ValueError("caption export mismatch")
    return record


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("wav", type=Path)
    parser.add_argument("out", type=Path)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--model", type=Path)
    source.add_argument("--words", type=Path)
    parser.add_argument("--device", choices=("cpu", "cuda"))
    args = parser.parse_args()
    if args.device and not args.model:
        parser.error("--device requires --model")
    wav = str(args.wav.resolve(strict=True))
    source_hash = digest(args.wav)
    ff = ["ffmpeg", "-nostdin", "-v", "error", "-xerror", "-n"]
    data = subprocess.check_output(ff + ["-f", "wav", "-i", wav, "-ac", "1",
                                         "-ar", "16000", "-f", "f32le", "-"])
    audio = np.frombuffer(data, dtype="<f4")
    duration = len(audio) // 16
    if args.words:
        doc = json.loads(args.words.read_text(encoding="utf-8-sig"))
        if doc.get("source_sha256") != source_hash:
            raise ValueError("reviewed words refer to a different source")
        if doc.get("duration_ms") != duration:
            raise ValueError("audio duration mismatch")
        words = doc.get("words")
    else:
        words = recognize(audio, args.model, args.device or "cpu")
    export(words, duration, args.out, source_hash)
    ass_hash = digest(args.out / "captions.ass")
    subprocess.run(ff + ["-f", "lavfi", "-i", "color=0x101D30:s=1280x720:r=25",
                         "-f", "wav", "-i", wav, "-vf", "ass=captions.ass",
                         "-t", str(len(audio)/16000), "-c:v", "libx264",
                         "-pix_fmt", "yuv420p", "-c:a", "aac", "-ar", "48000",
                         "proof.mp4"], cwd=args.out, check=True)
    record = fingerprints(args.wav, args.out)
    if record["source"] != source_hash or record["captions.ass"] != ass_hash:
        raise ValueError("render input changed")
    (args.out / "export.json").write_text(json.dumps(record, indent=2), encoding="utf8")


if __name__ == "__main__":
    main()
