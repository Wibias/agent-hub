"""Compare decoded hard cuts with the original OTIO, independent of Blender."""
import argparse
import json
from pathlib import Path
import opentimelineio as otio
from scenedetect import ContentDetector, SceneManager, open_video


def check(cut, movie, threshold):
    timeline = otio.adapters.read_from_file(str(cut), adapter_name="otio_json")
    track, = timeline.tracks
    expected = []
    total = 0
    video = open_video(str(movie.resolve(strict=True)), backend="opencv")
    for clip in track:
        if not isinstance(clip, otio.schema.Clip):
            raise ValueError("Expected shot-timeline clips")
        duration = clip.duration()
        if (abs(duration.rate - video.frame_rate) > 0.001 or duration.value <= 0
                or duration.value != int(duration.value)):
            raise ValueError("Invalid duration or rate mismatch")
        if total:
            expected.append(total)
        total += int(duration.value)
    manager = SceneManager()
    manager.add_detector(ContentDetector(threshold=threshold, min_scene_len=1))
    decoded = manager.detect_scenes(video)
    observed = [a.get_frames() for a, _ in manager.get_scene_list(start_in_scene=True)][1:]
    passed = decoded == total > 0 and expected == observed
    print(json.dumps(dict(expected=expected, observed=observed, frames=decoded,
                          expected_frames=total, threshold=threshold, passed=passed)))
    return 0 if passed else 1


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cut", type=Path)
    parser.add_argument("movie", type=Path)
    parser.add_argument("--threshold", type=float, default=15)
    raise SystemExit(check(**vars(parser.parse_args())))
