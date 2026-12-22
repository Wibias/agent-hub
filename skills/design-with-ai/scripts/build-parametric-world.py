"""Build Z-up street shells with open entrances, front windows and a ground slab."""
import json
from pathlib import Path
import sys
from manifold3d import Manifold


def box(size, origin):
    return Manifold.cube(size).translate(origin)


def building(width, depth, levels):
    if not (5 <= width <= 8 and 4 <= depth <= 12 and type(levels) is int and 1 <= levels <= 6):
        raise ValueError("Check metre dimensions and storey count")
    h = levels * 3
    shell = box((width, depth, h+.2), (-width/2, 0, -.2))
    shell -= box((width-.4, depth-.4, h+.1), (.2-width/2, .2, 0))
    shell -= box((1.4, .6, 2.3), (-.7, -.2, 0))
    sills = []
    for level in range(levels):
        for x in (-width*.31, width*.31):
            z = level*3+.85
            shell -= box((1.1, .6, 1.45), (x-.55, -.2, z))
            sills.append([x, -.08, z-.06])
    if shell.is_empty() or shell.volume() <= 0 or shell.status().name != 'NoError':
        raise ValueError("Invalid wall solid")
    mesh = shell.to_mesh()
    return dict(vertices=mesh.vert_properties[:, :3].tolist(), faces=mesh.tri_verts.tolist(),
                sills=sills, width=width, depth=depth, height=h)


def street(count):
    for i in range(count):
        style = i % 3
        yield dict(building(5.5 + .55*style, 5 + i%4, 1 + (i//2)%3),
                   style=style, x=7.5*(i//2), side=1 if i%2 == 0 else -1)


if __name__ == "__main__":
    count = int(sys.argv[1])
    if not 1 <= count <= 200:
        raise ValueError("Choose 1 to 200 buildings")
    houses = list(street(count))
    with Path(sys.argv[2]).open("x") as stream:
        json.dump(houses, stream, allow_nan=False)
