from pathlib import Path
import runpy
import unittest

clock = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'scripts/performance-clock.py'))
performance, sample = clock['performance'], clock['sample']


class ClockTest(unittest.TestCase):
    def test_subframe(self):
        frames = performance(4, 3, [('arm', [0, .5, 1], .25, .5),
                                   ('lid', [0, .2, .3, .5], 0, .2)])
        self.assertEqual(frames[1]['arm'], (1, 1, 0))
        self.assertAlmostEqual(sample([0, .1, .9, 0], frames[1]['lid']), .5)
        self.assertEqual(sample([0, 1, 0], frames[2]['arm']), .5)

    def test_invalid(self):
        valid = ('arm', [0, .5, 1], 0, .5)
        for group in [[valid, valid], [('arm', [0, 1], 0, .5)], [('lid', [0, .5], 0, .5)],
                      [('arm', [0, .5, .5, 1], 0, .5)], [('lid', [0, float('nan')], 0, 1)]]:
            with self.assertRaises(ValueError):
                performance(4, 5, group)
        with self.assertRaises(ValueError):
            sample([0, float('nan')], (0, 1, .5))


if __name__ == '__main__':
    unittest.main()
