"""Check all nonadjacent pairs on triangulated surfaces in a common metre frame."""
import json
import sys
import ipctk
import numpy as np


def audit(vertices, faces):
    if (vertices.ndim != 3 or len(vertices) < 2 or vertices.shape[2] != 3 or
            vertices.dtype.kind not in 'fiu' or not np.isfinite(vertices).all()):
        raise ValueError("Expected finite [frames, vertices, xyz]")
    if (faces.ndim != 2 or faces.shape[1] != 3 or not faces.size or
            faces.dtype.kind not in 'iu' or faces.min() < 0 or
            faces.max() >= vertices.shape[1] or faces.max() >= 2**31 or
            len(np.unique(faces)) != vertices.shape[1] or
            len(np.unique(np.sort(faces, axis=1), axis=0)) != len(faces)):
        raise ValueError("Expected unique triangles covering the vertex array")
    triangles = np.asfortranarray(faces, dtype=np.int32)
    pairs = triangles[:, [[0, 1], [1, 2], [2, 0]]].reshape(-1, 2)
    edges = np.asfortranarray(np.unique(np.sort(pairs, axis=1), axis=0))
    previous = None
    for index, frame in enumerate(vertices):
        current = np.asfortranarray(frame, dtype=float)
        a, b, c = current[triangles].transpose(1, 0, 2)
        if np.any(np.linalg.norm(np.cross(b-a, c-a), axis=1) == 0):
            raise ValueError(f"Degenerate triangle at frame {index}")
        if previous is None:
            mesh = ipctk.CollisionMesh(current, edges, triangles)
            if ipctk.has_intersections(mesh, current):
                raise ValueError("Start from separated surfaces")
        elif not ipctk.is_step_collision_free(mesh, previous, current):
            return dict(review=True, interval=[index-1, index])
        previous = current
    return dict(review=False, steps=len(vertices)-1)


if __name__ == "__main__":
    with np.load(sys.argv[1], allow_pickle=False) as data:
        result = audit(data["vertices"], data["faces"])
    print(json.dumps(result))
    sys.exit(2 if result["review"] else 0)
