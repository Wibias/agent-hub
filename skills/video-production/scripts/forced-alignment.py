"""Align one checked German line with local MFA and export OpenFaceFX v1."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import wave

import numpy as np
import openfacefx as fx
from openfacefx.visemes import PHONEME_TO_VISEME

MODELS = {
    'german_mfa.zip': '9a9e0f032f0e1ff2014ed42da60f2c88efb8a9a122c3da09adc2de30e4c48322',
    'german_mfa.dict': 'a73c24711fd29fa20e09ec133ff850a52a2759d1d79c362b4c20f12db2ff251c',
}
# German MFA 3.0.0 inventory. Approximate visible articulation in ARPAbet.
IPA = {
    'a': 'AA', 'aː': 'AA', 'aj': 'AY', 'aw': 'AW', 'eː': 'EY', 'iː': 'IY',
    'oː': 'OW', 'uː': 'UW', 'yː': 'UW', 'øː': 'OW', 'œ': 'OW', 'ɐ': 'AH',
    'ɔ': 'AO', 'ɔʏ': 'OY', 'ə': 'AH', 'ɛ': 'EH', 'ɪ': 'IH', 'ʊ': 'UH', 'ʏ': 'UH',
    'b': 'B', 'c': 'K', 'cʰ': 'K', 'd': 'D', 'f': 'F', 'h': 'HH', 'j': 'Y',
    'k': 'K', 'kʰ': 'K', 'l': 'L', 'l̩': 'L', 'm': 'M', 'm̩': 'M', 'n': 'N',
    'n̩': 'N', 'p': 'P', 'pf': 'P F', 'pʰ': 'P', 's': 'S', 't': 'T', 'ts': 'T S',
    'tʃ': 'CH', 'tʰ': 'T', 'v': 'V', 'x': 'HH', 'z': 'Z', 'ç': 'HH', 'ŋ': 'NG',
    'ɟ': 'G', 'ɡ': 'G', 'ɲ': 'N', 'ʁ': 'R', 'ʃ': 'SH',
}


def lexicon(text, dictionary):
    words = text.lower().split()
    if not words or any(not re.fullmatch('[a-zäöüß]+', word) for word in words):
        raise ValueError('Use checked German words without punctuation, tags or numbers')
    needed = set(words)
    with dictionary.open(encoding='utf8') as source:
        entries = [line for line in source if line.partition('\t')[0] in needed]
    missing = needed - {line.partition('\t')[0] for line in entries}
    if missing:
        raise ValueError(f'Out of vocabulary: {sorted(missing)}')
    return words, ''.join(entries)


def duration(wav):
    with wave.open(str(wav), 'rb') as audio:
        frames = audio.getnframes()
        seconds = frames / audio.getframerate()
        if (audio.getnchannels() != 1 or audio.getsampwidth() != 2 or
                audio.getframerate() < 16000 or not 0.1 <= seconds <= 30):
            raise ValueError('Expected a 0.1–30 s mono PCM16 WAV at 16 kHz or higher')
        data = audio.readframes(frames)
        if len(data) != 2 * frames or not any(data):
            raise ValueError('Truncated or silent WAV')
        return seconds


# Run the pinned CLI in its own Python, separate from the existing FaceFX NumPy.
MFA = """import sys
def offline(event, args):
    if event in ('socket.connect', 'socket.getaddrinfo', 'socket.sendto'):
        raise RuntimeError('Network disabled for alignment')
sys.addaudithook(offline)
from importlib.metadata import version
if version('montreal-forced-aligner') != '3.4.5':
    raise RuntimeError('Expected MFA 3.4.5')
