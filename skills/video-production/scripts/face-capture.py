"""Offline local video -> timed MediaPipe coefficients -> selected Blender shape keys."""
import argparse
import hashlib
import json
import math
from pathlib import Path
import sys

MODEL = '64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff'
FORMAT = 'face-landmarker.float16.1/v1'
CHANNELS = """_neutral browDownLeft browDownRight browInnerUp browOuterUpLeft browOuterUpRight
cheekPuff cheekSquintLeft cheekSquintRight eyeBlinkLeft eyeBlinkRight eyeLookDownLeft
eyeLookDownRight eyeLookInLeft eyeLookInRight eyeLookOutLeft eyeLookOutRight eyeLookUpLeft
eyeLookUpRight eyeSquintLeft eyeSquintRight eyeWideLeft eyeWideRight jawForward jawLeft jawOpen
jawRight mouthClose mouthDimpleLeft mouthDimpleRight mouthFrownLeft mouthFrownRight mouthFunnel
mouthLeft mouthLowerDownLeft mouthLowerDownRight mouthPressLeft mouthPressRight mouthPucker
mouthRight mouthRollLower mouthRollUpper mouthShrugLower mouthShrugUpper mouthSmileLeft
mouthSmileRight mouthStretchLeft mouthStretchRight mouthUpperUpLeft mouthUpperUpRight
noseSneerLeft noseSneerRight""".split()


def number(x):
    return type(x) in (float, int) and math.isfinite(x)


def validate(track):
    times, rows = track['seconds'], track['scores']
    if (track['format'] != FORMAT or track['model'] != MODEL or track['channels'] != CHANNELS
            or not isinstance(times, list) or not isinstance(rows, list)
            or not 5 <= len(times) == len(rows) == track['frames'] <= 3600 or times[0] != 0):
        raise ValueError('Invalid or incomplete face track')
    matrices = track.get('head_matrices')
    if (not isinstance(matrices, list) or len(matrices) != len(rows)
            or any(not isinstance(m, list) or len(m) != 16 or not all(map(number, m)) for m in matrices)):
        raise ValueError('Missing or invalid head transforms')
    previous = -1
    for t, row in zip(times, rows):
        if not number(t) or round(t * 1000) <= previous:
            raise ValueError('Expected increasing presentation timestamps')
        previous = round(t * 1000)
        if (not isinstance(row, list) or len(row) != len(CHANNELS)
                or not all(number(v) and 0 <= v <= 1 for v in row)):
            raise ValueError('Invalid blendshape scores')
    if not any(max(c) - min(c) >= 0.05 for c in list(zip(*rows))[1:]):
        raise ValueError('No clear expression change')


def no_sockets(event, args):
    if event.startswith('socket.'):
        raise PermissionError('Network disabled for capture')


