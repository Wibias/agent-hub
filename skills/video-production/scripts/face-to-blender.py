"""Apply a reviewed OpenFaceFX mouth track to a fresh Blender shape-key rig."""
import json
import math
from pathlib import Path

MOUTH = frozenset('PP FF TH DD kk CH SS nn RR aa E I O U'.split())


def apply_track(obj, path, fps, mapping, first=1):
    track = json.loads(Path(path).read_text('utf8'))
    if track.get('format') != 'openfacefx.track' or track.get('version') != 1:
        raise ValueError('Expected OpenFaceFX track v1')
    shape = obj.data.shape_keys
    if not shape or not shape.use_relative or shape.animation_data or shape.users != 1 or obj.data.users != 1:
        raise ValueError('Use an unanimated, single-user copy of the face')
    if not math.isfinite(fps) or fps <= 0:
        raise ValueError('Invalid frame rate')
    if any(abs(k.value) > 1e-6 for k in shape.key_blocks if k != shape.reference_key):
        raise ValueError('Neutralize all non-basis keys on the face copy before applying a track')
    jobs = {}
    for channel in track['channels']:
        name = channel['name']
        if name not in MOUTH:
            continue
        target = mapping.get(name)
        if not target or target in jobs or target not in shape.key_blocks or shape.key_blocks[target] == shape.reference_key:
            raise ValueError(f'Provide a distinct non-basis shape for {name}')
        keys = channel['keys']
        previous = -1
        for time, value in keys:
            if not (0 <= time <= track['duration'] and time > previous and 0 <= value <= 1):
                raise ValueError(f'Invalid keys in {name}')
            previous = time
        if not keys:
            raise ValueError('Empty channel')
        jobs[target] = keys
    if not jobs:
        raise ValueError('Missing mouth channels')
    for target, keys in jobs.items():
        key = shape.key_blocks[target]
        for time, value in keys:
            key.value = value
            if not key.keyframe_insert('value', frame=first + fps * time):
                raise RuntimeError(f'Cannot key {target}')
    anim = shape.animation_data
    action = anim.action
    if hasattr(action, 'layers'):
        curves = [curve for layer in action.layers for strip in layer.strips
                  for bag in strip.channelbags for curve in bag.fcurves]
    else:
        curves = action.fcurves
    if len(curves) != len(jobs):
        raise ValueError('Incomplete shape animation')
    for curve in curves:
        for point in curve.keyframe_points:
            point.interpolation = 'LINEAR'
    return list(jobs)
