"""Sized opening and lining sections. Axes: X across, Y depth, Z up.

Dimensions are Blender units, not normalized. Instantiate into a shared
datum/collection so one transform moves the building assembly.
"""
import math
from dataclasses import dataclass


@dataclass(frozen=True)
class Course:
    name: str
    center: tuple[float, float, float]
    size: tuple[float, float, float]
    finish: str
    edge: float


@dataclass(frozen=True)
class Reveal:
    opening: tuple[float, float, float, float]  # left, right, sill, head
    boundary: tuple[float, float, float, float]
    depth: float
    lining: float
    frame_depth: float
    frame_at: float  # from room-side face (Y=0)
    frame_width: float
    frame_centres: tuple[float, ...] = ()


def envelope(r):
    """Emit the actual void, not a shallow piece set against a solid wall."""
    l, x, s, h = r.opening
    a, b, d, z = r.boundary
    t, j, jdepth, mid, w = r.depth, r.lining, r.frame_depth, r.frame_at, r.frame_width
    numbers = (*r.opening, *r.boundary, t, j, jdepth, mid, w, *r.frame_centres)
    if not all(map(math.isfinite, numbers)) or not (a < l < x < b and d < s < h < z):
        raise ValueError('opening must lie strictly inside the wall boundary')
    if not (t > 0 and j > 0 and w > 0 and jdepth > 0 and
            2*j+w < min(x-l, h-s) and 0 <= mid-jdepth/2 < mid+jdepth/2 <= t):
        raise ValueError('lining or frame does not fit')
    low, high = l+j, x-j
    if tuple(sorted(r.frame_centres)) != r.frame_centres or any(
        not low+w/2 < p < high-w/2 for p in r.frame_centres
    ) or any(q-p <= w for p,q in zip(r.frame_centres,r.frame_centres[1:])):
        raise ValueError('frame centres must fit inside the lined opening with separation')

    def make(name,x0,x1,y0,y1,z0,z1,finish,edge):
        return Course(name, ((x0+x1)/2,(y0+y1)/2,(z0+z1)/2),
                      (x1-x0,y1-y0,z1-z0), finish, edge)

    return (
        make('Base wall course',a,b,0,t,d,s,'wall',.009),
        make('Head wall course',a,b,0,t,h,z,'wall',.009),
        make('Left pier',a,l,0,t,s,h,'wall',.009),
        make('Right pier',x,b,0,t,s,h,'wall',.009),
        make('Lined sill',l,x,0,t,s,s+j,'lining',.003),
        make('Lined head',l,x,0,t,h-j,h,'lining',.003),
        make('Left jamb lining',l,low,0,t,s+j,h-j,'lining',.003),
        make('Right jamb lining',high,x,0,t,s+j,h-j,'lining',.003),
        *(make('Recessed mullion',p-w/2,p+w/2,mid-jdepth/2,mid+jdepth/2,
               s+j,h-j,'frame',.003) for p in r.frame_centres)
    )


def staggered_lining(span, pitch, reveal, courses, offset=.32):
    """Tile intervals across each course, preserving actual cut pieces at ends."""
    if not (all(map(math.isfinite, (span, pitch, reveal, offset))) and
            span > 0 and pitch > reveal > 0 and isinstance(courses, int) and
            courses >= 1 and 0 <= offset < 1):
        raise ValueError('invalid lining dimensions')
    for row in range(courses):
        p = -(row % 2)*pitch*offset
        while p < span:
            a = max(0,p+reveal/2)
            b = min(span,p+pitch-reveal/2)
            if b-a > 1e-6:
                yield row, a, b
            p += pitch