def capture(video, model, count):
    if not 5 <= count <= 3600 or not video.is_file() or not model.is_file():
        raise ValueError('Supply local files and 5 to 3600 expected frames')
    data = model.read_bytes()
    if hashlib.sha256(data).hexdigest() != MODEL:
        raise ValueError('Wrong face_landmarker.task SHA-256')
    import av
    import mediapipe as mp
    if (mp.__version__, av.__version__) != ('0.10.32', '16.1.0'):
        raise ValueError('Use the pinned capture environment')
    v = mp.tasks.vision
    # Ask for two so an observed second face blocks the take.
    opts = v.FaceLandmarkerOptions(base_options=mp.tasks.BaseOptions(model_asset_buffer=data),
                                   running_mode=v.RunningMode.VIDEO, num_faces=2,
                                   output_face_blendshapes=True, output_facial_transformation_matrixes=True)
    fmt = {'.mp4': 'mov', '.webm': 'matroska'}.get(video.suffix.lower())
    if not fmt:
        raise ValueError('Expected MP4 or WebM')
    times, rows, heads = [], [], []
    with video.open('rb') as src, av.open(src, format=fmt) as clip, \
            v.FaceLandmarker.create_from_options(opts) as detector:
        if len(clip.streams.video) != 1:
            raise ValueError('Expected one video stream')
        previous = -1
        for i, frame in enumerate(clip.decode(video=0)):
            if i >= count or frame.is_corrupt or frame.pts is None or frame.rotation:
                raise ValueError(f'Unexpected, damaged, untimed or rotated frame {i}')
            pts = frame.pts * frame.time_base
            if i == 0:
                start = pts
            ms = round((pts - start) * 1000)
            if ms <= previous:
                raise ValueError(f'Invalid timestamp at frame {i}')
            previous = ms
            image = mp.Image(image_format=mp.ImageFormat.SRGB, data=frame.to_ndarray(format='rgb24'))
            result = detector.detect_for_video(image, ms)
            if len(result.face_landmarks) != 1 or len(result.face_blendshapes) != 1:
                raise ValueError(f'Expected exactly one face at frame {i}')
            scores = {x.category_name: x.score for x in result.face_blendshapes[0]}
            if len(result.face_blendshapes[0]) != len(CHANNELS) or scores.keys() != set(CHANNELS):
                raise ValueError('Unexpected model outputs')
            if len(result.facial_transformation_matrixes) != 1:
                raise ValueError(f'No head transform at frame {i}')
            heads.append(result.facial_transformation_matrixes[0].reshape(-1).tolist())
            times.append(float(pts - start))
            rows.append([scores[name] for name in CHANNELS])
    track = dict(format=FORMAT, model=MODEL, channels=CHANNELS, frames=count, seconds=times, scores=rows, head_matrices=heads)
    validate(track)
    return track


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('video', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--model', type=Path, required=True)
    parser.add_argument('--frames', type=int, required=True)
    args = parser.parse_args()
    if any(str(p).startswith(("\\", "//")) for p in [args.video, args.model, args.output]):
        parser.error('Use local inputs and outputs')
    sys.addaudithook(no_sockets)  # Native libraries still require OS network isolation.
    track = capture(args.video, args.model, args.frames)
    payload = json.dumps(track, allow_nan=False, separators=(',', ':'))
    with args.output.open('x', encoding='utf8') as out:
        out.write(payload)


if __name__ == '__main__':
    main()


def apply_capture(obj, path, fps, mapping, first=1):
    """Add reviewed channels to a disposable single-user Blender 5.3 face."""
    import bpy
    track = json.loads(Path(path).read_text('utf8'))
    validate(track)
    if not number(first) or not number(fps) or fps <= 0:
        raise ValueError('Invalid scene timing')
    frames = [first + t * fps for t in track['seconds']]
    if (frames[0] < -1048574 or frames[-1] > 1048574
            or any(b - a < 0.125 for a, b in zip(frames, frames[1:]))):
        raise ValueError('Scene frame range or precision insufficient')
    mesh = obj.data
    shape = mesh.shape_keys if obj.type == 'MESH' else None
    if (not shape or not shape.use_relative or mesh.users != 1 or shape.users != 1
            or obj.show_only_shape_key or any(x.library or x.override_library for x in (obj, mesh, shape))):
        raise ValueError('Use a single-user local relative face copy')
    anim = shape.animation_data
    curves = None
    if anim:
        action = anim.action
        if (anim.drivers or anim.nla_tracks or not action or action.users != 1 or action.library
                or action.override_library or len(action.slots) != 1 or anim.action_slot != action.slots[0]
                or len(action.layers) != 1 or len(action.layers[0].strips) != 1
                or anim.action_influence != 1 or anim.action_blend_type != 'REPLACE'):
            raise ValueError('Expected a simple private action without NLA or drivers')
        bag = action.layers[0].strips[0].channelbag(anim.action_slot)
        if not bag:
            raise ValueError('Missing action channels')
        curves = bag.fcurves
    if not mapping or len(set(mapping.values())) != len(mapping):
        raise ValueError('Supply distinct shape targets')
    jobs = {}
    for source, target in mapping.items():
        if source not in CHANNELS[1:] or (anim and not source.startswith(('eye', 'brow'))):
            raise ValueError(f'Unsupported channel or lip-sync conflict: {source}')
        key = shape.key_blocks.get(target)
        if (not key or key == shape.reference_key or key.relative_key != shape.reference_key
                or key.mute or key.value != 0 or key.slider_min > 0 or key.slider_max < 1):
            raise ValueError(f'Expected an unused neutral 0..1 shape: {target}')
        prop = key.path_from_id('value')
        if curves is not None and any(c.data_path == prop for c in curves):
            raise ValueError(f'Already animated: {target}')
        jobs[prop] = CHANNELS.index(source)

    # Build new curves only. Never edit interpolation or keys on the mouth track.
    if not anim:
        action = bpy.data.actions.new('Face capture')
        slot = action.slots.new('KEY', shape.name)
        strip = action.layers.new('Capture').strips.new(type='KEYFRAME')
        curves = strip.channelbag(slot, ensure=True).fcurves
    for prop, index in jobs.items():
        curve = curves.new(data_path=prop, index=0)
        curve.keyframe_points.add(len(frames))
        for point, frame, row in zip(curve.keyframe_points, frames, track['scores']):
            point.co = frame, row[index]
            point.interpolation = 'LINEAR'
        curve.update()
        if len(curve.keyframe_points) != len(frames):
            raise RuntimeError('Incomplete curve. Discard scene copy')
    if not anim:
        anim = shape.animation_data_create()
        anim.action = action
        anim.action_slot = slot
    shape.update_tag()
    return list(mapping.values())
