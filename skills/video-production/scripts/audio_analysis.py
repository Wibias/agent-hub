"""Analyze local audio for editing and motion, not for musical ground truth."""
import argparse
import json
from pathlib import Path
import sys

ANALYSIS_RATE = 22050
HOP = 512
FFT = 2048
MAX_DURATION = 300


def analyze(path: Path, window_seconds: int) -> dict:
    import librosa
    import numpy as np
    import soundfile as sf

    # Decode explicitly with SoundFile: no URLs, example downloads or codec fallback.
    with sf.SoundFile(path) as source:
        rate, frames, channels = source.samplerate, source.frames, source.channels
        if not (8000 <= rate <= 192000 and 1 <= channels <= 8):
            raise ValueError("supported input: 8–192 kHz and 1–8 channels")
        duration = frames / rate
        if not (0 < duration <= MAX_DURATION):
            raise ValueError(f"input must be non-empty and at most {MAX_DURATION} seconds")
        samples = np.empty(frames, dtype=np.float32)
        offset = 0
        for block in source.blocks(blocksize=65536, dtype="float32", always_2d=True):
            samples[offset:offset + len(block)] = np.mean(block, axis=1)
            offset += len(block)
        if offset != frames or not np.isfinite(samples).all():
            raise ValueError("audio is truncated or contains non-finite samples")

    if rate != ANALYSIS_RATE:
        samples = librosa.resample(samples, orig_sr=rate, target_sr=ANALYSIS_RATE)

    def seconds(frames):
        return librosa.frames_to_time(frames, sr=ANALYSIS_RATE, hop_length=HOP)

    def timestamps(frames):
        return [round(float(t), 6) for t in seconds(frames) if 0 <= t < duration]

    magnitude = np.abs(librosa.stft(samples, n_fft=FFT, hop_length=HOP))
    mel = librosa.feature.melspectrogram(
        S=magnitude ** 2, sr=ANALYSIS_RATE, n_fft=FFT, hop_length=HOP
    )
    onset = librosa.onset.onset_strength(
        S=librosa.power_to_db(mel), sr=ANALYSIS_RATE, n_fft=FFT, hop_length=HOP
    )
    tempo, beats = librosa.beat.beat_track(
        onset_envelope=onset, sr=ANALYSIS_RATE, hop_length=HOP
    )
    onsets = librosa.onset.onset_detect(
        onset_envelope=onset, sr=ANALYSIS_RATE, hop_length=HOP
    )
    rms = librosa.feature.rms(S=magnitude, frame_length=FFT)[0]
    centroid = librosa.feature.spectral_centroid(S=magnitude, sr=ANALYSIS_RATE)[0]
    rolloff = librosa.feature.spectral_rolloff(S=magnitude, sr=ANALYSIS_RATE)[0]
    frame_times = seconds(np.arange(len(rms)))
    windows = []
    for start in range(0, int(np.ceil(duration)), window_seconds):
        end = min(start + window_seconds, duration)
        window = (start <= frame_times) & (frame_times < end)
        active = window & (rms > 0)

        def average(values, selection):
            return round(float(np.mean(values[selection], dtype=np.float64)), 6) if selection.any() else 0

        windows.append({
            "start_seconds": start,
            "end_seconds": round(end, 6),
            "rms": average(rms, window),
            "centroid_hz": average(centroid, active),
            "rolloff_85_hz": average(rolloff, active),
        })
    times = timestamps(beats)
    return {
        "schema": "agenthub.audio-analysis.v1",
        "librosa_version": librosa.__version__,
        "input_channels": channels,
        "input_sample_rate_hz": rate,
        "analysis_sample_rate_hz": ANALYSIS_RATE,
        "hop_samples": HOP,
        "duration_seconds": round(duration, 6),
        "tempo_bpm": round(float(np.asarray(tempo).item()), 3) if len(times) >= 2 else None,
        "beats_seconds": times,
        "onsets_seconds": timestamps(onsets),
        "windows": windows,
    }


def main():
    parser = argparse.ArgumentParser(description="Analyze a local audio file; JSON to stdout.")
    parser.add_argument("audio", type=Path, help="Local WAV, FLAC or other SoundFile-readable clip.")
    parser.add_argument(
        "--window-seconds", type=int, default=5, metavar="1..30",
        help="Width in seconds of each fixed feature window (default: 5).",
    )
    args = parser.parse_args()
    if not 1 <= args.window_seconds <= 30:
        parser.error("--window-seconds must be between 1 and 30")
    if not args.audio.is_file():
        parser.error("select an existing local audio file")
    try:
        output = json.dumps(analyze(args.audio, args.window_seconds), allow_nan=False)
    except ImportError as error:
        print(
            f"audio analysis: {error}; see references/audio-analysis.md for optional setup",
            file=sys.stderr,
        )
        return 1
    except (OSError, RuntimeError, ValueError) as error:
        print(f"audio analysis: {error}", file=sys.stderr)
        return 1
    print(output)
    return 0


if __name__ == "__main__":
    sys.exit(main())
