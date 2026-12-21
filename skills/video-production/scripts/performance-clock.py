"""Sample independent channels on one zero-based, integer-rate shot clock."""
from bisect import bisect_left
import math


def number(value):
    return type(value) in (float, int) and math.isfinite(value)


def performance(fps, count, tracks):
    """Return one dict per output frame. Source seconds = shot seconds + offset."""
    if type(fps) is not int or not 1 <= fps <= 120 or type(count) is not int or not 2 <= count <= 36000:
        raise ValueError("Check fps and shot length")
    if not tracks:
        raise ValueError("Missing sources")
    frames = [dict() for _ in range(count)]
    for name, times, offset, max_gap in tracks:
        if not isinstance(name, str) or not name.strip() or name in frames[0]:
            raise ValueError("Empty or duplicate track name")
        if not number(offset) or offset < 0 or not number(max_gap) or max_gap <= 0:
            raise ValueError("Check offset and gap limit")
        if not 2 <= len(times) <= 100000 or any(not number(t) or t < 0 for t in times):
            raise ValueError(f"{name}: invalid timestamps")
        for a, b in zip(times, times[1:]):
            if b <= a or (b > offset and a < offset + (count-1)/fps and b-a > max_gap + 1e-8):
                raise ValueError(f"{name}: reversed, duplicate or missing sample")
        for i, frame in enumerate(frames):
            t = offset + i / fps
            if t < times[0]-1e-8 or t > times[-1]+1e-8:
                raise ValueError(f"{name}: coverage ends outside requested range at frame {i}")
            hi = min(len(times)-1, bisect_left(times, t))
            if abs(times[hi]-t) <= 1e-8:
                frame[name] = (hi, hi, 0.0)
            else:
                lo = hi - 1
                frame[name] = (lo, hi, (t-times[lo])/(times[hi]-times[lo]))
    return frames


def sample(values, span):
    """Linear interpolation for validated scalar channels only."""
    a, b, weight = span
    if not number(values[a]) or not number(values[b]):
        raise ValueError("Missing or non-finite scalar")
    return (1-weight)*values[a] + weight*values[b]