from montreal_forced_aligner.command_line.mfa import mfa_cli
mfa_cli()"""


def align(root, wav, words, entries, work):
    prefix = root / 'cpu'
    system = os.environ['SystemRoot']
    env = dict(SystemRoot=system, PATH=os.pathsep.join(map(str, (
        prefix, prefix / 'Library/bin', prefix / 'Scripts', Path(system) / 'System32', system))),
        CONDA_PREFIX=str(prefix), MFA_ROOT_DIR=str(work / 'mfa'), OMP_NUM_THREADS='1',
        NUMBA_CACHE_DIR=str(work / 'numba'), HF_HUB_OFFLINE='1')
    env.update(dict.fromkeys('HOME USERPROFILE TEMP TMP APPDATA LOCALAPPDATA'.split(), str(work)))
    (work / 'line.txt').write_text(' '.join(words), encoding='utf8')
    (work / 'line.dict').write_text(entries, encoding='utf8')
    result = work / 'alignment.json'
    subprocess.run([prefix / 'python.exe', '-I', '-B', '-X', 'utf8', '-c', MFA,
                    'align_one', wav, work / 'line.txt', work / 'line.dict',
                    root / 'german_mfa.zip', result, '--output_format', 'json',
                    '--no_tokenization'], cwd=work, env=env, check=True, timeout=180)
    return json.loads(result.read_text('utf8'))


def segments(data, seconds, words, entries):
    if data['start'] != 0 or not abs(data['end'] - seconds) <= 1e-6:
        raise ValueError('Alignment does not span the WAV')

    def tier(name):
        layer = data['tiers'][name]
        cursor = 0
        for start, end, label in layer['entries']:
            if not (start == cursor < end <= data['end'] and isinstance(label, str)):
                raise ValueError(f'Invalid {name} interval at {cursor}')
            cursor = end
        if layer['type'] != 'IntervalTier' or cursor != data['end']:
            raise ValueError(f'Incomplete {name} tier')
        return layer['entries']

    tokens, phones = tier('words'), tier('phones')
    if [w for _, _, w in tokens if w != '<eps>'] != words:
        raise ValueError('MFA words differ from transcript')
    allowed = {(row[0], tuple(row[5:])) for row in map(str.split, entries.splitlines())}
    allowed.add(('<eps>', ('sil',)))
    result = []
    index = 0
    for start, end, word in tokens:
        labels = []
        while index < len(phones) and phones[index][0] < end:
            left, right, ipa = phones[index]
            if right > end:
                raise ValueError('Phone crosses word boundary')
            labels.append(ipa)
            mapped = 'sil' if ipa == 'sil' else IPA.get(ipa)
            if not mapped:
                raise ValueError(f'Unknown German MFA phone {ipa!r}')
            parts = mapped.split()
            for i, phone in enumerate(parts):
                if phone not in PHONEME_TO_VISEME:
                    raise ValueError(f'Unsupported OpenFaceFX phone {phone}')
                mid = (left + right) / 2
                result.append(fx.PhonemeSegment(phone, mid if i else left,
                                                mid if i + 1 < len(parts) else right))
            index += 1
        if (word, tuple(labels)) not in allowed:
            raise ValueError(f'Unexpected pronunciation or pause at {start}')
    return result


def animate(sounds):
    times, matrix = fx.build_viseme_curves(sounds, fps=60)
    # Pin both edges of each pause, even off-grid, so Blender interpolates flat.
    pauses = [(p.start, p.end) for p in sounds if p.phoneme == 'sil']
    end = round(sounds[-1].end, 4)
    grid = np.unique(np.r_[np.round(times[times < end], 4), end, np.round(pauses, 4).ravel()])
    mute = np.zeros(len(grid), dtype=bool)
    for left, right in pauses:
        mute |= (grid >= left) & (grid <= round(right, 4))
    track = fx.FaceTrack(fps=60, channels=[])
    for name, curve in zip(fx.VISEMES, matrix.T, strict=True):
        values = np.interp(grid, times, curve)
        values[mute] = float(name == 'sil')
        if not np.all((0 <= values) & (values <= 1)):
            raise ValueError('Invalid mouth weights')
        if values.max() > 0.001:
            keys = [fx.Keyframe(float(t), float(v)) for t, v in zip(grid, values)]
            track.channels.append(fx.Channel(name, keys))
    if not any(k.value > .1 for c in track.channels if c.name != 'sil' for k in c.keys):
        raise ValueError('No mouth motion')
    return track


def build(root, wav, transcript, out):
    if out.exists():
        raise FileExistsError('Choose a fresh take directory')
    if fx.__version__ != '0.24.0':
        raise ValueError('Expected OpenFaceFX 0.24.0')
    seconds = duration(wav)
    for name, digest in MODELS.items():
        with (root / name).open('rb') as source:
            if hashlib.file_digest(source, 'sha256').hexdigest() != digest:
                raise ValueError(f'Unexpected model hash: {name}')
    words, entries = lexicon(transcript.read_text('utf-8-sig'), root / 'german_mfa.dict')
    with tempfile.TemporaryDirectory(dir=out.parent) as tmp:
        work = Path(tmp)
        data = align(root, wav, words, entries, work)
        sounds = segments(data, seconds, words, entries)
        track = animate(sounds)
        take = work / 'take'
        take.mkdir()
        (work / 'alignment.json').rename(take / 'alignment.json')
        fx.write_json(track, str(take / 'track.json'))
        take.rename(out)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('root', 'wav', 'transcript', 'out'):
        parser.add_argument(name, type=Path)
    args = parser.parse_args()
    if any(str(p).startswith(("\\", "//")) for p in vars(args).values()):
        parser.error("Use local paths")
    build(args.root.resolve(), args.wav.resolve(), args.transcript, args.out.absolute())
