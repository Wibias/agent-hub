"""Create approximate German viseme curves for reviewed, timed WAV cues."""
import argparse
import json
import math
import numpy as np
from pathlib import Path
import subprocess
import wave

from openfacefx.curves import Keyframe
from openfacefx.visemes import VISEMES
from openfacefx import generate_from_alignment, write_json
from openfacefx.alignment import PhonemeSegment
from openfacefx.phonemes import IPA_ALIASES, from_ipa

# German phones outside the English inventory share the nearest visible pose.
APPROX = {'a': 'AA', 'ɐ': 'AH', 'ə': 'AH', 'e': 'EY', 'o': 'OW', 'ø': 'OW',
          'œ': 'OW', 'ʏ': 'UH', 'y': 'UW', 'ɾ': 'R', 'ʁ': 'R', 'r': 'R',
          'ç': 'HH', 'x': 'HH', 'g': 'G', 'ɔø': 'OY', 'ɔʏ': 'OY',
          'aɪ': 'AY', 'ae': 'AY', 'ts': 'T S', 'pf': 'P F', 'ʔ': 'sil'}


def pronounce(exe, text):
    job = subprocess.run([str(exe), f'--path={exe.parent}', '-v', 'de', '-q', '--ipa=1',
                          '-b', '1', '--stdin'], input=(text.strip() + '\n').encode('utf8'), timeout=15,
                         check=True, capture_output=True)
    ipa = job.stdout.decode('utf8').strip()
    phones = []
    for token in ipa.replace('_', ' ').split():
        symbol = token.translate(str.maketrans('', '', 'ˈˌːˑ'))
        if not symbol:
            continue
        for phone in APPROX.get(symbol, from_ipa(symbol)).split():
            if phone not in IPA_ALIASES and phone != 'sil':
                raise ValueError(f'Unmapped German sound {symbol!r}. Check pronunciation.')
            phones.append(phone)
    if not phones:
        raise ValueError('No phonemes from eSpeak NG')
    return ipa, phones


def build(exe, wav, cues, out):
    with wave.open(str(wav), 'rb') as audio:
        duration = audio.getnframes() / audio.getframerate()
    segments, report = [], []
    last = 0
    for cue in cues:
        start, end = float(cue['start']), float(cue['end'])
        if not (last <= start < end <= duration) or not cue['text'].strip():
            raise ValueError('Cues must be ordered, nonempty and inside the WAV')
        ipa, phones = pronounce(exe, cue['text'])
        if last < start:
            segments.append(PhonemeSegment('sil', last, start))
        weights = [2 if p[0] in 'AEIOU' else 1 for p in phones]
        unit = (end - start) / sum(weights)
        cursor = start
        for p, w in zip(phones, weights):
            segments.append(PhonemeSegment(p, cursor, cursor + unit * w))
            cursor += unit * w
        report.append(dict(start=start, end=end, ipa=ipa, phones=phones))
        last = end
    if not segments:
        raise ValueError('Missing dialogue')
    if last < duration:
        segments.append(PhonemeSegment('sil', last, duration))
    track = generate_from_alignment(segments, fps=60, gestures=True, wav=str(wav))
    # Coarticulation otherwise leaves a visible residual vowel inside marked pauses.
    times = np.arange(math.ceil(duration * 60)) / 60
    strength = np.ones_like(times)
    for segment in segments:
        if segment.phoneme == 'sil':
            start, end = np.searchsorted(times, (segment.start, segment.end))
            strength[start:end] = 0
            if start:
                strength[start - 1] = min(strength[start - 1], 0.5)
            if end < len(times):
                strength[end] = min(strength[end], 0.5)
    active = False
    for channel in track.channels:
        if channel.name not in VISEMES or not channel.keys:
            continue
        values = np.interp(times, [k.time for k in channel.keys], [k.value for k in channel.keys])
        values *= strength
        if channel.name == 'sil':
            values += 1 - strength
        elif max(values) > 0.1:
            active = True
        channel.keys = [Keyframe(float(t), float(v)) for t, v in zip(times, values)]
    if not active:
        raise ValueError('No mouth motion')
    if not all(math.isfinite(k.value) for c in track.channels for k in c.keys):
        raise ValueError('Invalid animation')
    out.mkdir()
    write_json(track, str(out / 'track.json'))
    (out / 'timing.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('exe', 'wav', 'cues', 'out'):
        parser.add_argument(name, type=Path)
    args = parser.parse_args()
    build(args.exe.resolve(), args.wav, json.loads(args.cues.read_text('utf-8-sig')), args.out)
