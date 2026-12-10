"""Profiled mechanical parts for editable Blender asset studies (metres; Z up)."""
import math
from math import cos, sin


def sheet_profile(outline, thickness):
    """Extrude a CCW outline in XY, retaining width and true edge thickness."""
    n = len(outline)
    if n < 3 or thickness <= 0:
        raise ValueError("need a closed polygon and positive thickness")
    verts = [(x, y, z) for z in (-thickness/2, thickness/2) for x, y in outline]
    faces = [tuple(reversed(range(n))), tuple(range(n, 2*n))]
    faces.extend((j, (j+1) % n, (j+1) % n+n, j+n) for j in range(n))
    return verts, faces


def sweep_rail(radius, wall, start, end, steps=32):
    """Planar annular sector, with the arc centre at a real hinge datum."""
    if not 0 < wall < radius or not start < end or steps < 2:
        raise ValueError("invalid rail dimensions")
    inner, outer = radius-wall/2, radius+wall/2
    angles = [start + (end-start)*i/steps for i in range(steps+1)]
    return ([(outer*cos(a), outer*sin(a)) for a in angles]
            + [(inner*cos(a), inner*sin(a)) for a in reversed(angles)])


def pin_at(angle, reach):
    """Local coordinates (y,z) for a front pin lifting about +X."""
    return -reach*cos(angle), reach*sin(angle)


def section_loft(sections, surface_bands):
    """Loft corresponding closed CCW outlines at increasing Z.

    Separate top/bottom caps and assign one material index per band or cap.
    Outlines may taper, cant or push inwards so long as correspondence is stable.
    """
    rings = tuple((z, tuple(profile)) for z, profile in sections)
    if len(rings) < 2:
        raise ValueError('loft needs two cross sections')
    n = len(rings[0][1])
    if (n < 3 or len(surface_bands) != len(rings)+1 or
            any(z1 <= z0 for (z0, _), (z1, _) in zip(rings, rings[1:])) or
            any(len(profile) != n or len(set(profile)) != n for _, profile in rings)):
        raise ValueError('loft needs matching ordered closed outlines and a material per band/cap')
    for z, profile in rings:
        area = sum(x*by-y*bx for ((x,y),(bx,by)) in zip(profile,profile[1:]+profile[:1]))
        if not math.isfinite(z) or not math.isfinite(area) or area <= 0:
            raise ValueError('loft outline must be finite and counterclockwise')
    verts = [(x,y,z) for z, profile in rings for x,y in profile]
    faces = [tuple(reversed(range(n)))]
    bands = [surface_bands[0]]
    for r in range(len(rings)-1):
        a,b = r*n, (r+1)*n
        for i in range(n):
            j = (i+1)%n
            faces.append((a+i,a+j,b+j,b+i))
            bands.append(surface_bands[r+1])
    faces.append(tuple(range((len(rings)-1)*n,len(rings)*n)))
    bands.append(surface_bands[-1])
    return (verts, faces), bands
