"""Check mouth-track preconditions without starting Blender."""
import json
from pathlib import Path
import runpy
import tempfile
from types import SimpleNamespace
import unittest

apply_track = runpy.run_path(str(Path(__file__).resolve().parents[1] /
                                 'scripts/face-to-blender.py'))['apply_track']


class Blocks(dict):
    def __iter__(self):
        return iter(self.values())


class TrackTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.path = Path(directory.name) / 'track.json'
        self.base = SimpleNamespace(name='Basis', value=1)
        self.mouth = SimpleNamespace(name='Closed', value=0)
        self.shape = SimpleNamespace(users=1, use_relative=True, animation_data=None, reference_key=self.base,
                                     key_blocks=Blocks(Basis=self.base, Closed=self.mouth))
        self.actor = SimpleNamespace(data=SimpleNamespace(shape_keys=self.shape, users=1))

    def reject(self, channels, pattern):
        track = dict(format='openfacefx.track', version=1, duration=1, channels=channels)
        self.path.write_text(json.dumps(track), encoding='utf8')
        with self.assertRaisesRegex(ValueError, pattern):
            apply_track(self.actor, self.path, 24, {'PP': 'Closed', 'FF': 'Closed'})

    def test_non_neutral_shape(self):
        self.mouth.value = 1
        self.reject([], 'Neutralize')

    def test_existing_action(self):
        self.shape.animation_data = object()
        self.reject([], 'unanimated')

    def test_mapping_conflict(self):
        self.reject([dict(name=n, keys=[[0, 0.1]]) for n in ('PP', 'FF')], 'distinct')

    def test_unknown_mapping(self):
        self.reject([dict(name='aa', keys=[[0, 0.1]])], 'distinct')

    def test_invalid_keyframes(self):
        for keys in ([[0, 1.2]], [[0.5, 0], [0.2, 1]], [[2, 0]]):
            self.reject([dict(name='PP', keys=keys)], 'Invalid keys')


if __name__ == '__main__':
    unittest.main()
