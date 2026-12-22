"""Replay a reduction across index-compatible, untextured static props."""
import sys
from pathlib import Path
import fast_simplification as fs
import numpy as np


def reduce(data, fraction):
    vertices, faces = data["vertices"], data["faces"]
    if (vertices.ndim != 3 or len(vertices) < 2 or vertices.shape[2] != 3 or
            vertices.dtype.kind != "f" or not np.isfinite(vertices).all() or
            faces.ndim != 2 or faces.shape[1] != 3 or not faces.size or
            faces.dtype.kind not in "ui" or faces.min() < 0 or faces.max() >= vertices.shape[1]
            or faces.max() >= 2**31 or not 0 < fraction < 1):
        raise ValueError("Check [variants,vertices,3], shared triangles and reduction")
    points = np.ascontiguousarray(vertices, dtype=np.float64)
    triangles = faces.astype(np.int32)
    for variant in points:
        a, b, c = variant[triangles].transpose(1, 0, 2)
        if np.any(np.linalg.norm(np.cross(b-a, c-a), axis=1) == 0):
            raise ValueError("Degenerate input")
    _, topology, steps = fs.simplify(points[0], triangles, fraction, return_collapses=True)
    if not 0 < len(topology) < len(triangles):
        raise ValueError("Expected a reduced mesh")
    results = []
    for variant in points:
        v, f, _ = fs.replay_simplification(variant, triangles, steps)
        if not np.array_equal(f, topology) or not np.isfinite(v).all():
            raise ValueError("Replay diverged")
        a, b, c = v[f].transpose(1, 0, 2)
        if np.any(np.linalg.norm(np.cross(b-a, c-a), axis=1) == 0):
            raise ValueError("Collapsed surface")
        results.append(v)
    return np.stack(results), topology


if __name__ == "__main__":
    with np.load(sys.argv[1], allow_pickle=False) as data:
        vertices, faces = reduce(data, float(sys.argv[2]))
    with Path(sys.argv[3]).open("xb") as stream:
        np.savez(stream, vertices=vertices, faces=faces)
